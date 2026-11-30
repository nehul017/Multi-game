import { canSlide, cloneBlocks, encodeState, isWin, resolveExitRow, slideBlockCopy } from './puzzle';
import type { Block, HintMove, LevelDef } from './types';

export interface SolveResult {
  optimalMoves: number | null;
  firstMove: HintMove | null;
}

function neighbors(blocks: Block[], level: LevelDef): { next: Block[]; move: HintMove }[] {
  const out: { next: Block[]; move: HintMove }[] = [];
  const exitRow = resolveExitRow(level, blocks);
  for (const block of blocks) {
    for (const delta of [-1, 1] as const) {
      if (!canSlide(blocks, block.id, delta, level.width, level.height, exitRow)) continue;
      const next = slideBlockCopy(blocks, block.id, delta, level.width, level.height, exitRow);
      if (!next) continue;
      const moved = next.find((b) => b.id === block.id)!;
      out.push({
        next,
        move: { blockId: block.id, delta, newRow: moved.row, newCol: moved.col },
      });
    }
  }
  return out;
}

export function solvePuzzle(blocks: Block[], level: LevelDef, maxStates = Number.POSITIVE_INFINITY): SolveResult {
  const startKey = encodeState(blocks);
  const queue: { state: Block[]; depth: number; first: HintMove | null }[] = [
    { state: cloneBlocks(blocks), depth: 0, first: null },
  ];
  const seen = new Set<string>([startKey]);

  while (queue.length) {
    if (seen.size >= maxStates) return { optimalMoves: null, firstMove: null };
    const { state, depth, first } = queue.shift()!;
    if (isWin(state, level)) {
      return { optimalMoves: depth, firstMove: first };
    }
    if (depth >= 120) continue;
    for (const { next, move } of neighbors(state, level)) {
      const key = encodeState(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({
        state: next,
        depth: depth + 1,
        first: first ?? move,
      });
    }
  }
  return { optimalMoves: null, firstMove: null };
}

export function isSolvable(level: LevelDef, blocks?: Block[]): boolean {
  const initial = blocks ?? level.blocks.map((b) => ({ ...b, color: '#888' }));
  return solvePuzzle(initial as Block[], level).optimalMoves !== null;
}