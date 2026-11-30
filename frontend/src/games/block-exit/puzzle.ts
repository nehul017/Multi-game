import type { Block, BlockDef, LevelDef, Orientation } from './types';

export const BLOCK_COLORS = ['#3b82f6', '#8b5cf6', '#14b8a6', '#f97316', '#22c55e', '#eab308'];

export const TARGET_COLOR = '#ef4444';

export function blockCells(block: Pick<Block, 'row' | 'col' | 'length' | 'orientation'>): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < block.length; i += 1) {
    if (block.orientation === 'h') out.push([block.row, block.col + i]);
    else out.push([block.row + i, block.col]);
  }
  return out;
}

export function cloneBlocks(blocks: Block[]): Block[] {
  return blocks.map((b) => ({ ...b }));
}

export function blocksFromDefs(defs: BlockDef[]): Block[] {
  let colorIdx = 0;
  return defs.map((d) => ({
    ...d,
    color: d.isTarget ? TARGET_COLOR : d.color ?? BLOCK_COLORS[colorIdx++ % BLOCK_COLORS.length],
  }));
}

function occupancy(
  blocks: Block[],
  width: number,
  height: number,
  ignoreId?: string
): Map<string, string> {
  const map = new Map<string, string>();
  for (const block of blocks) {
    if (block.id === ignoreId) continue;
    for (const [r, c] of blockCells(block)) {
      if (r < 0 || c < 0 || r >= height || c >= width) continue;
      map.set(`${r},${c}`, block.id);
    }
  }
  return map;
}

/** Horizontal target blocks exit to the right on their own row. */
export function resolveExitRow(
  level: Pick<LevelDef, 'exitRow'>,
  blocks: Pick<Block, 'isTarget' | 'orientation' | 'row'>[]
): number {
  const target = blocks.find((b) => b.isTarget && b.orientation === 'h');
  return target ? target.row : level.exitRow;
}

/** The single cell just outside the right edge, on the exit row. */
function isExitGate(
  block: Block,
  r: number,
  c: number,
  width: number,
  height: number,
  exitRow?: number
): boolean {
  if (exitRow == null || !block.isTarget || block.orientation !== 'h') return false;
  if (block.row !== exitRow || exitRow < 0 || exitRow >= height) return false;
  return r === exitRow && c === width;
}

function cellAllowed(
  block: Block,
  r: number,
  c: number,
  width: number,
  height: number,
  exitRow?: number
): boolean {
  if (r >= 0 && c >= 0 && r < height && c < width) return true;
  return isExitGate(block, r, c, width, height, exitRow);
}

export function canSlide(
  blocks: Block[],
  blockId: string,
  delta: number,
  width: number,
  height: number,
  exitRow?: number
): boolean {
  if (!Number.isInteger(delta) || delta === 0) return false;
  const block = blocks.find((b) => b.id === blockId);
  if (!block) return false;
  const occ = occupancy(blocks, width, height, blockId);
  const step = delta > 0 ? 1 : -1;
  const steps = Math.abs(delta);
  let row = block.row;
  let col = block.col;
  for (let s = 0; s < steps; s += 1) {
    if (block.orientation === 'h') col += step;
    else row += step;
    for (let i = 0; i < block.length; i += 1) {
      const r = block.orientation === 'h' ? row : row + i;
      const c = block.orientation === 'h' ? col + i : col;
      if (!cellAllowed(block, r, c, width, height, exitRow)) return false;
      if (r >= 0 && c >= 0 && r < height && c < width && occ.has(`${r},${c}`)) return false;
    }
  }
  return true;
}

export function maxSlide(
  blocks: Block[],
  blockId: string,
  direction: 1 | -1,
  width: number,
  height: number,
  exitRow?: number
): number {
  let moved = 0;
  let state = cloneBlocks(blocks);
  while (canSlide(state, blockId, direction, width, height, exitRow)) {
    const next = slideBlockCopy(state, blockId, direction, width, height, exitRow);
    if (!next) break;
    state = next;
    moved += 1;
  }
  return moved;
}

export function slideBlockCopy(
  blocks: Block[],
  blockId: string,
  delta: number,
  width: number,
  height: number,
  exitRow?: number
): Block[] | null {
  if (!canSlide(blocks, blockId, delta, width, height, exitRow)) return null;
  const next = cloneBlocks(blocks);
  const block = next.find((b) => b.id === blockId);
  if (!block) return null;
  if (block.orientation === 'h') block.col += delta;
  else block.row += delta;
  return next;
}

/** Snap a pixel drag to a whole cell. Negative distances round away from zero so left/up match right/down. */
export function snapSlideDelta(px: number, pitch: number, maxPos: number, maxNeg: number): number {
  if (!pitch || !Number.isFinite(px) || !Number.isFinite(pitch)) return 0;
  const steps = px / pitch;
  const rounded = steps >= 0 ? Math.round(steps) : -Math.round(-steps);
  return Math.max(-maxNeg, Math.min(maxPos, rounded));
}

export function encodeState(blocks: Block[]): string {
  return [...blocks]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((b) => `${b.id}:${b.row},${b.col}`)
    .join('|');
}

export function isWin(blocks: Block[], level: Pick<LevelDef, 'width' | 'exitRow'>): boolean {
  const target = blocks.find((b) => b.isTarget);
  if (!target || target.orientation !== 'h') return false;
  const exitRow = resolveExitRow(level, blocks);
  if (target.row !== exitRow) return false;
  return target.col + target.length > level.width;
}

export function starRating(moves: number, optimal: number, timeMs: number): number {
  if (moves <= optimal) return 3;
  if (moves <= optimal + 3) return 2;
  if (timeMs < 120_000 && moves <= optimal + 6) return 2;
  return 1;
}

/** Session score aligned with backend plausibility caps. */
export function levelScore(globalId: number, moves: number, stars: number, blockCount: number): number {
  const raw = globalId * 80 + 500 - moves * 6 + stars * 150 + blockCount * 5;
  return Math.max(120, raw);
}

export function blockAtPointer(
  blocks: Block[],
  row: number,
  col: number
): Block | undefined {
  return blocks.find((b) => blockCells(b).some(([r, c]) => r === row && c === col));
}

export type MoveDir = 'left' | 'right' | 'up' | 'down';

export function orientationAllows(block: Block, dir: MoveDir): boolean {
  if (block.orientation === 'h') return dir === 'left' || dir === 'right';
  return dir === 'up' || dir === 'down';
}

export function deltaForDir(dir: MoveDir): number {
  if (dir === 'right' || dir === 'down') return 1;
  return -1;
}

export function fitsBoard(
  row: number,
  col: number,
  length: number,
  orientation: Orientation,
  width: number,
  height: number
): boolean {
  if (orientation === 'h') {
    return row >= 0 && row < height && col >= 0 && col + length <= width;
  }
  return col >= 0 && col < width && row >= 0 && row + length <= height;
}