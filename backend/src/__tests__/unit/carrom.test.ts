import { Carrom } from '../../games/carrom';
import { simulateShot } from '../../games/carrom/physics';
import { createOpeningPieces } from '../../games/carrom/layout';
import { resolveAfterShot } from '../../games/carrom/rules';
import type { CarromBoardState, CarromPiece, CarromPieceKind } from '../../games/carrom/types';
import { registerBuiltInGames } from '../../games/core/register-games';
import { gameRegistry } from '../../games/core/registry';

describe('Carrom', () => {
  beforeAll(() => {
    registerBuiltInGames();
  });

  it('registers an authoritative match engine', () => {
    expect(gameRegistry.has('carrom')).toBe(true);
    const engine = gameRegistry.createEngine('carrom', ['p1', 'p2']);
    expect(engine).not.toBeNull();
    expect(engine?.getCurrentPlayer()).toBe('p1');
  });

  it('opens with 19 coins plus a striker', () => {
    const engine = new Carrom(['white-player', 'black-player']);
    const board = engine.getGameState().board as CarromBoardState;
    expect(board.pieces).toHaveLength(20);
    expect(board.pieces.filter((piece) => piece.kind === 'white' && !piece.pocketed)).toHaveLength(9);
    expect(board.pieces.filter((piece) => piece.kind === 'black' && !piece.pocketed)).toHaveLength(9);
    expect(board.pieces.some((piece) => piece.kind === 'queen')).toBe(true);
    expect(board.pointsToWin).toBe(5);
  });

  it('rejects shots that are not the current player', () => {
    const engine = new Carrom(['p1', 'p2']);
    expect(
      engine.makeMove('p2', {
        action: 'shoot',
        shotId: 's1',
        strikerX: 500,
        strikerY: 882,
        angle: -Math.PI / 2,
        power: 0.5,
      })
    ).toBe(false);
  });

  it('accepts a valid break and advances or keeps the turn', () => {
    const engine = new Carrom(['p1', 'p2']);
    const accepted = engine.makeMove('p1', {
      action: 'shoot',
      shotId: 'break-1',
      strikerX: 500,
      strikerY: 882,
      angle: -Math.PI / 2,
      power: 0.72,
    });
    expect(accepted).toBe(true);
    const state = engine.getGameState();
    const board = state.board as CarromBoardState;
    expect(board.lastShot?.shotId).toBe('break-1');
    expect(board.phase === 'aiming' || board.phase === 'board-complete' || board.phase === 'match-complete').toBe(true);
    expect(state.moveHistory).toHaveLength(1);
  });

  it('simulates collisions without sending per-frame snapshots', () => {
    const pieces = createOpeningPieces();
    const result = simulateShot(pieces, {
      shotId: 'phys',
      strikerX: 500,
      strikerY: 882,
      angle: -Math.PI / 2,
      power: 0.8,
    });
    expect(result.durationMs).toBeGreaterThan(0);
    expect(result.events.some((event) => event.type === 'rest')).toBe(true);
    expect(result.pieces).toHaveLength(pieces.length);
  });

  it('prevents a duplicate-looking second shot while resolving via turn checks', () => {
    const engine = new Carrom(['p1', 'p2']);
    engine.makeMove('p1', {
      action: 'shoot',
      shotId: 'a',
      strikerX: 500,
      strikerY: 882,
      angle: -1.4,
      power: 0.4,
    });
    const turn = engine.getCurrentPlayer();
    const rejected = engine.makeMove(turn === 'p1' ? 'p2' : 'p1', {
      action: 'shoot',
      shotId: 'b',
      strikerX: 500,
      strikerY: 118,
      angle: 1.4,
      power: 0.4,
    });
    expect(rejected).toBe(false);
  });

  it('returns the turn after both players miss', () => {
    const engine = new Carrom(['p1', 'p2']);
    const miss = (player: string, shotId: string, y: number, angle: number) =>
      engine.makeMove(player, {
        action: 'shoot',
        shotId,
        strikerX: 200,
        strikerY: y,
        angle,
        power: 0.18,
      });

    expect(miss('p1', 'break-miss', 882, 0)).toBe(true);
    expect(engine.getCurrentPlayer()).toBe('p2');
    expect(miss('p2', 'reply-miss', 118, Math.PI)).toBe(true);
    expect(engine.getCurrentPlayer()).toBe('p1');
    const board = engine.getGameState().board as CarromBoardState;
    const striker = board.pieces.find((piece) => piece.kind === 'striker');
    expect(striker?.y).toBeGreaterThan(800);
    expect(board.phase).toBe('aiming');
  });
});

describe('Carrom queen cover', () => {
  const coin = (
    id: string,
    kind: CarromPieceKind,
    pocketed = false,
    x = 200,
    y = 200
  ): CarromPiece => ({ id, kind, x, y, vx: 0, vy: 0, pocketed });

  const makeBoard = (
    pieces: CarromPiece[],
    overrides: Partial<CarromBoardState> = {}
  ): CarromBoardState => ({
    pieces,
    scores: { p1: 0, p2: 0 },
    pocketedCounts: { white: 0, black: 0, queen: false },
    colors: { p1: 'white', p2: 'black' },
    queenStatus: 'on-board',
    queenPendingFor: null,
    queenCoveredBy: null,
    phase: 'aiming',
    pointsToWin: 25,
    foul: null,
    foulMessage: null,
    lastShot: null,
    boardNumber: 1,
    statusMessage: '',
    ...overrides,
  });

  const endgame = (queenPocketed = false): CarromPiece[] => [
    coin('queen', 'queen', queenPocketed, 800, 800),
    coin('w1', 'white', false, 220, 220),
    coin('b1', 'black', false, 780, 220),
    coin('striker', 'striker', false, 500, 882),
  ];

  const play = (
    state: CarromBoardState,
    pockets: Array<{ id: string; kind: CarromPieceKind }>,
    playerId = 'p1'
  ) => {
    const pocketedIds = pockets.map((pocket) => pocket.id);
    const pieces = state.pieces.map((piece) =>
      pocketedIds.includes(piece.id) ? { ...piece, pocketed: true, vx: 0, vy: 0 } : { ...piece }
    );
    return resolveAfterShot(state, playerId, {
      pieces,
      events: [
        ...pockets.map((pocket, index) => ({
          t: index + 1,
          type: 'pocket' as const,
          pieceId: pocket.id,
          kind: pocket.kind,
        })),
        { t: pockets.length + 1, type: 'rest' as const },
      ],
      durationMs: 40,
      pocketedIds,
      input: { shotId: 'cover', strikerX: 500, strikerY: 882, angle: -1.2, power: 0.5 },
    });
  };

  const queenOf = (pieces: CarromPiece[]) => pieces.find((piece) => piece.kind === 'queen');

  it('returns the queen when it is pocketed and no legal cover follows', () => {
    const first = play(makeBoard(endgame()), [{ id: 'queen', kind: 'queen' }]);
    expect(first.board.queenStatus).toBe('pending-cover');
    expect(first.board.queenPendingFor).toBe('p1');
    expect(first.board.queenCoveredBy).toBeNull();
    expect(first.result.foulMessage).toBeNull();
    expect(first.result.turnKept).toBe(true);
    expect(first.result.boardWonBy).toBeNull();
    expect(queenOf(first.board.pieces)?.pocketed).toBe(true);

    const missed = play(first.board, []);
    expect(missed.board.queenStatus).toBe('on-board');
    expect(missed.board.queenPendingFor).toBeNull();
    expect(missed.board.queenCoveredBy).toBeNull();
    expect(missed.result.foulMessage).toBe('Queen not covered');
    expect(missed.board.statusMessage).toBe('Queen not covered');
    expect(missed.result.turnKept).toBe(false);
    expect(missed.result.boardWonBy).toBeNull();
    expect(missed.board.scores.p1).toBe(0);
    expect(queenOf(missed.board.pieces)?.pocketed).toBe(false);
  });

  it('covers the queen when the shooter pockets their own coin on the follow-up shot', () => {
    const pending = play(makeBoard(endgame()), [{ id: 'queen', kind: 'queen' }]);
    const covered = play(pending.board, [{ id: 'w1', kind: 'white' }]);
    expect(covered.board.queenStatus).toBe('covered');
    expect(covered.board.queenCoveredBy).toBe('p1');
    expect(covered.board.queenPendingFor).toBeNull();
    expect(covered.result.foulMessage).toBeNull();
    expect(covered.result.boardWonBy).toBe('p1');
    expect(covered.board.scores.p1).toBe(4);
    expect(queenOf(covered.board.pieces)?.pocketed).toBe(true);
    expect(covered.board.pieces.find((piece) => piece.id === 'w1')?.pocketed).toBe(true);
  });

  it('covers the queen when the cover coin is pocketed after the queen in the same shot', () => {
    const resolved = play(makeBoard(endgame()), [
      { id: 'queen', kind: 'queen' },
      { id: 'w1', kind: 'white' },
    ]);
    expect(resolved.board.queenStatus).toBe('covered');
    expect(resolved.board.queenCoveredBy).toBe('p1');
    expect(resolved.result.foulMessage).toBeNull();
    expect(resolved.result.boardWonBy).toBe('p1');
    expect(resolved.board.statusMessage).toBe('Board complete');
    expect(resolved.board.scores.p1).toBe(4);
  });

  it('does not treat a coin pocketed before the queen as a cover', () => {
    const resolved = play(makeBoard(endgame()), [
      { id: 'w1', kind: 'white' },
      { id: 'queen', kind: 'queen' },
    ]);
    expect(resolved.board.queenStatus).toBe('on-board');
    expect(resolved.board.queenCoveredBy).toBeNull();
    expect(resolved.result.boardWonBy).toBeNull();
    expect(resolved.board.scores.p1).toBe(0);
    expect(resolved.result.foul).toBe('last-coin-before-queen');
    expect(resolved.result.foulMessage).toBe('Foul — cover the queen first');
    expect(resolved.board.statusMessage).toBe('Foul — cover the queen first');
    expect(queenOf(resolved.board.pieces)?.pocketed).toBe(false);
    expect(resolved.board.pieces.find((piece) => piece.id === 'w1')?.pocketed).toBe(false);
  });

  it('does not show a queen-cover error when the queen is already covered and the last white is pocketed', () => {
    const resolved = play(
      makeBoard(endgame(true), {
        queenStatus: 'covered',
        queenCoveredBy: 'p1',
        pocketedCounts: { white: 0, black: 0, queen: true },
      }),
      [{ id: 'w1', kind: 'white' }]
    );
    expect(resolved.result.foulMessage).toBeNull();
    expect(resolved.board.queenStatus).toBe('covered');
    expect(resolved.board.queenCoveredBy).toBe('p1');
    expect(queenOf(resolved.board.pieces)?.pocketed).toBe(true);
    expect(resolved.result.boardWonBy).toBe('p1');
    expect(resolved.board.scores.p1).toBe(4);
    expect(resolved.board.statusMessage).toBe('Board complete');
  });

  it('keeps the queen pending when it is pocketed with the last white still on the board', () => {
    const pocketedQueen = play(makeBoard(endgame()), [{ id: 'queen', kind: 'queen' }]);
    expect(pocketedQueen.result.foulMessage).toBeNull();
    expect(pocketedQueen.board.statusMessage).toBe('Continue your turn');
    expect(pocketedQueen.board.queenStatus).toBe('pending-cover');
    expect(pocketedQueen.result.boardWonBy).toBeNull();
    expect(pocketedQueen.board.scores.p1).toBe(0);
    expect(queenOf(pocketedQueen.board.pieces)?.pocketed).toBe(true);
    expect(pocketedQueen.board.pieces.find((piece) => piece.id === 'w1')?.pocketed).toBe(false);

    const covered = play(pocketedQueen.board, [{ id: 'w1', kind: 'white' }]);
    expect(covered.result.foulMessage).toBeNull();
    expect(covered.board.statusMessage).not.toBe('Queen not covered');
    expect(covered.board.queenStatus).toBe('covered');
    expect(covered.result.boardWonBy).toBe('p1');
    expect(queenOf(covered.board.pieces)?.pocketed).toBe(true);
  });

  it('fouls the last white without a queen-cover error while the queen is still on the board', () => {
    const resolved = play(makeBoard(endgame()), [{ id: 'w1', kind: 'white' }]);
    expect(resolved.result.foulMessage).toBe('Foul — cover the queen first');
    expect(resolved.board.statusMessage).toBe('Foul — cover the queen first');
    expect(resolved.board.queenStatus).toBe('on-board');
    expect(resolved.result.boardWonBy).toBeNull();
    expect(resolved.board.scores.p1).toBe(0);
    expect(queenOf(resolved.board.pieces)?.pocketed).toBe(false);
    expect(resolved.board.pieces.find((piece) => piece.id === 'w1')?.pocketed).toBe(false);
  });

  it('does not let a striker foul cover the queen', () => {
    const pending = play(makeBoard(endgame()), [{ id: 'queen', kind: 'queen' }]);
    const fouled = play(pending.board, [
      { id: 'w1', kind: 'white' },
      { id: 'striker', kind: 'striker' },
    ]);
    expect(fouled.result.foul).toBe('striker-pocketed');
    expect(fouled.result.foulMessage).toBe('Foul — striker pocketed');
    expect(fouled.board.statusMessage).toBe('Foul — striker pocketed');
    expect(fouled.board.queenStatus).toBe('on-board');
    expect(fouled.board.queenCoveredBy).toBeNull();
    expect(fouled.board.queenPendingFor).toBeNull();
    expect(fouled.result.boardWonBy).toBeNull();
    expect(fouled.board.scores.p1).toBe(0);
    expect(queenOf(fouled.board.pieces)?.pocketed).toBe(false);
    expect(fouled.board.pieces.find((piece) => piece.id === 'w1')?.pocketed).toBe(false);
  });

  it('returns the queen when the only pocket is the queen or another invalid cover', () => {
    const queenOnly = play(
      makeBoard([
        coin('queen', 'queen', false, 800, 800),
        coin('b1', 'black', false, 220, 220),
        coin('striker', 'striker', false, 500, 882),
      ]),
      [{ id: 'queen', kind: 'queen' }]
    );
    expect(queenOnly.result.foulMessage).toBe('Queen not covered');
    expect(queenOnly.board.queenStatus).toBe('on-board');
    expect(queenOnly.board.queenCoveredBy).toBeNull();
    expect(queenOnly.result.boardWonBy).toBeNull();
    expect(queenOnly.board.scores.p1).toBe(0);
    expect(queenOf(queenOnly.board.pieces)?.pocketed).toBe(false);

    const opponentCoin = play(
      makeBoard([
        coin('queen', 'queen', false, 800, 800),
        coin('w1', 'white', false, 220, 220),
        coin('b1', 'black', false, 780, 220),
        coin('striker', 'striker', false, 500, 882),
      ]),
      [
        { id: 'queen', kind: 'queen' },
        { id: 'b1', kind: 'black' },
      ]
    );
    expect(opponentCoin.board.queenStatus).toBe('pending-cover');
    expect(opponentCoin.board.queenCoveredBy).toBeNull();
    expect(opponentCoin.result.foulMessage).toBeNull();
    expect(opponentCoin.result.boardWonBy).toBeNull();
    expect(queenOf(opponentCoin.board.pieces)?.pocketed).toBe(true);
    expect(opponentCoin.board.pieces.find((piece) => piece.id === 'b1')?.pocketed).toBe(true);

    const sameShotFoul = play(
      makeBoard([
        coin('queen', 'queen', false, 800, 800),
        coin('w1', 'white', false, 220, 220),
        coin('due', 'white', true, 10, 10),
        coin('striker', 'striker', false, 500, 882),
      ]),
      [
        { id: 'queen', kind: 'queen' },
        { id: 'w1', kind: 'white' },
        { id: 'striker', kind: 'striker' },
      ]
    );
    expect(sameShotFoul.result.foulMessage).toBe('Foul — striker pocketed');
    expect(sameShotFoul.board.statusMessage).toBe('Foul — striker pocketed');
    expect(sameShotFoul.board.queenStatus).toBe('on-board');
    expect(sameShotFoul.board.queenCoveredBy).toBeNull();
    expect(sameShotFoul.result.boardWonBy).toBeNull();
    expect(queenOf(sameShotFoul.board.pieces)?.pocketed).toBe(false);
    expect(sameShotFoul.board.pieces.find((piece) => piece.id === 'w1')?.pocketed).toBe(false);
    expect(sameShotFoul.board.pieces.find((piece) => piece.id === 'due')?.pocketed).toBe(false);
  });
});
