import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { detectEmptySpaces, GRAVITY_ANIM_MS } from './gravity';
import { BlockMasterEngine, CLEAR_ANIM_MS, COLS, createBoard } from './logic';
import type { ActivePiece, BlockMasterSnapshot, PieceType } from './types';

type EngineInternals = {
  status: 'ready' | 'playing' | 'paused' | 'over';
  board: (PieceType | null)[][];
  active: ActivePiece | null;
  beginResolution: () => void;
};

function asInternals(engine: BlockMasterEngine): EngineInternals {
  return engine as unknown as EngineInternals;
}

function fillRow(board: (PieceType | null)[][], y: number, type: PieceType) {
  for (let x = 0; x < COLS; x += 1) board[y][x] = type;
}

function prepare(board: (PieceType | null)[][]): BlockMasterEngine {
  const engine = new BlockMasterEngine();
  const internal = asInternals(engine);
  internal.status = 'playing';
  internal.board = board;
  internal.active = null;
  return engine;
}

function finishResolution(engine: BlockMasterEngine): BlockMasterSnapshot {
  for (let step = 0; step < 40; step += 1) {
    const snap = engine.getSnapshot();
    if (snap.clearingRows.length === 0 && snap.falling.length === 0) return snap;
    engine.advance(snap.clearingRows.length > 0 ? CLEAR_ANIM_MS : GRAVITY_ANIM_MS);
  }
  throw new Error('gravity resolution did not finish');
}

describe('BlockMasterEngine empty-space gravity', () => {
  it('does not drop blocks when a lock clears nothing', () => {
    const board = createBoard();
    board[18][0] = 'Z';
    board[19][1] = 'J';
    const engine = prepare(board);
    asInternals(engine).beginResolution();

    const snap = engine.getSnapshot();
    assert.equal(snap.board[18][0], 'Z');
    assert.equal(snap.board[19][0], null);
    assert.equal(snap.board[19][1], 'J');
    assert.deepEqual(snap.clearingRows, []);
    assert.deepEqual(snap.falling, []);
    assert.equal(snap.lines, 0);
    assert.equal(snap.score, 0);
  });

  it('drops blocks through every gap after a clear and ignores input while they fall', () => {
    const board = createBoard();
    board[16][0] = 'J';
    board[16][3] = 'L';
    board[17][0] = null;
    board[18][0] = 'Z';
    fillRow(board, 19, 'I');
    const engine = prepare(board);
    asInternals(engine).beginResolution();

    assert.deepEqual(engine.getSnapshot().clearingRows, [19]);
    engine.move(1);
    engine.rotate(1);
    engine.softDrop();
    engine.hardDrop();
    engine.holdPiece();
    assert.equal(engine.getSnapshot().board[18][0], 'Z');
    assert.equal(engine.getSnapshot().board[16][0], 'J');

    engine.advance(CLEAR_ANIM_MS);
    const falling = engine.getSnapshot();
    assert.deepEqual(falling.clearingRows, []);
    assert.equal(falling.board[19][0], null);
    assert.equal(falling.board[18][0], 'Z');
    assert.equal(falling.board[16][0], 'J');
    assert.deepEqual(
      falling.falling.filter((move) => move.x === 0 || move.x === 3),
      [
        { x: 0, fromY: 16, toY: 18, type: 'J' },
        { x: 0, fromY: 18, toY: 19, type: 'Z' },
        { x: 3, fromY: 16, toY: 19, type: 'L' },
      ]
    );

    engine.move(-1);
    engine.hardDrop();
    assert.equal(engine.getSnapshot().board[18][0], 'Z');
    assert.equal(engine.getSnapshot().falling.length, 3);

    engine.advance(GRAVITY_ANIM_MS);
    const settled = engine.getSnapshot();
    assert.deepEqual(settled.clearingRows, []);
    assert.deepEqual(settled.falling, []);
    assert.equal(settled.board[18][0], 'J');
    assert.equal(settled.board[19][0], 'Z');
    assert.equal(settled.board[19][3], 'L');
    assert.equal(settled.board[16][0], null);
    assert.equal(settled.board[16][3], null);
    assert.equal(settled.board[17][0], null);
    assert.deepEqual(detectEmptySpaces(settled.board), []);
    assert.equal(settled.lines, 1);
    assert.equal(settled.score, 100);
    assert.equal(settled.status, 'playing');
    assert.ok(settled.active);
    const x = settled.active.x;
    engine.move(1);
    assert.equal(engine.getSnapshot().active?.x, x + 1);
  });

  it('clears the new line formed when staggered blocks fall into a gap', () => {
    const board = createBoard();
    board[17][0] = 'Z';
    for (let x = 1; x < COLS; x += 1) board[18][x] = 'O';
    fillRow(board, 19, 'I');
    const engine = prepare(board);

    asInternals(engine).beginResolution();
    const settled = finishResolution(engine);

    assert.equal(settled.lines, 2);
    assert.equal(settled.score, 200);
    assert.ok(settled.board.every((row) => row.every((cell) => cell === null)));
    assert.deepEqual(detectEmptySpaces(settled.board), []);
    assert.deepEqual(settled.clearingRows, []);
    assert.deepEqual(settled.falling, []);
    assert.ok(settled.active);
  });

  it('compacts each column once when several rows clear together', () => {
    const board = createBoard();
    board[16][2] = 'T';
    fillRow(board, 18, 'S');
    fillRow(board, 19, 'Z');
    const engine = prepare(board);

    asInternals(engine).beginResolution();
    engine.advance(CLEAR_ANIM_MS);
    const falling = engine.getSnapshot();
    assert.deepEqual(falling.clearingRows, []);
    assert.deepEqual(falling.falling, [{ x: 2, fromY: 16, toY: 19, type: 'T' }]);
    assert.equal(falling.score, 300);
    assert.equal(falling.lines, 2);

    const settled = finishResolution(engine);
    assert.equal(settled.board[19][2], 'T');
    assert.equal(settled.board[16][2], null);
    assert.equal(settled.lines, 2);
    assert.deepEqual(detectEmptySpaces(settled.board), []);
    assert.ok(settled.board[19].filter((cell) => cell !== null).length === 1);
  });
});
