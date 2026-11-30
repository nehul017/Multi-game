import baked from './levels-baked.json';
import { blocksFromDefs } from './puzzle';
import { solvePuzzle } from './solver';
import type { BlockDef, Difficulty, LevelDef } from './types';

export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];
export const LEVELS_PER_DIFFICULTY = 20;
export const TOTAL_LEVELS = 80;

const BOARD: Record<Difficulty, { width: number; height: number }> = {
  easy: { width: 6, height: 6 },
  medium: { width: 6, height: 6 },
  hard: { width: 6, height: 6 },
  expert: { width: 6, height: 6 },
};

function exitRowFor(blocks: BlockDef[]): number {
  const target = blocks.find((block) => block.isTarget && block.orientation === 'h');
  return target ? target.row : 0;
}

const PACK = baked as Record<Difficulty, BlockDef[][]>;

const optimalCache = new Map<number, number>();
const levelCache = new Map<number, LevelDef>();

function buildLevel(difficulty: Difficulty, levelIndex: number): LevelDef {
  const board = BOARD[difficulty];
  const templates = PACK[difficulty];
  const blocks = (templates[(levelIndex - 1) % templates.length] ?? templates[0]).map((b) => ({
    ...b,
    length: b.length as 2 | 3,
    orientation: b.orientation as 'h' | 'v',
  }));
  const globalId = DIFFICULTIES.indexOf(difficulty) * 20 + levelIndex;
  const level: LevelDef = {
    globalId,
    difficulty,
    levelIndex,
    width: board.width,
    height: board.height,
    exitRow: exitRowFor(blocks),
    blocks,
    optimalMoves: 10,
  };
  let optimal = optimalCache.get(globalId);
  if (optimal == null) {
    const initial = blocksFromDefs(blocks);
    optimal = solvePuzzle(initial, level).optimalMoves ?? 10;
    optimalCache.set(globalId, optimal);
  }
  level.optimalMoves = optimal;
  return level;
}

export function getLevel(difficulty: Difficulty, levelIndex: number): LevelDef {
  const globalId = DIFFICULTIES.indexOf(difficulty) * 20 + levelIndex;
  const cached = levelCache.get(globalId);
  if (cached) {
    return { ...cached, blocks: cached.blocks.map((b) => ({ ...b })) };
  }
  const built = buildLevel(difficulty, levelIndex);
  levelCache.set(globalId, { ...built, blocks: built.blocks.map((b) => ({ ...b })) });
  return buildLevel(difficulty, levelIndex);
}

export function getLevelByGlobalId(globalId: number): LevelDef | null {
  const idx = Math.max(0, Math.min(3, Math.floor((globalId - 1) / 20)));
  const levelIndex = ((globalId - 1) % 20) + 1;
  if (globalId < 1 || globalId > 80) return null;
  return getLevel(DIFFICULTIES[idx], levelIndex);
}

export function globalIdFor(difficulty: Difficulty, levelIndex: number): number {
  return DIFFICULTIES.indexOf(difficulty) * 20 + levelIndex;
}

export function difficultyFromGlobalId(globalId: number): { difficulty: Difficulty; levelIndex: number } {
  const idx = Math.max(0, Math.min(3, Math.floor((globalId - 1) / 20)));
  const levelIndex = ((globalId - 1) % 20) + 1;
  return { difficulty: DIFFICULTIES[idx], levelIndex };
}