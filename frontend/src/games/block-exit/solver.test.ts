import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, TOTAL_LEVELS, getLevel } from './levels';
import { isSolvable } from './solver';
import type { LevelDef } from './types';

function layoutKey(level: LevelDef): string {
  return [...level.blocks]
    .map((block) => `${block.isTarget ? 'T' : 'o'}:${block.orientation}:${block.length}@${block.row},${block.col}`)
    .sort()
    .join('|');
}

describe('block-exit levels', () => {
  it('exposes 80 levels across four difficulties', () => {
    expect(TOTAL_LEVELS).toBe(80);
    for (const difficulty of DIFFICULTIES) {
      const level = getLevel(difficulty, 1);
      expect(level.blocks.some((b) => b.isTarget)).toBe(true);
      expect(isSolvable(level)).toBe(true);
      expect(level.optimalMoves).toBeGreaterThan(0);
      const last = getLevel(difficulty, 20);
      expect(last.levelIndex).toBe(20);
      expect(isSolvable(last)).toBe(true);
    }
  }, 20000);

  it('makes 20 consecutive easy levels distinct, solvable, and progressively harder', () => {
    const keys: string[] = [];
    const rows: number[] = [];
    const counts: number[] = [];
    const pars: number[] = [];
    const empties: number[] = [];
    const lengths = new Set<number>();
    for (let index = 1; index <= 20; index += 1) {
      const level = getLevel('easy', index);
      const target = level.blocks.find((block) => block.isTarget);
      expect(target?.orientation).toBe('h');
      expect(level.exitRow).toBe(target?.row);
      expect((target?.col ?? 0) + (target?.length ?? 0)).toBeLessThanOrEqual(level.width);
      expect(level.blocks.some((block) => !block.isTarget && block.orientation === 'h')).toBe(true);
      expect(level.blocks.some((block) => block.orientation === 'v')).toBe(true);
      expect(isSolvable(level)).toBe(true);
      expect(level.optimalMoves).toBeGreaterThan(1);
      keys.push(layoutKey(level));
      rows.push(level.exitRow);
      counts.push(level.blocks.length);
      pars.push(level.optimalMoves);
      empties.push(level.width * level.height - level.blocks.reduce((sum, block) => sum + block.length, 0));
      level.blocks.forEach((block) => lengths.add(block.length));
    }
    expect(new Set(keys).size).toBe(20);
    expect(new Set(rows).size).toBeGreaterThanOrEqual(4);
    expect(new Set(counts).size).toBeGreaterThanOrEqual(2);
    expect(new Set(empties).size).toBeGreaterThanOrEqual(2);
    expect(lengths.has(2)).toBe(true);
    expect(lengths.has(3)).toBe(true);
    expect(counts[19]).toBeGreaterThan(counts[0]);
    expect(pars[19]).toBeGreaterThan(pars[0]);
    for (let index = 1; index < keys.length; index += 1) {
      expect(keys[index]).not.toBe(keys[index - 1]);
      expect(rows[index]).not.toBe(rows[index - 1]);
    }
    const easyKeys = new Set(keys);
    for (const difficulty of DIFFICULTIES) {
      if (difficulty === 'easy') continue;
      const first = getLevel(difficulty, 1);
      const last = getLevel(difficulty, 20);
      expect(easyKeys.has(layoutKey(first))).toBe(false);
      expect(layoutKey(first)).not.toBe(layoutKey(last));
      expect(first.exitRow).toBe(first.blocks.find((block) => block.isTarget)?.row);
      expect(last.blocks.length).toBeGreaterThan(first.blocks.length);
    }
  });
});