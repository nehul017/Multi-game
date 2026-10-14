import { escapeAnalysis, headDirection, occupancyMap, polylineCells, translatePoints } from './geometry';
import type { Arrow, ArrowDef, LevelDef, Point } from './types';

export function cloneArrows(arrows: Arrow[]): Arrow[] {
  return arrows.map((a) => ({
    ...a,
    points: a.points.map((p) => ({ ...p })),
  }));
}

export function arrowsFromDefs(defs: ArrowDef[]): Arrow[] {
  return defs.map((d) => ({
    ...d,
    points: d.points.map((p) => ({ ...p })),
    status: 'active' as const,
  }));
}

export function canEscape(
  arrow: Arrow,
  arrows: Arrow[],
  width: number,
  height: number
): { ok: true; steps: number } | { ok: false; blockerIds: string[] } {
  return escapeAnalysis(arrow, arrows, width, height);
}

export function isLevelComplete(arrows: Arrow[]): boolean {
  return arrows.every((a) => a.status === 'removed');
}

export function findEscapableArrow(arrows: Arrow[], width: number, height: number): string | null {
  for (const arrow of arrows) {
    if (arrow.status !== 'active') continue;
    if (escapeAnalysis(arrow, arrows, width, height).ok) return arrow.id;
  }
  return null;
}

export function solveRemovalOrder(level: Pick<LevelDef, 'width' | 'height' | 'arrows'>): string[] | null {
  const order: string[] = [];

  const dfs = (state: Arrow[]): boolean => {
    if (state.every((a) => a.status === 'removed')) return true;
    for (const arrow of state) {
      if (arrow.status !== 'active') continue;
      const check = escapeAnalysis(arrow, state, level.width, level.height);
      if (!check.ok) continue;
      const next = cloneArrows(state);
      const target = next.find((a) => a.id === arrow.id);
      if (!target) continue;
      target.status = 'removed';
      order.push(arrow.id);
      if (dfs(next)) return true;
      order.pop();
    }
    return false;
  };

  const initial = arrowsFromDefs(level.arrows);
  if (!dfs(initial)) return null;
  return order;
}

export function optimalMoveCount(level: Pick<LevelDef, 'width' | 'height' | 'arrows'>): number | null {
  const initial = arrowsFromDefs(level.arrows);
  const startKey = initial.map((a) => `${a.id}:${a.status}`).join('|');
  const queue: { state: Arrow[]; depth: number }[] = [{ state: initial, depth: 0 }];
  const seen = new Set<string>([startKey]);

  while (queue.length) {
    const { state, depth } = queue.shift()!;
    if (isLevelComplete(state)) return depth;
    for (const arrow of state) {
      if (arrow.status !== 'active') continue;
      if (!escapeAnalysis(arrow, state, level.width, level.height).ok) continue;
      const next = cloneArrows(state);
      const target = next.find((a) => a.id === arrow.id);
      if (!target) continue;
      target.status = 'removed';
      const key = next.map((a) => `${a.id}:${a.status}`).join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ state: next, depth: depth + 1 });
    }
  }
  return null;
}

export function starRating(moves: number, optimal: number | null, heartsLeft: number, maxHearts: number): number {
  const heartBonus = heartsLeft >= maxHearts ? 1 : 0;
  if (optimal == null || optimal <= 0) {
    if (moves <= 8 && heartsLeft === maxHearts) return 3;
    if (moves <= 14) return 2;
    return 1;
  }
  if (moves <= optimal && heartsLeft === maxHearts) return 3;
  if (moves <= optimal + 2 && heartsLeft >= maxHearts - 1) return 2;
  return Math.min(3, 1 + heartBonus);
}

/** Session score. Level 1 / 1 move / 3★ / 3 hearts = 972. */
export function levelScore(level: number, moves: number, stars: number, hearts: number): number {
  const raw = level * 100 + 400 - moves * 8 + stars * 120 + hearts * 40;
  return Math.max(100, raw);
}

/** Bent-path collision: shared cell between two active paths. */
export function pathsIntersect(a: Point[], b: Point[]): boolean {
  const ca = polylineCells(a);
  const cb = polylineCells(b);
  let hit = false;
  ca.forEach((cell) => {
    if (cb.has(cell)) hit = true;
  });
  if (hit) return true;
  return false;
}

export { headDirection, occupancyMap, polylineCells, translatePoints };
