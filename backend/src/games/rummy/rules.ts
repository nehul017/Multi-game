import { RUMMY_HAND_SIZE, type RummyFormat, type RummyRules, type RummySettings } from './types';

export interface ResolvedRummyRules extends Omit<RummyRules, 'deckCount' | 'allowSameSuitInSet'> {
  deckCount: number;
  allowSameSuitInSet: boolean;
}

/**
 * Indian Points Rummy, 13 cards.
 *
 * Fixed for this variant (do not mix pool, deals, or gin rules in):
 * - A legal show needs at least two sequences, and at least one of them must be pure.
 * - A pure sequence is consecutive cards of one suit with no joker standing in.
 * - A wild card may sit in a pure sequence as its printed rank and suit.
 * - Printed jokers are always jokers. They cannot be pure-sequence cards.
 * - Ace is low (A-2-3) or high (Q-K-A). K-A-2 does not wrap.
 * - Sets are 3 or 4 cards of one rank. At least two are natural cards.
 * - With one deck, a set cannot repeat a suit. With two decks, a repeated suit is allowed.
 * - Card points: A, J, Q, K = 10; pip cards = face value; printed jokers and wild-rank cards = 0.
 * - Deadwood is capped at 80. Without a pure sequence, every card counts.
 *   With a pure sequence but no second sequence, only that life is exempt.
 *   With both required sequences, every valid meld is exempt.
 * - First drop (before you have completed a turn) is 20. A later drop is 40.
 * - A rejected declaration scores 80 for the declarer and 0 for everyone else, and the deal ends.
 * - The cut card sets the wild rank. A printed joker as the cut card makes Aces wild.
 * - The cut card leaves the pack. It is not dealt and not discarded.
 * - A wild card or printed joker on the discard pile cannot be drawn.
 * - An empty closed deck is rebuilt from the discard pile, leaving the top card open.
 *   After the configured reshuffle limit, the deal is scored.
 * - Turn clock: on your first turn, a timeout drops for 20. Later, a timeout draws closed
 *   (when needed) and discards the card that leaves the lowest deadwood.
 */
export const DEFAULT_RUMMY_RULES: RummyRules = {
  handSize: RUMMY_HAND_SIZE,
  printedJokersPerDeck: 2,
  deckCount: 'auto',
  minSequences: 2,
  minPureSequences: 1,
  minSetSize: 3,
  maxSetSize: 4,
  minNaturalCardsInSet: 2,
  minNaturalCardsInImpureSequence: 1,
  allowSameSuitInSet: 'auto',
  aceWraps: false,
  pointCap: 80,
  firstDropPoints: 20,
  middleDropPoints: 40,
  invalidDeclarationPoints: 80,
  invalidDeclarationOpponentPoints: 0,
  canDrawDiscardedJoker: false,
  reshuffleDiscard: true,
  maxReshuffles: 4,
  turnTimeoutMs: 30_000,
  facePoints: 10,
};

export const resolveRummyRules = (
  partial: Partial<RummyRules> | undefined,
  playerCount: number
): ResolvedRummyRules => {
  const merged: RummyRules = { ...DEFAULT_RUMMY_RULES, ...(partial || {}) };
  merged.aceWraps = false;
  merged.handSize = RUMMY_HAND_SIZE;
  const autoDecks = playerCount <= 2 ? 1 : 2;
  let deckCount = merged.deckCount === 'auto' ? autoDecks : Math.max(1, Math.min(2, Number(merged.deckCount) || autoDecks));
  const needed = playerCount * merged.handSize + 2;
  while (deckCount * (52 + merged.printedJokersPerDeck) < needed && deckCount < 2) {
    deckCount += 1;
  }
  const allowSameSuitInSet =
    merged.allowSameSuitInSet === 'auto' ? deckCount > 1 : Boolean(merged.allowSameSuitInSet);
  return { ...merged, deckCount, allowSameSuitInSet };
};

export const clampSeatCount = (value: unknown, min = 2, max = 6): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, Math.round(parsed)));
};

export interface RummyMatchConfig {
  format: RummyFormat;
  pointValue: number;
  poolLimit: number;
  dealCount: number;
  betweenDealMs: number;
}

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
};

/**
 * Points is one deal. Pool adds deal scores until a player reaches the limit.
 * Deals plays a fixed number of hands. These formats share the same 13-card rules.
 */
export const resolveMatchConfig = (settings: RummySettings = {}): RummyMatchConfig => {
  const format: RummyFormat = settings.format === 'pool' || settings.format === 'deals' ? settings.format : 'points';
  const requestedPool = Number(settings.poolLimit);
  const poolLimit = requestedPool === 201 || requestedPool === 101
    ? requestedPool
    : clampNumber(settings.poolLimit, 1, 400, 101);
  return {
    format,
    pointValue: clampNumber(settings.pointValue, 1, 100, 1),
    poolLimit,
    dealCount: clampNumber(settings.dealCount, 1, 6, 2),
    betweenDealMs: clampNumber(settings.betweenDealMs, 0, 60_000, 8_000),
  };
};
