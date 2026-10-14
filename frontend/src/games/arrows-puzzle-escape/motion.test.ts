import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { escapeAnimationDistance } from './geometry';
import {
  ARROW_MOTION,
  exitOpacity,
  frameDelta,
  glideProgress,
  nudgeWave,
  sampleEscape,
  sampleNudge,
  travelDurationMs,
} from './motion';

describe('Arrow motion', () => {
  it('glides from rest to the destination with a soft start', () => {
    assert.equal(glideProgress(0), 0);
    assert.equal(glideProgress(1), 1);
    assert.ok(glideProgress(0.06) < 0.06);
    assert.ok(glideProgress(0.94) > 0.94);
    let prev = 0;
    for (let i = 1; i <= 40; i += 1) {
      const next = glideProgress(i / 40);
      assert.ok(next >= prev);
      prev = next;
    }
    assert.ok(Math.abs(glideProgress(0.5) - 0.5) < 0.02);
  });

  it('returns a blocked nudge to the origin', () => {
    assert.equal(nudgeWave(0), 0);
    assert.equal(nudgeWave(1), 0);
    assert.ok(Math.abs(nudgeWave(0.5) - 1) < 1e-9);
    const start = sampleNudge(0, 170, 4, 0);
    const mid = sampleNudge(85, 170, 4, 0);
    const end = sampleNudge(170, 170, 0, -6);
    assert.equal(start.x, 0);
    assert.equal(start.y, 0);
    assert.ok(mid.x > 3);
    assert.equal(mid.y, 0);
    assert.equal(end.done, true);
    assert.equal(end.x, 0);
    assert.equal(end.y, 0);
  });

  it('keeps exit speed consistent and axis-aligned', () => {
    const short = travelDurationMs(8);
    const longer = travelDurationMs(16);
    assert.ok(longer > short);
    assert.ok(Math.abs(longer / short - 2) < 0.05);

    const line = [
      { x: 5, y: 10 },
      { x: 8, y: 10 },
    ];
    const right = escapeAnimationDistance(line, 6, 'right', 10, 24, 30);
    const up = escapeAnimationDistance(line, 6, 'up', 10, 24, 30);
    const left = escapeAnimationDistance(line, 6, 'left', 10, 24, 30);
    const down = escapeAnimationDistance(line, 6, 'down', 10, 24, 30);
    assert.ok(right.x > 0 && right.y === 0);
    assert.ok(up.y < 0 && up.x === 0);
    assert.ok(left.x < 0 && left.y === 0);
    assert.ok(down.y > 0 && down.x === 0);
    assert.ok(escapeAnimationDistance(line, 14, 'right', 10, 24, 30).durationMs > right.durationMs);

    const early = sampleEscape(40, right.durationMs, right.x, right.y);
    const done = sampleEscape(right.durationMs, right.durationMs, right.x, right.y);
    assert.equal(early.y, 0);
    assert.ok(early.x > 0 && early.x < right.x);
    assert.equal(early.opacity, 1);
    assert.equal(done.done, true);
    assert.equal(done.x, right.x);
    assert.equal(done.opacity, 0);
    assert.equal(exitOpacity(0.5), 1);
  });

  it('drops paused frames and caps a stalled frame', () => {
    assert.equal(frameDelta(100, 80, true), 0);
    assert.equal(frameDelta(100, 84, false), 16);
    assert.equal(frameDelta(500, 0, false), ARROW_MOTION.maxFrameMs);
    assert.equal(frameDelta(10, 10, false), 0);
  });
});