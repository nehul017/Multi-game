import { isJokerLike, pointValue } from '../cards';
import { analyzeHandCached, bestDiscardId, finishingDiscardId } from '../melds';
import type { ResolvedRummyRules } from '../rules';
import type { BotDifficulty, Rank, RummyCard } from '../types';

export const discardChoice = (
  hand: RummyCard[],
  wildRank: Rank | null,
  rules: ResolvedRummyRules,
  difficulty: BotDifficulty
): string => {
  if (hand.length === 0) return '';
  if (difficulty !== 'easy') return bestDiscardId(hand, wildRank, rules);

  const ranked = hand
    .map((card) => {
      const rest = hand.filter((other) => other.id !== card.id);
      return {
        id: card.id,
        score: analyzeHandCached(rest, wildRank, rules).cappedScore,
        points: pointValue(card, wildRank, rules.facePoints),
      };
    })
    .sort((left, right) => left.score - right.score || right.points - left.points);
  const pool = ranked.slice(0, Math.min(3, ranked.length));
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return pick?.id || ranked[0].id;
};

export const wantsOpenCard = (
  hand: RummyCard[],
  openCard: RummyCard | null,
  wildRank: Rank | null,
  rules: ResolvedRummyRules,
  difficulty: BotDifficulty
): boolean => {
  if (!openCard) return false;
  if (!rules.canDrawDiscardedJoker && isJokerLike(openCard, wildRank)) return false;
  const current = analyzeHandCached(hand, wildRank, rules).cappedScore;
  const withOpen = [...hand, openCard];
  let best = Number.POSITIVE_INFINITY;
  for (const card of withOpen) {
    const rest = withOpen.filter((other) => other.id !== card.id);
    const analysis = analyzeHandCached(rest, wildRank, rules);
    if (analysis.valid) return true;
    if (analysis.cappedScore < best) best = analysis.cappedScore;
  }
  if (best < current) return true;
  if (difficulty === 'easy' && best === current) return Math.random() < 0.15;
  return false;
};

export { finishingDiscardId };
