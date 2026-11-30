import { getLevel } from './levels';
import { blockExitStorage } from './storage';
import { solvePuzzle } from './solver';
import {
  blocksFromDefs,
  canSlide,
  cloneBlocks,
  isWin,
  resolveExitRow,
  slideBlockCopy,
  starRating,
} from './puzzle';
import type { Block, BlockExitSnapshot, Difficulty, GameStatus, HintMove, LevelDef } from './types';

const MAX_HINTS = 3;
const MAX_UNDO = 80;

function levelsCompletedCount(): number {
  return blockExitStorage.countCompleted();
}

export class BlockExitEngine {
  private listeners = new Set<() => void>();
  private feedbackTick = 0;
  private state: BlockExitSnapshot;

  constructor() {
    const progress = blockExitStorage.loadProgress();
    const prefs = blockExitStorage.loadPrefs();
    const level = getLevel(progress.lastDifficulty, progress.lastLevelIndex);
    this.state = this.buildPlaying(level, 'entry', progress.difficulties, prefs.soundOn);
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): BlockExitSnapshot {
    return {
      ...this.state,
      blocks: cloneBlocks(this.state.blocks),
      initialBlocks: cloneBlocks(this.state.initialBlocks),
      undoStack: this.state.undoStack.map((s) => cloneBlocks(s)),
      maxUnlocked: { ...this.state.maxUnlocked },
      elapsedMs:
        this.state.status === 'completed'
          ? this.state.elapsedMs
          : this.state.startedAt
            ? Date.now() - this.state.startedAt
            : 0,
    };
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }

  private buildPlaying(
    level: LevelDef,
    status: GameStatus,
    maxUnlocked: Record<Difficulty, number>,
    soundOn: boolean
  ): BlockExitSnapshot {
    const blocks = blocksFromDefs(level.blocks);
    return {
      status,
      difficulty: level.difficulty,
      levelIndex: level.levelIndex,
      globalId: level.globalId,
      level,
      blocks,
      initialBlocks: cloneBlocks(blocks),
      moves: 0,
      optimalMoves: level.optimalMoves,
      hintsLeft: MAX_HINTS,
      hintHighlight: null,
      startedAt: status === 'playing' ? Date.now() : 0,
      elapsedMs: 0,
      undoStack: [],
      stars: null,
      soundOn,
      reducedMotion: false,
      maxUnlocked: { ...maxUnlocked },
      totalStars: blockExitStorage.loadProgress().totalStars,
      levelsCompleted: levelsCompletedCount(),
      feedback: null,
      howToPlayOpen: false,
    };
  }

  setReducedMotion(on: boolean): void {
    this.state.reducedMotion = on;
    this.emit();
  }

  toggleSound(): void {
    this.state.soundOn = !this.state.soundOn;
    blockExitStorage.savePrefs({ soundOn: this.state.soundOn });
    this.emit();
  }

  openEntry(): void {
    const progress = blockExitStorage.loadProgress();
    this.state.status = 'entry';
    this.state.maxUnlocked = { ...progress.difficulties };
    this.state.totalStars = progress.totalStars;
    this.state.levelsCompleted = levelsCompletedCount();
    this.emit();
  }

  openLevelSelect(difficulty?: Difficulty): void {
    const progress = blockExitStorage.loadProgress();
    if (difficulty) this.state.difficulty = difficulty;
    this.state.status = 'level-select';
    this.state.maxUnlocked = { ...progress.difficulties };
    this.emit();
  }

  setDifficulty(difficulty: Difficulty): void {
    this.state.difficulty = difficulty;
    const progress = blockExitStorage.loadProgress();
    const idx = progress.lastLevelIndex <= progress.difficulties[difficulty]
      ? progress.lastLevelIndex
      : 1;
    this.state.levelIndex = idx;
    this.emit();
  }

  startLevel(difficulty?: Difficulty, levelIndex?: number): void {
    const progress = blockExitStorage.loadProgress();
    const d = difficulty ?? this.state.difficulty;
    const idx = levelIndex ?? this.state.levelIndex;
    const max = progress.difficulties[d];
    const target = Math.min(idx, max);
    const level = getLevel(d, target);
    const next = this.buildPlaying(level, 'playing', progress.difficulties, this.state.soundOn);
    blockExitStorage.rememberSession(d, target);
    this.state = next;
    this.emit();
  }

  pause(): void {
    if (this.state.status !== 'playing') return;
    this.state.status = 'paused';
    this.emit();
  }

  resume(): void {
    if (this.state.status !== 'paused') return;
    this.state.status = 'playing';
    this.emit();
  }

  resetLevel(): void {
    this.state.blocks = cloneBlocks(this.state.initialBlocks);
    this.state.moves = 0;
    this.state.hintsLeft = MAX_HINTS;
    this.state.hintHighlight = null;
    this.state.undoStack = [];
    this.state.stars = null;
    this.state.startedAt = Date.now();
    this.state.status = 'playing';
    this.emit();
  }

  undo(): void {
    if (this.state.status !== 'playing' || !this.state.undoStack.length) return;
    this.state.blocks = cloneBlocks(this.state.undoStack.pop()!);
    this.state.moves = Math.max(0, this.state.moves - 1);
    this.state.hintHighlight = null;
    this.emit();
  }

  slideBlock(blockId: string, delta: number): boolean {
    if (this.state.status !== 'playing' || !delta) return false;
    const { level, blocks } = this.state;
    const exitRow = resolveExitRow(level, blocks);
    if (!canSlide(blocks, blockId, delta, level.width, level.height, exitRow)) {
      this.feedbackTick += 1;
      this.state.feedback = { kind: 'invalid', tick: this.feedbackTick };
      this.emit();
      return false;
    }
    const before = cloneBlocks(blocks);
    const next = slideBlockCopy(blocks, blockId, delta, level.width, level.height, exitRow);
    if (!next) return false;
    if (this.state.undoStack.length >= MAX_UNDO) this.state.undoStack.shift();
    this.state.undoStack.push(before);
    this.state.blocks = next;
    this.state.moves += 1;
    this.state.hintHighlight = null;
    if (isWin(next, level)) {
      const elapsed = this.state.startedAt ? Date.now() - this.state.startedAt : 0;
      this.state.elapsedMs = elapsed;
      const stars = starRating(this.state.moves, level.optimalMoves, elapsed);
      this.state.stars = stars;
      this.state.status = 'completed';
      const progress = blockExitStorage.markLevelComplete(
        level.difficulty,
        level.levelIndex,
        this.state.moves,
        stars,
        elapsed
      );
      this.state.maxUnlocked = { ...progress.difficulties };
      this.state.totalStars = progress.totalStars;
      this.state.levelsCompleted = levelsCompletedCount();
      this.feedbackTick += 1;
      this.state.feedback = { kind: 'win', tick: this.feedbackTick };
    }
    this.emit();
    return true;
  }

  /** Snap drag to nearest valid cell offset along block axis. */
  slideBlockTo(blockId: string, delta: number): boolean {
    if (!delta) return false;
    const direction = delta > 0 ? 1 : -1;
    const steps = Math.abs(delta);
    let moved = false;
    for (let i = 0; i < steps; i += 1) {
      if (!this.slideBlock(blockId, direction as 1 | -1)) break;
      moved = true;
    }
    return moved;
  }

  hint(): HintMove | null {
    if (this.state.status !== 'playing' || this.state.hintsLeft <= 0) return null;
    const { blocks, level } = this.state;
    const solved = solvePuzzle(blocks, level);
    if (!solved.firstMove) return null;
    this.state.hintsLeft -= 1;
    this.state.hintHighlight = solved.firstMove;
    this.emit();
    return solved.firstMove;
  }

  continueToNextLevel(): void {
    const progress = blockExitStorage.loadProgress();
    const { difficulty, levelIndex } = this.state;
    const nextIdx = levelIndex + 1;
    if (nextIdx > 20 || nextIdx > progress.difficulties[difficulty]) {
      this.openLevelSelect(difficulty);
      return;
    }
    this.startLevel(difficulty, nextIdx);
  }

  replayLevel(): void {
    this.resetLevel();
  }

  toggleHowToPlay(open?: boolean): void {
    this.state.howToPlayOpen = open ?? !this.state.howToPlayOpen;
    this.emit();
  }
}