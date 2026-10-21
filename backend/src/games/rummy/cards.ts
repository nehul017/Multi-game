import type { Rank, RummyCard, Suit } from './types';
import { RANKS, SUITS } from './types';

export const RANK_INDEX: Record<string, number> = Object.fromEntries(RANKS.map((rank, index) => [rank, index]));

export const isPrintedJoker = (card: RummyCard): boolean => card.printedJoker || card.rank === 'JOKER' || card.suit === 'joker';

export const isWildCard = (card: RummyCard, wildRank: Rank | null): boolean =>
  Boolean(wildRank) && !isPrintedJoker(card) && card.rank === wildRank;

export const isJokerLike = (card: RummyCard, wildRank: Rank | null): boolean =>
  isPrintedJoker(card) || isWildCard(card, wildRank);

export const pointValue = (card: RummyCard, wildRank: Rank | null, facePoints = 10): number => {
  if (isJokerLike(card, wildRank)) return 0;
  if (card.rank === 'A' || card.rank === 'J' || card.rank === 'Q' || card.rank === 'K') return facePoints;
  const pip = Number(card.rank);
  return Number.isFinite(pip) ? pip : 0;
};

export const cloneCard = (card: RummyCard): RummyCard => ({ ...card });

export const createCard = (
  suit: Suit | 'joker',
  rank: Rank | 'JOKER',
  deck = 0,
  copy = 0
): RummyCard => {
  if (suit === 'joker' || rank === 'JOKER') {
    return { id: `${deck}-joker-${copy}`, suit: 'joker', rank: 'JOKER', deck, printedJoker: true };
  }
  return { id: `${deck}-${suit}-${rank}${copy ? `-${copy}` : ''}`, suit, rank, deck, printedJoker: false };
};

export const compareCards = (a: RummyCard, b: RummyCard): number => {
  if (isPrintedJoker(a) !== isPrintedJoker(b)) return isPrintedJoker(a) ? 1 : -1;
  const suitOrder = [...SUITS, 'joker'];
  const suitDelta = suitOrder.indexOf(a.suit) - suitOrder.indexOf(b.suit);
  if (suitDelta !== 0) return suitDelta;
  return (RANK_INDEX[a.rank] ?? 99) - (RANK_INDEX[b.rank] ?? 99);
};

export const sortBySuit = (cards: RummyCard[]): RummyCard[] => [...cards].sort(compareCards);

export const sortByRank = (cards: RummyCard[]): RummyCard[] =>
  [...cards].sort((a, b) => {
    if (isPrintedJoker(a) !== isPrintedJoker(b)) return isPrintedJoker(a) ? 1 : -1;
    const rankDelta = (RANK_INDEX[a.rank] ?? 99) - (RANK_INDEX[b.rank] ?? 99);
    if (rankDelta !== 0) return rankDelta;
    return compareCards(a, b);
  });

export const sameIds = (left: RummyCard[], rightIds: string[]): boolean => {
  if (left.length !== rightIds.length) return false;
  const owned = new Set(left.map((card) => card.id));
  return rightIds.every((id) => owned.has(id)) && new Set(rightIds).size === rightIds.length;
};

export const orderByIds = (cards: RummyCard[], ids: string[]): RummyCard[] => {
  const byId = new Map(cards.map((card) => [card.id, card]));
  return ids.map((id) => byId.get(id)).filter((card): card is RummyCard => Boolean(card));
};
