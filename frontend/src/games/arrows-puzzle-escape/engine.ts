import { getLevel } from './levels';
import { dirVector } from './geometry';
import {
  arrowsFromDefs,
  canEscape,
  cloneArrows,
  findEscapableArrow,
  isLevelComplete,
  starRating,
} from './puzzle';
import { ARROW_MOTION } from './motion';
import { arrowsStorage, resumeLevelFrom } from './storage';
import type { ArrowsSnapshot, Arrow, Direction, GameStatus, LevelDef } from './types';

const MAX_HEARTS = 3;
/** Stay locked until the directional nudge has returned to the cell. */
const BLOCK_LOCK_MS = ARROW_MOTION.nudgeMs + 40;

interface InternalState {
  status: GameStatus;
  level: number;
  maxUnlocked: number;
  levelDef: LevelDef;
  arrows: Arrow[];
  initialArrows: Arrow[];
  moves: number;
  hearts: number;
  heartPulse: number;
  inputLocked: boolean;
  blockLockTimer: ReturnType<typeof setTimeout> | null;
  startedAt: number;
  hintArrowId: string | null;
  feedback: ArrowsSnapshot['feedback'];
  highlightBlockerIds: string[];
  soundOn: boolean;
  reducedMotion: boolean;
  completionTick: number;
  layoutEpoch: number;
  motionSerial: number;
  stars: number | null;
  completing: boolean;
}

export class ArrowsEngine {
  private listeners = new Set<() => void>();
  private state: InternalState;

  constructor() {
    const progress = arrowsStorage.loadProgress();
    const prefs = arrowsStorage.loadPrefs();
    this.state = this.buildLevel(resumeLevelFrom(progress), progress.maxUnlocked, 'ready', prefs.soundOn, {
      layoutEpoch: 0,
      motionSerial: 0,
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): ArrowsSnapshot {
    const active = this.state.arrows.filter((a) => a.status !== 'removed');
    return {
      status: this.state.status,
      level: this.state.level,
      maxUnlocked: this.state.maxUnlocked,
      width: this.state.levelDef.width,
      height: this.state.levelDef.height,
      arrows: cloneArrows(this.state.arrows),
      initialArrows: cloneArrows(this.state.initialArrows),
      remaining: active.length,
      moves: this.state.moves,
      hearts: this.state.hearts,
      maxHearts: MAX_HEARTS,
      heartPulse: this.state.heartPulse,
      inputLocked: this.state.inputLocked,
      startedAt: this.state.startedAt,
      elapsedMs: this.state.startedAt ? Date.now() - this.state.startedAt : 0,
      hintArrowId: this.state.hintArrowId,
      feedback: this.state.feedback,
      highlightBlockerIds: [...this.state.highlightBlockerIds],
      stars: this.state.stars,
      optimalMoves: this.state.levelDef.optimalMoves ?? null,
      soundOn: this.state.soundOn,
      reducedMotion: this.state.reducedMotion,
      completionTick: this.state.completionTick,
      layoutEpoch: this.state.layoutEpoch,
    };
  }

  setReducedMotion(on: boolean): void {
    this.state.reducedMotion = on;
    this.emit();
  }

  toggleSound(): void {
    this.state.soundOn = !this.state.soundOn;
    arrowsStorage.savePrefs({ soundOn: this.state.soundOn });
    this.emit();
  }

  startLevel(level?: number): void {
    const progress = arrowsStorage.loadProgress();
    const target = level ?? Math.min(this.state.level, progress.maxUnlocked);
    this.clearBlockLock();
    this.state = this.buildLevel(target, progress.maxUnlocked, 'playing', this.state.soundOn, {
      layoutEpoch: this.state.layoutEpoch,
      motionSerial: this.state.motionSerial,
    });
    this.state.startedAt = Date.now();
    arrowsStorage.rememberLevel(target);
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

  restartLevel(): void {
    const progress = arrowsStorage.loadProgress();
    this.clearBlockLock();
    this.state = this.buildLevel(this.state.level, progress.maxUnlocked, 'playing', this.state.soundOn, {
      layoutEpoch: this.state.layoutEpoch,
      motionSerial: this.state.motionSerial,
    });
    this.state.startedAt = Date.now();
    arrowsStorage.rememberLevel(this.state.level);
    this.emit();
  }

  tapArrow(id: string): 'ignored' | 'blocked' | 'escaping' {
    if (this.state.status !== 'playing' || this.state.completing || this.state.inputLocked) {
      return 'ignored';
    }
    const arrow = this.state.arrows.find((a) => a.id === id);
    if (!arrow || arrow.status !== 'active') return 'ignored';

    this.state.hintArrowId = null;
    this.state.highlightBlockerIds = [];

    const check = canEscape(
      arrow,
      this.state.arrows,
      this.state.levelDef.width,
      this.state.levelDef.height
    );

    if (!check.ok) {
      this.state.moves += 1;
      this.state.feedback = {
        kind: 'blocked',
        arrowId: id,
        blockerIds: check.blockerIds,
        tick: Date.now(),
      };
      this.state.highlightBlockerIds = check.blockerIds;
      this.loseHeart();
      this.state.inputLocked = true;
      this.clearBlockLock();
      this.state.blockLockTimer = setTimeout(() => {
        this.state.inputLocked = false;
        this.state.blockLockTimer = null;
        this.emit();
      }, BLOCK_LOCK_MS);
      this.emit();
      return 'blocked';
    }

    this.state.moves += 1;
    this.state.motionSerial += 1;
    arrow.status = 'escaping';
    arrow.escapeSteps = check.steps;
    arrow.escapeSerial = this.state.motionSerial;
    this.state.inputLocked = true;
    this.state.feedback = {
      kind: 'escape',
      arrowId: id,
      tick: Date.now(),
      steps: check.steps,
      serial: this.state.motionSerial,
    };
    this.emit();
    return 'escaping';
  }

  completeEscape(id: string, serial: number): void {
    if (this.state.status !== 'playing') return;
    if (serial !== this.state.motionSerial) return;
    const arrow = this.state.arrows.find((a) => a.id === id);
    if (!arrow || arrow.status !== 'escaping' || arrow.escapeSerial !== serial) return;
    arrow.status = 'removed';
    arrow.escapeSteps = undefined;
    arrow.escapeSerial = undefined;
    this.state.highlightBlockerIds = [];
    this.state.inputLocked = false;

    if (isLevelComplete(this.state.arrows)) {
      this.state.completing = true;
      const optimal = this.state.levelDef.optimalMoves ?? null;
      this.state.stars = starRating(
        this.state.moves,
        optimal,
        this.state.hearts,
        MAX_HEARTS
      );
      const progress = arrowsStorage.markLevelComplete(
        this.state.level,
        this.state.moves,
        this.state.stars
      );
      this.state.maxUnlocked = progress.maxUnlocked;
      this.state.status = 'completed';
      this.state.completionTick += 1;
    }
    this.emit();
  }

  hint(): boolean {
    if (this.state.status !== 'playing' || this.state.inputLocked) return false;
    const id = findEscapableArrow(
      this.state.arrows,
      this.state.levelDef.width,
      this.state.levelDef.height
    );
    this.state.hintArrowId = id;
    this.emit();
    return Boolean(id);
  }

  continueToNextLevel(): void {
    if (this.state.status !== 'completed') return;
    const next = this.state.level + 1;
    if (next > this.state.maxUnlocked) return;
    this.startLevel(next);
  }

  replayLevel(): void {
    this.restartLevel();
  }

  retryAfterGameOver(): void {
    this.restartLevel();
  }

  private loseHeart(): void {
    if (this.state.hearts <= 0) return;
    this.state.hearts -= 1;
    this.state.heartPulse += 1;
    if (this.state.hearts <= 0) {
      this.state.status = 'gameover';
      this.state.inputLocked = false;
      this.clearBlockLock();
    }
  }

  private clearBlockLock(): void {
    if (this.state.blockLockTimer) {
      clearTimeout(this.state.blockLockTimer);
      this.state.blockLockTimer = null;
    }
  }

  private buildLevel(
    level: number,
    maxUnlocked: number,
    status: GameStatus,
    soundOn: boolean,
    motion: { layoutEpoch: number; motionSerial: number }
  ): InternalState {
    const levelDef = getLevel(level);
    const arrows = arrowsFromDefs(levelDef.arrows);
    return {
      status,
      level,
      maxUnlocked,
      levelDef,
      arrows,
      initialArrows: cloneArrows(arrows),
      moves: 0,
      hearts: MAX_HEARTS,
      heartPulse: 0,
      inputLocked: false,
      blockLockTimer: null,
      startedAt: 0,
      hintArrowId: null,
      feedback: null,
      highlightBlockerIds: [],
      soundOn,
      reducedMotion:
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      completionTick: 0,
      layoutEpoch: motion.layoutEpoch + 1,
      motionSerial: motion.motionSerial + 1,
      stars: null,
      completing: false,
    };
  }

  private emit(): void {
    this.listeners.forEach((l) => l());
  }
}

/** Exported for animation layer. */
export function escapeTranslate(dir: Direction, steps: number, unit: number) {
  const v = dirVector(dir);
  return { x: v.x * steps * unit, y: v.y * steps * unit };
}
