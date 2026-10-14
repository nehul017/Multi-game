import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { headDirection, polylineLength, polylineWindow } from './geometry';
import {
  animateArrowEscapeStep,
  buildSnakePath,
  createSnakeEscapeState,
  planSnakeEscapeAnimation,
  sampleSnakeWindow,
  simplifyChainToVertices,
  snakeChainAllOutside,
  snakeDashParams,
  updateBodyFollowing,
} from './snake';
import type { Point } from './types';

function nearly(a: number, b: number, eps = 1e-6): void {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} to be close to ${b}`);
}

function last(points: Point[]): Point {
  return points[points.length - 1];
}

describe('Folded snake escape', () => {
  it('builds an ordered tail-to-head cell chain along bends', () => {
    const chain = buildSnakePath([
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ]);
    assert.deepEqual(chain, [
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ]);
    assert.equal(headDirection(simplifyChainToVertices(chain)), 'right');
  });

  it('moves the head first and pulls the body along the prior trail', () => {
    const chain = buildSnakePath([
      { x: 2, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 2 },
      { x: 3, y: 3 },
      { x: 4, y: 3 },
    ]);
    const body = polylineLength(chain);
    const next = updateBodyFollowing(chain, 'right', 1);
    nearly(polylineLength(next), body);
    assert.deepEqual(next[0], { x: 2, y: 2 });
    assert.deepEqual(last(next), { x: 5, y: 3 });
    assert.ok(next.some((p) => p.x === 3 && p.y === 2));
    assert.ok(next.some((p) => p.x === 3 && p.y === 3));
  });

  it('preserves body length while slithering through fractional steps', () => {
    const start = [
      { x: 0, y: 0 },
      { x: 0, y: 2 },
      { x: 2, y: 2 },
    ];
    const body = polylineLength(start);
    let travel = 0;
    for (let i = 0; i < 6; i += 1) {
      travel += 0.5;
      const window = updateBodyFollowing(start, 'right', travel);
      nearly(polylineLength(window), body);
    }
    const moved = updateBodyFollowing(start, 'right', 3);
    assert.ok(last(moved).x > 2);
    assert.ok(moved[0].x >= 0);
  });

  it('unfolds an L-shaped arrow after the tail clears the bend', () => {
    const ell = [
      { x: 0, y: 0 },
      { x: 0, y: 3 },
      { x: 4, y: 3 },
    ];
    const before = updateBodyFollowing(ell, 'right', 1);
    assert.ok(before.length >= 3);
    assert.ok(before.some((p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y - 3) < 1e-6));

    const unfolded = updateBodyFollowing(ell, 'right', 3);
    assert.equal(unfolded.length, 2);
    nearly(unfolded[0].x, 0);
    nearly(unfolded[0].y, 3);
    nearly(last(unfolded).x, 7);
    nearly(last(unfolded).y, 3);
  });

  it('unfolds a U-shaped arrow one bend at a time', () => {
    const u = [
      { x: 2, y: 5 },
      { x: 2, y: 8 },
      { x: 8, y: 8 },
      { x: 8, y: 5 },
    ];
    const afterFirst = updateBodyFollowing(u, 'up', 3);
    assert.ok(afterFirst.length >= 3);
    nearly(afterFirst[0].x, 2);
    nearly(afterFirst[0].y, 8);

    const straight = updateBodyFollowing(u, 'up', 9);
    assert.equal(straight.length, 2);
    nearly(straight[0].x, 8);
    nearly(straight[0].y, 8);
    nearly(last(straight).x, 8);
    nearly(last(straight).y, -4);
  });

  it('keeps a multi-bend snake continuous while the tail exits last', () => {
    const snake = [
      { x: 1, y: 1 },
      { x: 1, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 2 },
      { x: 7, y: 2 },
    ];
    const body = polylineLength(snake);
    const state = createSnakeEscapeState(snake, 'right', 20, 1000);
    const start = sampleSnakeWindow(state, 0);
    nearly(polylineLength(start), body);
    assert.deepEqual(start[0], snake[0]);
    assert.deepEqual(last(start), last(snake));

    const mid = sampleSnakeWindow(state, 6);
    nearly(polylineLength(mid), body);
    assert.ok(last(mid).x > last(snake).x);
    assert.ok(mid[0].y > 1);

    const tailLeaving = sampleSnakeWindow(state, body);
    nearly(tailLeaving[0].x, last(snake).x);
    nearly(tailLeaving[0].y, last(snake).y);
    assert.ok(last(tailLeaving).x > last(snake).x);
  });

  it('advances the head in every cardinal direction', () => {
    const cases: Array<{ dir: 'up' | 'down' | 'left' | 'right'; points: Point[] }> = [
      { dir: 'right', points: [{ x: 2, y: 3 }, { x: 5, y: 3 }] },
      { dir: 'left', points: [{ x: 8, y: 3 }, { x: 5, y: 3 }] },
      { dir: 'down', points: [{ x: 4, y: 1 }, { x: 4, y: 4 }] },
      { dir: 'up', points: [{ x: 4, y: 6 }, { x: 4, y: 3 }] },
    ];
    for (const { dir, points } of cases) {
      const next = updateBodyFollowing(points, dir, 2);
      if (dir === 'right') assert.ok(last(next).x > last(points).x);
      if (dir === 'left') assert.ok(last(next).x < last(points).x);
      if (dir === 'down') assert.ok(last(next).y > last(points).y);
      if (dir === 'up') assert.ok(last(next).y < last(points).y);
      nearly(polylineLength(next), polylineLength(points));
    }
  });

  it('uses a dash window whose offset matches head travel', () => {
    const dash = snakeDashParams(6, 2.5, 16, 10);
    assert.equal(dash.dashArray, '60 160');
    nearly(dash.dashOffset, -25);
    const visible = polylineWindow(
      [
        { x: 0, y: 0 },
        { x: 16, y: 0 },
      ],
      2.5,
      8.5
    );
    nearly(polylineLength(visible), 6);
    nearly(visible[0].x, 2.5);
    nearly(last(visible).x, 8.5);
  });

  it('requires extra head travel before the tail clears the board', () => {
    const snake = [
      { x: 2, y: 5 },
      { x: 2, y: 8 },
      { x: 6, y: 8 },
    ];
    const plan = planSnakeEscapeAnimation(snake, 'right', 4, 24, 30, 2);
    assert.ok(plan.headTravelCells > 4);
    assert.ok(plan.headTravelCells > plan.bodyLength);
    assert.ok(plan.chainLength >= 5);
  });

  it('samples a time-based snake until the tail has left', () => {
    const points = [
      { x: 2, y: 4 },
      { x: 6, y: 4 },
    ];
    const plan = planSnakeEscapeAnimation(points, 'right', 4, 16, 12, 2);
    const state = createSnakeEscapeState(points, 'right', plan.headTravelCells, plan.durationMs);
    const start = animateArrowEscapeStep(state, 0, 18, 16, 12, 2, plan.headTravelCells, 10);
    assert.equal(start.done, false);
    nearly(start.travel, 0);
    assert.match(start.path, /M /);
    assert.ok(start.dashArray.length > 0);

    const mid = animateArrowEscapeStep(
      state,
      plan.durationMs * 0.4,
      18,
      16,
      12,
      2,
      plan.headTravelCells,
      10
    );
    assert.equal(mid.done, false);
    assert.ok(mid.travel > 0);
    assert.ok(mid.dashOffset < 0);

    const end = animateArrowEscapeStep(
      state,
      plan.durationMs,
      18,
      16,
      12,
      2,
      plan.headTravelCells,
      10
    );
    assert.equal(end.done, true);
    assert.equal(
      snakeChainAllOutside(end.window, 16, 12, 2) || end.travel >= plan.headTravelCells,
      true
    );
  });

  it('detects when the entire snake has left the puzzle bounds', () => {
    const chain = [
      { x: -1, y: 3 },
      { x: 0, y: 3 },
      { x: 1, y: 3 },
    ];
    assert.equal(snakeChainAllOutside(chain, 24, 30, 0), false);
    assert.equal(
      snakeChainAllOutside(
        [
          { x: 25, y: 3 },
          { x: 26, y: 3 },
          { x: 27, y: 3 },
        ],
        24,
        30,
        0
      ),
      true
    );
  });
});
