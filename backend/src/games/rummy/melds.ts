import { RANK_INDEX, isPrintedJoker, pointValue } from './cards';
import type { ResolvedRummyRules } from './rules';
import type { MeldKind, Rank, RummyCard, RummyGroup, Suit } from './types';
import { SUITS } from './types';

export interface HandAnalysis {
  valid: boolean;
  hasLife: boolean;
  deadwood: number;
  cappedScore: number;
  groups: RummyGroup[];
  ungrouped: RummyCard[];
  totalPoints: number;
}

interface Meld {
  mask: number;
  kind: MeldKind;
}

const KIND_RANK: Record<MeldKind, number> = { set: 1, impure: 2, pure: 3 };

const combinations = <T>(items: T[], count: number): T[][] => {
  if (count === 0) return [[]];
  if (count > items.length) return [];
  const results: T[][] = [];
  const walk = (start: number, chosen: T[]): void => {
    if (chosen.length === count) {
      results.push([...chosen]);
      return;
    }
    for (let index = start; index <= items.length - (count - chosen.length); index += 1) {
      chosen.push(items[index]);
      walk(index + 1, chosen);
      chosen.pop();
    }
  };
  walk(0, []);
  return results;
};

const maskOf = (indexes: number[]): number => indexes.reduce((mask, index) => mask | (1 << index), 0);

const consider = (best: Map<number, MeldKind>, mask: number, kind: MeldKind): void => {
  const current = best.get(mask);
  if (!current || KIND_RANK[kind] > KIND_RANK[current]) best.set(mask, kind);
};

const fits = (indexes: number[], jokers: number, min: number, max: number): boolean => {
  if (indexes.length === 0 || indexes.length + jokers < 3) return false;
  const sorted = [...indexes].sort((left, right) => left - right);
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index] === sorted[index - 1]) return false;
  }
  const span = sorted[sorted.length - 1] - sorted[0] + 1;
  const gaps = span - sorted.length;
  if (gaps > jokers || gaps < 0) return false;
  const leftover = jokers - gaps;
  for (let left = 0; left <= leftover; left += 1) {
    const low = sorted[0] - left;
    const high = sorted[sorted.length - 1] + (leftover - left);
    if (low >= min && high <= max) return true;
  }
  return false;
};

const isRun = (naturals: RummyCard[], jokers: number): boolean => {
  if (naturals.length === 0) return false;
  const indexes = naturals.map((card) => RANK_INDEX[card.rank] ?? -1);
  if (indexes.some((index) => index < 0)) return false;
  const aceLow = fits(indexes, jokers, 0, 12);
  const aceHigh = fits(
    indexes.map((index) => (index === 0 ? 13 : index)),
    jokers,
    1,
    13
  );
  return aceLow || aceHigh;
};

const addSuitSequences = (
  cards: RummyCard[],
  suit: Suit,
  wildRank: Rank | null,
  rules: ResolvedRummyRules,
  best: Map<number, MeldKind>
): void => {
  const suitIndexes: number[] = [];
  const outsideJokers: number[] = [];
  cards.forEach((card, index) => {
    if (isPrintedJoker(card)) {
      outsideJokers.push(index);
      return;
    }
    if (wildRank && card.rank === wildRank && card.suit !== suit) {
      outsideJokers.push(index);
      return;
    }
    if (card.suit === suit) suitIndexes.push(index);
  });

  const count = suitIndexes.length;
  for (let subset = 1; subset < 1 << count; subset += 1) {
    const naturalIndexes: number[] = [];
    const unusedFlexible: number[] = [];
    for (let bit = 0; bit < count; bit += 1) {
      const index = suitIndexes[bit];
      const selected = (subset & (1 << bit)) !== 0;
      if (selected) naturalIndexes.push(index);
      else if (wildRank && cards[index].rank === wildRank) unusedFlexible.push(index);
    }
    const naturals = naturalIndexes.map((index) => cards[index]);
    if (new Set(naturals.map((card) => card.rank)).size !== naturals.length) continue;
    const pool = [...outsideJokers, ...unusedFlexible];
    for (let jokers = 0; jokers <= pool.length; jokers += 1) {
      const size = naturalIndexes.length + jokers;
      if (size < 3 || size > cards.length) continue;
      if (jokers === 0) {
        if (!isRun(naturals, 0)) continue;
        consider(best, maskOf(naturalIndexes), 'pure');
        continue;
      }
      if (naturalIndexes.length < rules.minNaturalCardsInImpureSequence) continue;
      if (!isRun(naturals, jokers)) continue;
      for (const chosen of combinations(pool, jokers)) {
        consider(best, maskOf([...naturalIndexes, ...chosen]), 'impure');
      }
    }
  }
};

const addSets = (
  cards: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules,
  best: Map<number, MeldKind>
): void => {
  const printed: number[] = [];
  const wilds: number[] = [];
  const byRank = new Map<string, number[]>();
  cards.forEach((card, index) => {
    if (isPrintedJoker(card)) {
      printed.push(index);
      return;
    }
    if (wildRank && card.rank === wildRank) {
      wilds.push(index);
      return;
    }
    const list = byRank.get(card.rank) || [];
    list.push(index);
    byRank.set(card.rank, list);
  });

  const addRank = (naturalIndexes: number[], jokerIndexes: number[]): void => {
    const maxNatural = Math.min(rules.maxSetSize, naturalIndexes.length);
    for (let count = rules.minNaturalCardsInSet; count <= maxNatural; count += 1) {
      for (const chosenNaturals of combinations(naturalIndexes, count)) {
        if (!rules.allowSameSuitInSet) {
          const suits = chosenNaturals.map((index) => cards[index].suit);
          if (new Set(suits).size !== suits.length) continue;
        }
        for (const size of [rules.minSetSize, rules.maxSetSize]) {
          const jokers = size - count;
          if (jokers < 0 || jokers > jokerIndexes.length || size < rules.minSetSize || size > rules.maxSetSize) continue;
          if (jokers === 0) {
            consider(best, maskOf(chosenNaturals), 'set');
            continue;
          }
          for (const chosenJokers of combinations(jokerIndexes, jokers)) {
            consider(best, maskOf([...chosenNaturals, ...chosenJokers]), 'set');
          }
        }
      }
    }
  };

  for (const indexes of byRank.values()) addRank(indexes, [...printed, ...wilds]);
  if (wildRank && wilds.length >= rules.minNaturalCardsInSet) addRank(wilds, printed);
};

const enumerateMelds = (cards: RummyCard[], wildRank: Rank | null, rules: ResolvedRummyRules): Meld[] => {
  const best = new Map<number, MeldKind>();
  for (const suit of SUITS) addSuitSequences(cards, suit, wildRank, rules, best);
  addSets(cards, wildRank, rules, best);
  return [...best.entries()].map(([mask, kind]) => ({ mask, kind }));
};

const popcount = (mask: number): number => {
  let count = 0;
  let rest = mask;
  while (rest) {
    count += rest & 1;
    rest >>>= 1;
  }
  return count;
};

const pointsInMask = (cards: RummyCard[], mask: number, wildRank: Rank | null, facePoints: number): number => {
  let total = 0;
  cards.forEach((card, index) => {
    if ((mask & (1 << index)) !== 0) total += pointValue(card, wildRank, facePoints);
  });
  return total;
};

const groupsFromPath = (
  cards: RummyCard[],
  melds: Meld[],
  parent: Array<{ prev: number; meld: number } | null>,
  start: number
): RummyGroup[] => {
  const groups: RummyGroup[] = [];
  let cursor: number | null = start;
  const seen = new Set<number>();
  while (cursor != null && parent[cursor] && !seen.has(cursor)) {
    seen.add(cursor);
    const step: { prev: number; meld: number } = parent[cursor]!;
    const meld = melds[step.meld];
    const grouped: RummyCard[] = [];
    cards.forEach((card, index) => {
      if ((meld.mask & (1 << index)) !== 0) grouped.push(card);
    });
    groups.push({ kind: meld.kind, cards: grouped });
    cursor = step.prev;
  }
  return groups.reverse();
};

const scoredHand = (
  cards: RummyCard[],
  groups: RummyGroup[],
  ungrouped: RummyCard[],
  totalPoints: number,
  coveredPoints: number,
  pointCap: number,
  valid: boolean
): HandAnalysis => {
  const deadwood = Math.max(0, totalPoints - coveredPoints);
  return {
    valid,
    hasLife: groups.some((group) => group.kind === 'pure'),
    deadwood,
    cappedScore: Math.min(pointCap, deadwood),
    groups,
    ungrouped,
    totalPoints,
  };
};

const leftoverCards = (cards: RummyCard[], groups: RummyGroup[]): RummyCard[] => {
  const used = new Set(groups.flatMap((group) => group.cards.map((card) => card.id)));
  return cards.filter((card) => !used.has(card.id));
};

const pureCoverage = (
  cards: RummyCard[],
  groups: RummyGroup[],
  wildRank: Rank | null,
  facePoints: number
): { groups: RummyGroup[]; points: number; size: number } => {
  const pures = groups.filter((group) => group.kind === 'pure');
  let points = 0;
  let size = 0;
  for (const group of pures) {
    for (const card of group.cards) {
      points += pointValue(card, wildRank, facePoints);
      size += 1;
    }
  }
  return { groups: pures, points, size };
};

/**
 * Searches every meld partition of the hand.
 * A declaration is valid only when every card is covered, with enough sequences.
 * Scoring follows Indian Points Rummy:
 * - both required sequences: every meld in the best partition is exempt
 * - a pure sequence only: that life is exempt; sets and impure runs still count
 * - no pure sequence: every card counts
 */
export const analyzeHand = (
  cards: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules
): HandAnalysis => {
  const totalPoints = cards.reduce((sum, card) => sum + pointValue(card, wildRank, rules.facePoints), 0);
  const empty: HandAnalysis = {
    valid: false,
    hasLife: false,
    deadwood: Math.min(rules.pointCap, totalPoints),
    cappedScore: Math.min(rules.pointCap, totalPoints),
    groups: [],
    ungrouped: [...cards],
    totalPoints,
  };
  if (cards.length === 0) return empty;

  const melds = enumerateMelds(cards, wildRank, rules);
  const width = 1 << cards.length;
  const slots = 6;
  const reached = new Uint8Array(width * slots);
  const parent: Array<{ prev: number; meld: number } | null> = new Array(width * slots).fill(null);
  reached[0] = 1;

  const slotOf = (hasPure: number, sequences: number): number => hasPure * 3 + Math.min(sequences, 2);

  for (let mask = 0; mask < width; mask += 1) {
    for (let slot = 0; slot < slots; slot += 1) {
      const index = mask * slots + slot;
      if (!reached[index]) continue;
      const hasPure = slot >= 3 ? 1 : 0;
      const sequences = slot % 3;
      for (let meldIndex = 0; meldIndex < melds.length; meldIndex += 1) {
        const meld = melds[meldIndex];
        if (mask & meld.mask) continue;
        const nextMask = mask | meld.mask;
        const nextPure = hasPure || meld.kind === 'pure' ? 1 : 0;
        const nextSequences = Math.min(2, sequences + (meld.kind === 'set' ? 0 : 1));
        const nextIndex = nextMask * slots + slotOf(nextPure, nextSequences);
        if (!reached[nextIndex]) {
          reached[nextIndex] = 1;
          parent[nextIndex] = { prev: index, meld: meldIndex };
        }
      }
    }
  }

  let bestMask = -1;
  let bestPoints = -1;
  let bestIndex = -1;
  let bestSize = -1;
  for (let mask = 0; mask < width; mask += 1) {
    for (let pure = 0; pure <= 1; pure += 1) {
      for (let sequences = 0; sequences <= 2; sequences += 1) {
        if (pure < Math.min(1, rules.minPureSequences)) continue;
        if (sequences < Math.min(2, rules.minSequences)) continue;
        const index = mask * slots + slotOf(pure, sequences);
        if (!reached[index]) continue;
        const covered = pointsInMask(cards, mask, wildRank, rules.facePoints);
        const size = popcount(mask);
        if (covered > bestPoints || (covered === bestPoints && size > bestSize)) {
          bestPoints = covered;
          bestMask = mask;
          bestIndex = index;
          bestSize = size;
        }
      }
    }
  }

  if (bestMask >= 0 && bestIndex >= 0) {
    const groups = groupsFromPath(cards, melds, parent, bestIndex);
    return scoredHand(
      cards,
      groups,
      cards.filter((_, index) => (bestMask & (1 << index)) === 0),
      totalPoints,
      bestPoints,
      rules.pointCap,
      bestMask === width - 1 && groups.length > 0
    );
  }

  if (rules.minPureSequences > 0) {
    let lifeIndex = -1;
    let lifePoints = -1;
    let lifeSize = -1;
    let lifeGroups: RummyGroup[] = [];
    for (let mask = 0; mask < width; mask += 1) {
      for (let slot = 3; slot < slots; slot += 1) {
        const index = mask * slots + slot;
        if (!reached[index]) continue;
        const coverage = pureCoverage(cards, groupsFromPath(cards, melds, parent, index), wildRank, rules.facePoints);
        if (coverage.points <= 0) continue;
        if (coverage.points > lifePoints || (coverage.points === lifePoints && coverage.size > lifeSize)) {
          lifePoints = coverage.points;
          lifeIndex = index;
          lifeSize = coverage.size;
          lifeGroups = coverage.groups;
        }
      }
    }
    if (lifeIndex >= 0) {
      return scoredHand(
        cards,
        lifeGroups,
        leftoverCards(cards, lifeGroups),
        totalPoints,
        lifePoints,
        rules.pointCap,
        false
      );
    }
  }

  return empty;
};

const cardLabel = (card: RummyCard): string => {
  if (card.printedJoker || card.rank === 'JOKER' || card.suit === 'joker') return 'Joker';
  const suit = card.suit === 'hearts' ? '♥' : card.suit === 'diamonds' ? '♦' : card.suit === 'clubs' ? '♣' : '♠';
  return `${card.rank}${suit}`;
};

/** Plain-language reasons a 13-card show failed. Empty when the hand is valid. */
export const explainHand = (
  cards: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules
): string[] => {
  const analysis = analyzeHand(cards, wildRank, rules);
  if (analysis.valid) return [];
  const notes: string[] = [];
  const sequences = analysis.groups.filter((group) => group.kind !== 'set');
  const pures = analysis.groups.filter((group) => group.kind === 'pure');
  if (pures.length < rules.minPureSequences) {
    notes.push('A valid show needs a pure sequence: consecutive cards of one suit, with no joker standing in.');
  }
  if (sequences.length < rules.minSequences) {
    notes.push(`A valid show needs ${rules.minSequences} sequences. This hand has ${sequences.length}.`);
  }
  if (analysis.ungrouped.length > 0) {
    const names = analysis.ungrouped.slice(0, 8).map(cardLabel).join(', ');
    notes.push(`These cards are not in a meld: ${names}.`);
  }
  if (!analysis.hasLife) {
    notes.push('Without a pure sequence, every card counts toward the score.');
  }
  notes.push(`Counted score for this hand: ${analysis.cappedScore}.`);
  return notes;
};

export const finishingDiscardId = (
  hand: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules
): string | null => {
  if (hand.length !== rules.handSize + 1) return null;
  let best: { id: string; points: number } | null = null;
  for (const card of hand) {
    const rest = hand.filter((other) => other.id !== card.id);
    if (!analyzeHandCached(rest, wildRank, rules).valid) continue;
    const points = pointValue(card, wildRank, rules.facePoints);
    if (!best || points > best.points) best = { id: card.id, points };
  }
  return best?.id ?? null;
};

export const bestDiscardId = (
  hand: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules
): string => {
  let bestId = hand[0]?.id || '';
  let bestScore = Number.POSITIVE_INFINITY;
  let bestPoints = -1;
  for (const card of hand) {
    const rest = hand.filter((other) => other.id !== card.id);
    const score = analyzeHandCached(rest, wildRank, rules).cappedScore;
    const points = pointValue(card, wildRank, rules.facePoints);
    if (score < bestScore || (score === bestScore && points > bestPoints)) {
      bestScore = score;
      bestPoints = points;
      bestId = card.id;
    }
  }
  return bestId;
};

const analysisCache = new Map<string, HandAnalysis>();
const CACHE_LIMIT = 400;

export const analyzeHandCached = (
  cards: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules
): HandAnalysis => {
  const key = [
    wildRank || 'none',
    rules.deckCount,
    rules.allowSameSuitInSet ? 1 : 0,
    rules.minNaturalCardsInSet,
    rules.minNaturalCardsInImpureSequence,
    rules.minSequences,
    rules.minPureSequences,
    cards.map((card) => card.id).sort().join(','),
  ].join('|');
  const cached = analysisCache.get(key);
  if (cached) return cached;
  const analysis = analyzeHand(cards, wildRank, rules);
  if (analysisCache.size > CACHE_LIMIT) analysisCache.clear();
  analysisCache.set(key, analysis);
  return analysis;
};
