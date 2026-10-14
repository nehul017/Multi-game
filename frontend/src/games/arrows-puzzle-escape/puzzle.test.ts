import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { escapeAnalysis, polylineCells } from './geometry';
import { ArrowsEngine } from './engine';
import { getLevel, MAX_PREDEFINED } from './levels';
import {
  arrowsFromDefs,
  canEscape,
  cloneArrows,
  isLevelComplete,
  levelScore,
  optimalMoveCount,
  pathsIntersect,
  solveRemovalOrder,
} from './puzzle';

describe('Arrows path puzzle', () => {
  it('allows escape when slide path is clear', () => {
    const arrows = arrowsFromDefs([{ id: 'a', points: [{ x: 5, y: 10 }, { x: 5, y: 6 }] }]);
    assert.equal(canEscape(arrows[0], arrows, 20, 24).ok, true);
  });

  it('blocks escape when another path occupies the head exit lane', () => {
    const arrows = arrowsFromDefs([
      { id: 'a', points: [{ x: 4, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 6 }] },
      { id: 'b', points: [{ x: 8, y: 4 }, { x: 8, y: 2 }] },
    ]);
    const blocked = canEscape(arrows[0], arrows, 24, 28);
    assert.equal(blocked.ok, false);
  });

  it('allows a folded arrow to escape when only its body is beside another path', () => {
    const arrows = arrowsFromDefs([
      { id: 'a', points: [{ x: 4, y: 8 }, { x: 8, y: 8 }, { x: 8, y: 6 }] },
      { id: 'b', points: [{ x: 8, y: 10 }, { x: 8, y: 9 }] },
    ]);
    assert.equal(canEscape(arrows[0], arrows, 24, 28).ok, true);
  });

  it('detects segment cell overlap between paths', () => {
    const a = [
      { x: 1, y: 2 },
      { x: 4, y: 2 },
    ];
    const b = [
      { x: 3, y: 2 },
      { x: 3, y: 5 },
    ];
    assert.equal(pathsIntersect(a, b), true);
  });

  it('does not block on its own geometry while sliding', () => {
    const def = { id: 'long', points: [{ x: 2, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 3 }] };
    const arrows = arrowsFromDefs([def]);
    assert.equal(escapeAnalysis(arrows[0], arrows, 20, 20).ok, true);
  });

  it('deducts a heart on blocked tap and ignores duplicate taps while locked', () => {
    const engine = new ArrowsEngine();
    engine.startLevel(4);
    const snap = engine.getSnapshot();
    const blocked = snap.arrows.find((a) => !canEscape(a, snap.arrows, snap.width, snap.height).ok);
    assert.ok(blocked);
    engine.tapArrow(blocked!.id);
    assert.equal(engine.getSnapshot().hearts, 2);
    assert.equal(engine.tapArrow(blocked!.id), 'ignored');
  });

  it('game over after three blocked attempts', () => {
    const engine = new ArrowsEngine();
    engine.startLevel(4);
    const snap = engine.getSnapshot();
    const blocked = snap.arrows.find((a) => !canEscape(a, snap.arrows, snap.width, snap.height).ok);
    assert.ok(blocked);
    type EngineInternals = { state: { inputLocked: boolean; status: string } };
    const internal = engine as unknown as EngineInternals;
    for (let i = 0; i < 3; i += 1) {
      engine.tapArrow(blocked!.id);
      if (engine.getSnapshot().status === 'gameover') break;
      internal.state.inputLocked = false;
      internal.state.status = 'playing';
    }
    assert.equal(engine.getSnapshot().status, 'gameover');
    assert.equal(engine.getSnapshot().hearts, 0);
  });

  it('restart restores hearts and layout', () => {
    const engine = new ArrowsEngine();
    engine.startLevel(3);
    engine.tapArrow(engine.getSnapshot().arrows[0].id);
    engine.restartLevel();
    const again = engine.getSnapshot();
    assert.equal(again.hearts, 3);
    assert.equal(again.moves, 0);
    assert.deepEqual(
      again.arrows.map((a) => a.points),
      again.initialArrows.map((a) => a.points)
    );
  });

  it('completes level when all paths escape', () => {
    const engine = new ArrowsEngine();
    engine.startLevel(1);
    const id = engine.getSnapshot().arrows[0].id;
    engine.tapArrow(id);
    const feedback = engine.getSnapshot().feedback;
    assert.equal(feedback?.kind, 'escape');
    if (feedback?.kind !== 'escape') return;
    engine.completeEscape(id, feedback.serial);
    assert.equal(engine.getSnapshot().status, 'completed');
    assert.equal(isLevelComplete(engine.getSnapshot().arrows), true);
    engine.completeEscape(id, feedback.serial);
    assert.equal(engine.getSnapshot().moves, 1);
  });

  it('ignores a stale escape completion after restart', () => {
    const engine = new ArrowsEngine();
    engine.startLevel(1);
    const id = engine.getSnapshot().arrows[0].id;
    const epoch = engine.getSnapshot().layoutEpoch;
    engine.tapArrow(id);
    const first = engine.getSnapshot().feedback;
    assert.equal(first?.kind, 'escape');
    if (first?.kind !== 'escape') return;
    engine.restartLevel();
    assert.notEqual(engine.getSnapshot().layoutEpoch, epoch);
    assert.equal(engine.getSnapshot().arrows[0].status, 'active');
    engine.completeEscape(id, first.serial);
    assert.equal(engine.getSnapshot().status, 'playing');
    engine.tapArrow(id);
    engine.completeEscape(id, first.serial);
    const mid = engine.getSnapshot();
    assert.equal(mid.status, 'playing');
    assert.equal(mid.arrows[0].status, 'escaping');
    const second = mid.feedback;
    assert.equal(second?.kind, 'escape');
    if (second?.kind !== 'escape') return;
    assert.notEqual(second.serial, first.serial);
    engine.completeEscape(id, second.serial);
    assert.equal(engine.getSnapshot().status, 'completed');
  });

  it('does not resolve an escape while paused', () => {
    const engine = new ArrowsEngine();
    engine.startLevel(1);
    const id = engine.getSnapshot().arrows[0].id;
    engine.tapArrow(id);
    const feedback = engine.getSnapshot().feedback;
    assert.equal(feedback?.kind, 'escape');
    if (feedback?.kind !== 'escape') return;
    engine.pause();
    engine.completeEscape(id, feedback.serial);
    assert.equal(engine.getSnapshot().status, 'paused');
    assert.equal(engine.getSnapshot().arrows[0].status, 'escaping');
    engine.resume();
    engine.completeEscape(id, feedback.serial);
    assert.equal(engine.getSnapshot().status, 'completed');
  });

  it('validates all handcrafted levels', () => {
    for (let i = 1; i <= MAX_PREDEFINED; i += 1) {
      const level = getLevel(i);
      assert.ok(solveRemovalOrder(level), `level ${i} solvable`);
      const optimal = optimalMoveCount(level);
      assert.ok(optimal != null && optimal > 0);
      for (const arrow of level.arrows) {
        assert.ok(polylineCells(arrow.points).size >= 1);
      }
    }
  });

  it('unblocks after blocker removed', () => {
    const arrows = cloneArrows(
      arrowsFromDefs([
        { id: 'a', points: [{ x: 2, y: 5 }, { x: 6, y: 5 }] },
        { id: 'b', points: [{ x: 8, y: 5 }, { x: 8, y: 8 }] },
      ])
    );
    assert.equal(canEscape(arrows[0], arrows, 16, 16).ok, false);
    arrows[1].status = 'removed';
    assert.equal(canEscape(arrows[0], arrows, 16, 16).ok, true);
  });

  it('scores a perfect level-1 clear at 972', () => {
    assert.equal(levelScore(1, 1, 3, 3), 972);
    assert.ok(levelScore(5, 4, 3, 3) > levelScore(1, 1, 3, 3));
  });
});
