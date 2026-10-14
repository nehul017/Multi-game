import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  arrowCenterlinePath,
  escapeAnalysis,
  escapeAnimationDistance,
  extendPolyline,
  headExitRayBlockers,
  headExitRayCells,
  polylineBounds,
  polylineLength,
  polylineWindow,
  rigidSlidePoints,
} from './geometry';
import { arrowsFromDefs } from './puzzle';

describe('Arrow path geometry', () => {
  it('keeps every segment length when the whole snake slides rigidly', () => {
    const snake = [
      { x: 2, y: 8 },
      { x: 6, y: 8 },
      { x: 6, y: 4 },
      { x: 10, y: 4 },
    ];
    const slid = rigidSlidePoints(snake, 'right', 3);
    assert.deepEqual(slid, [
      { x: 5, y: 8 },
      { x: 9, y: 8 },
      { x: 9, y: 4 },
      { x: 13, y: 4 },
    ]);
    assert.equal(Math.abs(slid[1].x - slid[0].x), 4);
    assert.equal(Math.abs(slid[2].y - slid[1].y), 4);
  });

  it('draws one sharp continuous path through all bends', () => {
    const d = arrowCenterlinePath(
      [
        { x: 1, y: 2 },
        { x: 4, y: 2 },
        { x: 4, y: 5 },
      ],
      10
    );
    assert.match(d, /^M 10 20 L 40 20 L 40 50$/);
    assert.doesNotMatch(d, /Q /);
  });

  it('blocks when another path crosses the head exit ray', () => {
    const arrows = arrowsFromDefs([
      { id: 'a', points: [{ x: 4, y: 5 }, { x: 10, y: 5 }] },
      { id: 'b', points: [{ x: 12, y: 5 }, { x: 12, y: 8 }] },
    ]);
    const ray = headExitRayCells({ x: 10, y: 5 }, 'right', 24, 28);
    assert.ok(ray.some((c) => c.x === 11 && c.y === 5));
    assert.deepEqual(headExitRayBlockers(arrows[0], arrows, 24, 28), ['b']);
    assert.equal(escapeAnalysis(arrows[0], arrows, 24, 28).ok, false);
  });

  it('slides a fixed-length window along an extended folded track', () => {
    const points = [
      { x: 0, y: 0 },
      { x: 0, y: 3 },
      { x: 4, y: 3 },
    ];
    const body = polylineLength(points);
    const track = extendPolyline(points, 'right', 10);
    const rest = polylineWindow(track, 0, body);
    assert.equal(rest.length, 3);
    assert.deepEqual(rest[0], { x: 0, y: 0 });
    assert.deepEqual(rest[2], { x: 4, y: 3 });

    const unfolded = polylineWindow(track, 3, 3 + body);
    assert.equal(unfolded.length, 2);
    assert.equal(Math.abs(polylineLength(unfolded) - body) < 1e-9, true);
    assert.equal(unfolded[0].y, 3);
    assert.ok(unfolded[1].x > 4);
  });

  it('extends escape distance for longer snake shapes', () => {
    const snake = [
      { x: 2, y: 5 },
      { x: 2, y: 8 },
      { x: 6, y: 8 },
    ];
    const short = escapeAnimationDistance(
      [
        { x: 2, y: 8 },
        { x: 4, y: 8 },
      ],
      4,
      'right',
      10,
      24,
      30,
      2
    );
    const bent = escapeAnimationDistance(snake, 4, 'right', 10, 24, 30, 2);
    assert.ok(bent.totalGridSteps > short.totalGridSteps);
    assert.ok(bent.durationMs >= short.durationMs);
  });
});
