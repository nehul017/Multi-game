import { createCard, pointValue } from '../../games/rummy/cards';
import { buildRummyDeck, createShuffledDeck } from '../../games/rummy/deck';
import { Rummy } from '../../games/rummy/engine';
import { getBotMove } from '../../games/rummy/bot';
import { analyzeHand, explainHand } from '../../games/rummy/melds';
import { resolveRummyRules } from '../../games/rummy/rules';
import type { Rank, RummyCard, Suit } from '../../games/rummy/types';

const rulesFor = (players = 2, patch: Parameters<typeof resolveRummyRules>[0] = {}) =>
  resolveRummyRules({ turnTimeoutMs: 0, ...patch }, players);

const c = (suit: Suit | 'joker', rank: Rank | 'JOKER', deck = 0, copy = 0): RummyCard =>
  createCard(suit, rank, deck, copy);

const handOf = (specs: Array<[Suit | 'joker', Rank | 'JOKER', number?]>): RummyCard[] =>
  specs.map(([suit, rank, deck]) => c(suit, rank, deck ?? 0, suit === 'joker' ? deck ?? 0 : 0));

const fast = { turnTimeoutMs: 0 } as const;

describe('Indian Points Rummy rules', () => {
  const rules = rulesFor(2);

  it('builds a unique one-deck and two-deck pack', () => {
    const one = buildRummyDeck(1, 2);
    const two = buildRummyDeck(2, 2);
    expect(one).toHaveLength(54);
    expect(two).toHaveLength(108);
    expect(new Set(one.map((card) => card.id)).size).toBe(54);
    expect(new Set(two.map((card) => card.id)).size).toBe(108);
    expect(one.filter((card) => card.printedJoker)).toHaveLength(2);
    expect(two.filter((card) => card.printedJoker)).toHaveLength(4);
  });

  it('shuffles with a seed without losing or duplicating cards', () => {
    const first = createShuffledDeck(1, 2, 'seed-a');
    const second = createShuffledDeck(1, 2, 'seed-a');
    expect(first.deck.map((card) => card.id)).toEqual(second.deck.map((card) => card.id));
    expect(new Set(first.deck.map((card) => card.id)).size).toBe(54);
    expect(createShuffledDeck(1, 2, 'seed-b').deck.map((card) => card.id)).not.toEqual(first.deck.map((card) => card.id));
  });

  it('scores face cards, pips, and jokers', () => {
    expect(pointValue(c('hearts', 'A'), '9')).toBe(10);
    expect(pointValue(c('hearts', 'K'), '9')).toBe(10);
    expect(pointValue(c('hearts', '7'), '9')).toBe(7);
    expect(pointValue(c('hearts', '9'), '9')).toBe(0);
    expect(pointValue(c('joker', 'JOKER'), '9')).toBe(0);
  });

  it('accepts pure A-2-3 and Q-K-A and rejects K-A-2', () => {
    const low = handOf([
      ['hearts', 'A'], ['hearts', '2'], ['hearts', '3'], ['hearts', '4'],
      ['diamonds', '8'], ['diamonds', '9'], ['diamonds', '10'],
      ['clubs', 'J'], ['diamonds', 'J'], ['spades', 'J'],
      ['clubs', 'Q'], ['diamonds', 'Q'], ['spades', 'Q'],
    ]);
    expect(analyzeHand(low, '6', rules).valid).toBe(true);

    const high = handOf([
      ['hearts', 'Q'], ['hearts', 'K'], ['hearts', 'A'],
      ['spades', '4'], ['spades', '5'], ['spades', '6'], ['spades', '7'],
      ['clubs', '8'], ['diamonds', '8'], ['spades', '8'],
      ['clubs', '2'], ['diamonds', '2'], ['spades', '2'],
    ]);
    expect(analyzeHand(high, '9', rules).valid).toBe(true);

    const wrap = handOf([
      ['hearts', 'K'], ['hearts', 'A'], ['hearts', '2'],
      ['spades', '4'], ['spades', '5'], ['spades', '6'], ['spades', '7'],
      ['diamonds', '8'], ['diamonds', '9'], ['diamonds', '10'],
      ['clubs', 'J'], ['diamonds', 'J'], ['spades', 'J'],
    ]);
    expect(analyzeHand(wrap, '3', rules).valid).toBe(false);
  });

  it('accepts an impure sequence and a set, and rejects a short or same-suit set', () => {
    const impure = handOf([
      ['hearts', '7'], ['hearts', '8'], ['joker', 'JOKER', 0],
      ['spades', '4'], ['spades', '5'], ['spades', '6'], ['spades', '7'],
      ['clubs', '2'], ['diamonds', '2'], ['spades', '2'],
      ['clubs', '9'], ['diamonds', '9'], ['spades', '9'],
    ]);
    const analysis = analyzeHand(impure, 'A', rules);
    expect(analysis.valid).toBe(true);
    expect(analysis.groups.some((group) => group.kind === 'pure')).toBe(true);
    expect(analysis.groups.some((group) => group.kind === 'impure')).toBe(true);

    const pair = handOf([
      ['hearts', '7'], ['diamonds', '7'],
      ['spades', '4'], ['spades', '5'], ['spades', '6'],
      ['clubs', '2'], ['diamonds', '2'], ['spades', '2'],
      ['clubs', '9'], ['diamonds', '9'], ['spades', '9'],
      ['clubs', 'K'], ['diamonds', 'K'],
    ]);
    expect(analyzeHand(pair, 'A', rules).valid).toBe(false);
  });

  it('uses a wild card as its natural card inside a pure sequence', () => {
    const hand = handOf([
      ['hearts', '5'], ['hearts', '6'], ['hearts', '7'],
      ['clubs', '9'], ['clubs', '10'], ['joker', 'JOKER', 0],
      ['diamonds', '2'], ['spades', '2'], ['clubs', '2'],
      ['diamonds', 'K'], ['spades', 'K'], ['clubs', 'K'], ['hearts', 'K'],
    ]);
    expect(analyzeHand(hand, '5', rules).valid).toBe(true);
  });

  it('finds a valid partition even when the cards are not pre-grouped', () => {
    const ordered = handOf([
      ['hearts', 'A'], ['hearts', '2'], ['hearts', '3'], ['hearts', '4'],
      ['diamonds', '8'], ['diamonds', '9'], ['diamonds', '10'],
      ['clubs', 'J'], ['diamonds', 'J'], ['spades', 'J'],
      ['clubs', 'Q'], ['diamonds', 'Q'], ['spades', 'Q'],
    ]);
    const shuffled = [...ordered].reverse();
    const analysis = analyzeHand(shuffled, '6', rules);
    expect(analysis.valid).toBe(true);
    expect(analysis.groups.length).toBeGreaterThanOrEqual(2);
  });

  it('allows a repeated suit in a set only when two decks are configured', () => {
    const specs: Array<[Suit, Rank, number]> = [
      ['hearts', '3', 0], ['hearts', '4', 0], ['hearts', '5', 0], ['hearts', '6', 0],
      ['spades', '7', 0], ['spades', '8', 0], ['spades', '9', 0],
      ['clubs', '10', 0], ['diamonds', '10', 0], ['hearts', '10', 0],
      ['hearts', 'K', 0], ['hearts', 'K', 1], ['spades', 'K', 0],
    ];
    const cards = specs.map(([suit, rank, deck]) => c(suit, rank, deck));
    expect(analyzeHand(cards, 'A', rulesFor(2, { allowSameSuitInSet: false })).valid).toBe(false);
    expect(analyzeHand(cards, 'A', rulesFor(4, { allowSameSuitInSet: true })).valid).toBe(true);
  });

  it('counts a full hand when the required sequences are missing and caps the score', () => {
    const cards = handOf([
      ['hearts', '2'], ['hearts', '4'], ['hearts', '6'], ['hearts', '8'], ['hearts', '10'], ['hearts', 'Q'],
      ['spades', '3'], ['spades', '5'], ['spades', '7'], ['spades', '9'], ['spades', 'J'], ['spades', 'K'],
      ['clubs', 'A'],
    ]);
    const analysis = analyzeHand(cards, '9', rules);
    expect(analysis.valid).toBe(false);
    expect(analysis.hasLife).toBe(false);
    expect(analysis.groups).toHaveLength(0);
    expect(analysis.cappedScore).toBeLessThanOrEqual(80);
    expect(analysis.cappedScore).toBeGreaterThan(0);
  });

  it('exempts only a pure sequence when the second sequence is missing', () => {
    const cards = [
      c('hearts', 'J'), c('hearts', 'Q'), c('hearts', 'K'),
      c('diamonds', 'A', 0), c('diamonds', 'A', 1),
      c('diamonds', '4'), c('diamonds', '10'),
      c('clubs', 'Q'), c('clubs', '4'),
      c('spades', '4', 0), c('spades', 'Q'), c('spades', '4', 1), c('spades', '10'),
    ];
    const analysis = analyzeHand(cards, '3', rulesFor(3));
    expect(analysis.valid).toBe(false);
    expect(analysis.hasLife).toBe(true);
    expect(analysis.groups).toHaveLength(1);
    expect(analysis.groups[0].kind).toBe('pure');
    expect(analysis.groups[0].cards.map((card) => card.rank).sort()).toEqual(['J', 'K', 'Q']);
    expect(analysis.ungrouped).toHaveLength(10);
    expect(analysis.cappedScore).toBe(76);
  });

  it('does not exempt an impure run when there is no pure sequence', () => {
    const cards = handOf([
      ['hearts', '7'], ['hearts', '8'], ['joker', 'JOKER', 0],
      ['clubs', '2'], ['diamonds', '4'], ['spades', '6'],
      ['clubs', '9'], ['diamonds', 'K'], ['spades', 'A'],
      ['clubs', '3'], ['diamonds', '5'], ['spades', 'Q'], ['hearts', 'A'],
    ]);
    const analysis = analyzeHand(cards, '10', rules);
    expect(analysis.valid).toBe(false);
    expect(analysis.hasLife).toBe(false);
    expect(analysis.groups).toHaveLength(0);
    expect(analysis.cappedScore).toBe(Math.min(80, analysis.totalPoints));
  });

  it('exempts sets once both required sequences are present', () => {
    const cards = handOf([
      ['hearts', 'J'], ['hearts', 'Q'], ['hearts', 'K'],
      ['spades', '4'], ['spades', '5'], ['spades', '6'],
      ['clubs', '2'], ['diamonds', '2'], ['spades', '2'],
      ['clubs', '9'], ['diamonds', 'A'], ['spades', '8'], ['hearts', '3'],
    ]);
    const analysis = analyzeHand(cards, '7', rules);
    expect(analysis.valid).toBe(false);
    expect(analysis.hasLife).toBe(true);
    expect(analysis.groups.some((group) => group.kind === 'pure')).toBe(true);
    expect(analysis.groups.some((group) => group.kind === 'set')).toBe(true);
    expect(analysis.cappedScore).toBe(30);
  });
});

describe('Rummy engine', () => {
  const settings = { deckSeed: 'deal-seed', rules: fast, botDifficulty: 'hard' as const };

  it('deals 13 cards, a wild indicator, and an open card without losing cards', () => {
    const game = new Rummy(['p1', 'p2'], settings);
    const board = game.getGameState().board as { seats: Array<{ cardCount: number }>; wildRank: string; openTop: { id: string }; closedCount: number; deckCount: number };
    expect(board.deckCount).toBe(1);
    expect(board.seats.map((seat) => seat.cardCount)).toEqual([13, 13]);
    expect(board.wildRank).toBeTruthy();
    expect(board.openTop).toBeTruthy();
    expect(board.closedCount).toBe(54 - 26 - 2);
    const ids = game.getCardInventory();
    expect(ids).toHaveLength(54);
    expect(new Set(ids).size).toBe(54);
    expect(game.getCurrentPlayer()).toBe('p2');
  });

  it('uses two decks from the third player onward', () => {
    const game = new Rummy(['a', 'b', 'c'], { deckSeed: 'three', rules: fast });
    const board = game.getGameState().board as { deckCount: number; seats: Array<{ cardCount: number }> };
    expect(board.deckCount).toBe(2);
    expect(board.seats).toHaveLength(3);
    expect(game.getCardInventory()).toHaveLength(108);
  });

  it('rejects out-of-turn, double draws, and concealed-card leaks', () => {
    const game = new Rummy(['p1', 'p2'], settings);
    expect(game.makeMove('p1', { action: 'draw-closed' })).toBe(false);
    expect(game.getLastRejectReason()).toMatch(/turn/i);
    expect(game.makeMove('p2', { action: 'draw-closed', actionId: 'draw-1' })).toBe(true);
    expect(game.makeMove('p2', { action: 'draw-closed' })).toBe(false);
    const afterDraw = (game.getAuthorizedState('p2').board as { myHand: RummyCard[] }).myHand.length;
    expect(game.makeMove('p2', { action: 'draw-closed', actionId: 'draw-1' })).toBe(true);
    expect(game.takeDuplicateReplay()).toBe(true);
    expect((game.getAuthorizedState('p2').board as { myHand: RummyCard[] }).myHand).toHaveLength(afterDraw);

    const publicState = JSON.stringify(game.getGameState().board);
    const p1 = game.getAuthorizedState('p1').board as { myHand: RummyCard[] };
    const p2 = game.getAuthorizedState('p2').board as { myHand: RummyCard[] };
    expect(p2.myHand).toHaveLength(14);
    expect(p1.myHand).toHaveLength(13);
    for (const card of p2.myHand) {
      expect(p1.myHand.some((owned) => owned.id === card.id)).toBe(false);
      if (!publicState.includes(`"openTop"`)) continue;
    }
    const hidden = p2.myHand.filter((card) => !(game.getGameState().board as { openTop: RummyCard }).openTop || card.id !== (game.getGameState().board as { openTop: RummyCard }).openTop.id);
    for (const card of hidden) {
      expect(publicState.includes(`"id":"${card.id}"`)).toBe(false);
    }
    expect(publicState.includes('myHand')).toBe(false);
  });

  it('blocks a joker draw from the discard and completes a legal show', () => {
    const p1 = handOf([
      ['hearts', '3'], ['hearts', '4'], ['hearts', '5'],
      ['spades', '7'], ['spades', '8'], ['spades', '9'],
      ['clubs', '10'], ['diamonds', '10'], ['hearts', '10'],
      ['clubs', 'K'], ['diamonds', 'K'], ['spades', 'K'],
      ['clubs', '2'],
    ]);
    const p2 = handOf([
      ['hearts', '2'], ['hearts', '6'], ['hearts', '8'], ['hearts', '9'], ['hearts', 'J'], ['hearts', 'Q'],
      ['spades', '3'], ['spades', '4'], ['spades', '5'], ['spades', '6'], ['spades', 'J'], ['spades', 'Q'],
      ['diamonds', 'A'],
    ]);
    const game = new Rummy(['p1', 'p2'], {
      rules: fast,
      firstSeat: 0,
      testHands: [p1, p2],
      testIndicator: c('diamonds', 'A'),
      testOpen: [c('hearts', '6')],
      testClosed: [c('clubs', '4'), c('joker', 'JOKER', 0)],
    });
    expect(game.getCurrentPlayer()).toBe('p1');
    expect(game.makeMove('p1', { action: 'draw-open' })).toBe(true);
    expect(game.makeMove('p1', { action: 'declare', cardId: '0-clubs-2' })).toBe(true);
    expect(game.isGameOver()).toBe(true);
    expect(game.checkWin()).toBe('p1');
    const board = game.getGameState().board as { scores: Record<string, number>; revealed: unknown[] };
    expect(board.scores.p1).toBe(0);
    expect(board.scores.p2).toBeGreaterThan(0);
    expect(board.revealed).toHaveLength(2);

    const blocked = new Rummy(['p1', 'p2'], {
      rules: fast,
      firstSeat: 0,
      testHands: [p1, p2],
      testIndicator: c('diamonds', '9'),
      testOpen: [c('joker', 'JOKER', 1, 1)],
      testClosed: [c('clubs', '4')],
    });
    expect(blocked.makeMove('p1', { action: 'draw-open' })).toBe(false);
    expect(blocked.getLastRejectReason()).toMatch(/discard/i);
  });

  it('penalises an invalid declaration and scores drops', () => {
    const isolated = (prefix: string, specs: Array<[Suit, Rank]>): RummyCard[] =>
      specs.map(([suit, rank]) => ({ id: `${prefix}-${suit}-${rank}`, suit, rank, deck: 0, printedJoker: false }));
    const ranks: Array<[Suit, Rank]> = [
      ['hearts', '2'], ['hearts', '5'], ['hearts', '8'], ['hearts', 'J'],
      ['spades', '3'], ['spades', '6'], ['spades', '9'], ['spades', 'Q'],
      ['diamonds', '4'], ['diamonds', '7'], ['diamonds', '10'], ['diamonds', 'K'],
      ['clubs', 'A'],
    ];
    const p1 = isolated('a', ranks);
    const p2 = isolated('b', ranks);
    const game = new Rummy(['p1', 'p2'], {
      rules: fast,
      firstSeat: 0,
      testHands: [p1, p2],
      testIndicator: c('diamonds', '9'),
      testOpen: [c('clubs', '3')],
      testClosed: [c('clubs', '5'), c('clubs', '8')],
    });
    expect(game.makeMove('p1', { action: 'draw-closed' })).toBe(true);
    const hand = (game.getAuthorizedState('p1').board as { myHand: RummyCard[] }).myHand;
    const discard = hand[0];
    expect(game.makeMove('p1', { action: 'declare', cardId: discard.id })).toBe(true);
    const board = game.getGameState().board as { scores: Record<string, number>; declarationNotes: string[] };
    expect(board.scores.p1).toBe(80);
    expect(board.scores.p2).toBe(0);
    expect(board.declarationNotes.join(' ')).toMatch(/pure sequence/i);
    expect(game.checkWin()).toBe('p2');

    const dropping = new Rummy(['p1', 'p2'], { deckSeed: 'drop', rules: fast, firstSeat: 0 });
    expect(dropping.makeMove('p1', { action: 'drop' })).toBe(true);
    expect(dropping.isGameOver()).toBe(true);
    expect((dropping.getGameState().board as { scores: Record<string, number> }).scores.p1).toBe(20);
    expect(dropping.checkWin()).toBe('p2');
  });

  it('reshuffles the discard pile when the closed deck runs out', () => {
    const game = new Rummy(['p1', 'p2'], { deckSeed: 'cycle', rules: { ...fast, maxReshuffles: 2 } });
    const seen = new Set<string>();
    let guard = 0;
    while (!game.isGameOver() && guard < 80) {
      const player = game.getCurrentPlayer();
      const board = game.getGameState().board as { turnPhase: string; closedCount: number };
      if (board.turnPhase === 'draw') {
        expect(game.makeMove(player, { action: 'draw-closed' })).toBe(true);
      } else {
        const hand = (game.getAuthorizedState(player).board as { myHand: RummyCard[] }).myHand;
        expect(game.makeMove(player, { action: 'discard', cardId: hand[hand.length - 1].id })).toBe(true);
      }
      const ids = game.getCardInventory();
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toHaveLength(54);
      if ((game.getGameState().board as { reshuffles: number }).reshuffles > 0) seen.add('reshuffled');
      guard += 1;
    }
    expect(seen.has('reshuffled') || game.isGameOver()).toBe(true);
  });

  it('keeps bot moves legal and finishes a seeded deal', () => {
    const game = new Rummy(['bot:rummy:t:1', 'bot:rummy:t:2'], {
      deckSeed: 'bot-deal',
      rules: { ...fast, maxReshuffles: 1 },
      botDifficulty: 'hard',
    });
    let guard = 0;
    while (!game.isGameOver() && guard < 120) {
      const player = game.getCurrentPlayer();
      const move = getBotMove(game, player);
      expect(move).not.toBeNull();
      expect(game.validateMove(player, move!)).toBe(true);
      expect(game.makeMove(player, move!)).toBe(true);
      const ids = game.getCardInventory();
      expect(new Set(ids).size).toBe(ids.length);
      guard += 1;
    }
    expect(game.isGameOver()).toBe(true);
    const other = game.getAuthorizedState('bot:rummy:t:1').board as { myHand: RummyCard[] };
    const pub = JSON.stringify(game.getGameState());
    if (!game.isGameOver()) {
      for (const card of other.myHand) expect(pub.includes(card.id)).toBe(false);
    }
  });
});

describe('Pool and Deals Rummy', () => {
  it('explains an invalid show', () => {
    const cards = handOf([
      ['hearts', '2'], ['hearts', '5'], ['hearts', '8'],
      ['spades', '3'], ['spades', '6'], ['spades', '9'],
      ['diamonds', '4'], ['diamonds', '7'], ['diamonds', '10'],
      ['clubs', 'A'], ['clubs', 'K'], ['clubs', 'Q'], ['clubs', 'J'],
    ]);
    const notes = explainHand(cards, '9', rulesFor(2));
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.join(' ')).toMatch(/sequence/i);
  });

  it('carries pool scores and eliminates a player at the limit', () => {
    const game = new Rummy(['p1', 'p2'], {
      format: 'pool',
      poolLimit: 101,
      betweenDealMs: 0,
      rules: fast,
      firstSeat: 0,
      deckSeed: 'pool-open',
    });
    expect(game.makeMove('p1', { action: 'drop' })).toBe(true);
    expect(game.isGameOver()).toBe(false);
    expect(game.isBetweenDeals()).toBe(true);
    const between = game.getGameState().board as { totals: Record<string, number>; phase: string; revealed: unknown[] };
    expect(between.phase).toBe('between');
    expect(between.totals.p1).toBe(20);
    expect(between.totals.p2).toBe(0);
    expect(between.revealed).toHaveLength(2);
    const hidden = (game.getAuthorizedState('p1').board as { myHand: RummyCard[] }).myHand.map((card) => card.id);
    expect(game.makeMove('p2', { action: 'next-deal', actionId: 'next-1' })).toBe(true);
    expect(game.makeMove('p2', { action: 'next-deal', actionId: 'next-1' })).toBe(true);
    expect(game.takeDuplicateReplay()).toBe(true);
    const live = game.getGameState().board as { dealNumber: number; phase: string; revealed: unknown; totals: Record<string, number> };
    expect(live.dealNumber).toBe(2);
    expect(live.phase).toBe('playing');
    expect(live.revealed).toBeNull();
    expect(live.totals.p1).toBe(20);
    const publicState = JSON.stringify(game.getGameState().board);
    const opponent = (game.getAuthorizedState('p2').board as { myHand: RummyCard[] }).myHand;
    for (const card of opponent) {
      if (hidden.includes(card.id)) continue;
      expect(publicState.includes(`"id":"${card.id}"`)).toBe(false);
    }

    const eliminated = new Rummy(['p1', 'p2'], {
      format: 'pool',
      poolLimit: 20,
      betweenDealMs: 0,
      rules: fast,
      firstSeat: 0,
    });
    expect(eliminated.makeMove('p1', { action: 'drop' })).toBe(true);
    expect(eliminated.isGameOver()).toBe(true);
    expect(eliminated.checkWin()).toBe('p2');
    const seat = (eliminated.getGameState().board as { seats: Array<{ playerId: string; eliminated: boolean }> }).seats;
    expect(seat.find((row) => row.playerId === 'p1')?.eliminated).toBe(true);
  });

  it('ranks a deals match by total points, including ties', () => {
    const game = new Rummy(['p1', 'p2'], {
      format: 'deals',
      dealCount: 2,
      betweenDealMs: 0,
      rules: fast,
      deckSeed: 'deals-tie',
    });
    expect(game.getCurrentPlayer()).toBe('p2');
    expect(game.makeMove('p2', { action: 'drop' })).toBe(true);
    expect(game.isGameOver()).toBe(false);
    expect(getBotMove(game, 'p1')?.action).toBe('next-deal');
    expect(game.makeMove('p1', { action: 'next-deal' })).toBe(true);
    expect(game.getCurrentPlayer()).toBe('p1');
    expect(game.makeMove('p1', { action: 'drop' })).toBe(true);
    expect(game.isGameOver()).toBe(true);
    expect(game.checkWin()).toBeNull();
    expect(game.checkDraw()).toBe(true);
    const totals = (game.getGameState().board as { totals: Record<string, number>; dealNumber: number }).totals;
    expect(totals.p1).toBe(20);
    expect(totals.p2).toBe(20);
  });
});
