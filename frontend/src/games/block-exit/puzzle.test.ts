import { afterEach, describe, expect, it, vi } from 'vitest';
import { BlockExitEngine } from './engine';
import { getLevel } from './levels';
import {
  blockCells,
  blocksFromDefs,
  canSlide,
  isWin,
  maxSlide,
  resolveExitRow,
  slideBlockCopy,
  snapSlideDelta,
} from './puzzle';
import { isSolvable, solvePuzzle } from './solver';
import type { Block, Difficulty, LevelDef } from './types';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('block-exit puzzle rules', () => {
  it('slides horizontal blocks on columns and vertical blocks on rows', () => {
    const level = getLevel('easy', 1);
    const blocks = blocksFromDefs(level.blocks);
    const horizontal = blocks.find((b) => b.orientation === 'h' && !b.isTarget) ?? blocks.find((b) => b.isTarget)!;
    const exitRow = resolveExitRow(level, blocks);
    const vertical = blocks.find(
      (block) =>
        block.orientation === 'v' &&
        (canSlide(blocks, block.id, 1, level.width, level.height, exitRow) ||
          canSlide(blocks, block.id, -1, level.width, level.height, exitRow))
    );
    expect(vertical).toBeTruthy();

    if (canSlide(blocks, horizontal.id, 1, level.width, level.height, exitRow)) {
      const next = slideBlockCopy(blocks, horizontal.id, 1, level.width, level.height, exitRow)!;
      const moved = next.find((b) => b.id === horizontal.id)!;
      expect(moved.col).toBe(horizontal.col + 1);
      expect(moved.row).toBe(horizontal.row);
    }

    const direction = canSlide(blocks, vertical!.id, 1, level.width, level.height, exitRow) ? 1 : -1;
    const dropped = slideBlockCopy(blocks, vertical!.id, direction, level.width, level.height, exitRow)!;
    const movedV = dropped.find((b) => b.id === vertical!.id)!;
    expect(movedV.row).toBe(vertical!.row + direction);
    expect(movedV.col).toBe(vertical!.col);
  });

  it('rejects overlaps and keeps non-target blocks inside the board', () => {
    const blocks = blocksFromDefs([
      { id: 't', row: 2, col: 0, length: 2, orientation: 'h', isTarget: true },
      { id: 'v', row: 2, col: 3, length: 2, orientation: 'v' },
      { id: 'h', row: 0, col: 4, length: 2, orientation: 'h' },
    ]);
    expect(maxSlide(blocks, 't', 1, 6, 6, 2)).toBe(1);
    expect(slideBlockCopy(blocks, 't', 2, 6, 6, 2)).toBeNull();
    expect(canSlide(blocks, 'h', 1, 6, 6, 2)).toBe(false);
    expect(canSlide(blocks, 't', -1, 6, 6, 2)).toBe(false);

    const cleared = slideBlockCopy(blocks, 'v', 1, 6, 6, 2)!;
    expect(maxSlide(cleared, 't', 1, 6, 6, 2)).toBeGreaterThan(1);
    const blocker = cleared.find((b) => b.id === 'v')!;
    expect(blocker.col).toBe(3);
    expect(blocker.row).toBe(3);
  });

  it('lets only the target enter the exit on its own row', () => {
    const width = 6;
    const height = 6;
    const exitRow = 3;
    const blocks = blocksFromDefs([
      { id: 't', row: exitRow, col: 2, length: 2, orientation: 'h', isTarget: true },
      { id: 'h', row: 0, col: 0, length: 2, orientation: 'h' },
      { id: 'v', row: 4, col: 5, length: 2, orientation: 'v' },
    ]);
    const level = { width, exitRow };
    const target = blocks.find((b) => b.isTarget)!;
    target.col = width - target.length;
    expect(isWin(blocks, level)).toBe(false);
    expect(canSlide(blocks, target.id, 1, width, height, exitRow)).toBe(true);

    const exited = slideBlockCopy(blocks, target.id, 1, width, height, exitRow)!;
    const moved = exited.find((b) => b.id === target.id)!;
    expect(moved.row).toBe(exitRow);
    expect(moved.col + moved.length).toBe(width + 1);
    expect(isWin(exited, level)).toBe(true);
    expect(canSlide(exited, target.id, 1, width, height, exitRow)).toBe(false);

    const offRow = blocksFromDefs([
      { id: 't', row: exitRow - 1, col: width - 2, length: 2, orientation: 'h', isTarget: true },
    ]);
    expect(canSlide(offRow, 't', 1, width, height, exitRow)).toBe(false);
    expect(isWin(offRow, level)).toBe(false);
  });

  it('completes the current level, then loads a different next board', () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => mem.get(key) ?? null,
        setItem: (key: string, value: string) => {
          mem.set(key, value);
        },
        removeItem: (key: string) => {
          mem.delete(key);
        },
      },
    });
    const engine = new BlockExitEngine();
    engine.startLevel('easy', 1);
    const opening = engine.getSnapshot().blocks.map((block) => `${block.row},${block.col}`).join('|');
    let guard = 0;
    while (engine.getSnapshot().status !== 'completed' && guard < 80) {
      const snap = engine.getSnapshot();
      const step = solvePuzzle(snap.blocks, snap.level).firstMove;
      expect(step).not.toBeNull();
      expect(engine.slideBlock(step!.blockId, step!.delta)).toBe(true);
      guard += 1;
    }
    const done = engine.getSnapshot();
    expect(done.status).toBe('completed');
    expect(done.stars).toBeGreaterThan(0);
    expect(isWin(done.blocks, done.level)).toBe(true);

    engine.continueToNextLevel();
    const next = engine.getSnapshot();
    expect(next.status).toBe('playing');
    expect(next.levelIndex).toBe(2);
    expect(next.moves).toBe(0);
    expect(next.level.exitRow).toBe(next.blocks.find((block) => block.isTarget)!.row);
    expect(next.blocks.map((block) => `${block.row},${block.col}`).join('|')).not.toBe(opening);
    expect(next.level.exitRow).not.toBe(done.level.exitRow);
  });

  it('snaps drags symmetrically and stays inside the free range', () => {
    expect(snapSlideDelta(60, 40, 5, 5)).toBe(2);
    expect(snapSlideDelta(-60, 40, 5, 5)).toBe(-2);
    expect(snapSlideDelta(20, 40, 5, 5)).toBe(1);
    expect(snapSlideDelta(-20, 40, 5, 5)).toBe(-1);
    expect(snapSlideDelta(1000, 40, 3, 4)).toBe(3);
    expect(snapSlideDelta(-1000, 40, 3, 4)).toBe(-4);
    expect(snapSlideDelta(0, 40, 3, 3)).toBe(0);
  });

  it('validates curated easy level is solvable', () => {
    const level = getLevel('easy', 1);
    expect(isSolvable(level)).toBe(true);
  });

  it('solves several board shapes without overlap, axis drift, or a side-door exit', () => {
    const samples: Array<[Difficulty, number]> = [
      ['easy', 1],
      ['easy', 10],
      ['easy', 20],
      ['medium', 1],
      ['medium', 12],
      ['hard', 1],
    ];
    for (const [difficulty, levelIndex] of samples) {
      const level = getLevel(difficulty, levelIndex);
      let blocks = blocksFromDefs(level.blocks);
      expect(resolveExitRow(level, blocks)).toBe(level.exitRow);
      let guard = 0;
      while (!isWin(blocks, level) && guard < 100) {
        const step = solvePuzzle(blocks, level).firstMove;
        expect(step).not.toBeNull();
        const before = blocks.find((b) => b.id === step!.blockId)!;
        const exitRow = resolveExitRow(level, blocks);
        const next = slideBlockCopy(blocks, step!.blockId, step!.delta, level.width, level.height, exitRow);
        expect(next).not.toBeNull();
        blocks = next!;
        const after = blocks.find((b) => b.id === before.id)!;
        if (before.orientation === 'h') expect(after.row).toBe(before.row);
        else expect(after.col).toBe(before.col);
        expect(occupiedCleanly(blocks, level)).toBe(true);
        guard += 1;
      }
      expect(isWin(blocks, level)).toBe(true);
      const target = blocks.find((b) => b.isTarget)!;
      expect(target.orientation).toBe('h');
      expect(target.row).toBe(level.exitRow);
      expect(target.col + target.length).toBe(level.width + 1);
    }
  }, 20000);
});

function occupiedCleanly(blocks: Block[], level: LevelDef): boolean {
  const seen = new Set<string>();
  const exitRow = resolveExitRow(level, blocks);
  for (const block of blocks) {
    for (const [r, c] of blockCells(block)) {
      const inside = r >= 0 && c >= 0 && r < level.height && c < level.width;
      const gate = Boolean(block.isTarget) && block.orientation === 'h' && r === exitRow && c === level.width;
      if (!inside && !gate) return false;
      if (!inside) continue;
      const key = `${r},${c}`;
      if (seen.has(key)) return false;
      seen.add(key);
    }
  }
  return true;
}
