import type { Rummy } from '../engine';
import type { ResolvedRummyRules } from '../rules';
import type { BotDifficulty } from '../types';
import { discardChoice, finishingDiscardId, wantsOpenCard } from './strategy';

export const resolveBotDifficulty = (value: unknown): BotDifficulty =>
  value === 'easy' || value === 'hard' || value === 'medium' ? value : 'medium';

export const botThinkDelay = (difficulty: BotDifficulty): number =>
  difficulty === 'hard' ? 700 : difficulty === 'easy' ? 1300 : 950;

export const getBotMove = (engine: Rummy, playerId: string): Record<string, unknown> | null => {
  if (engine.isBetweenDeals()) return { action: 'next-deal' };
  const view = engine.getBotView(playerId);
  if (!view) return null;
  const rules = view.rules as ResolvedRummyRules;
  if (view.phase === 'discard') {
    const finish = finishingDiscardId(view.hand, view.wildRank, rules);
    if (finish) return { action: 'declare', cardId: finish };
    const cardId = discardChoice(view.hand, view.wildRank, rules, view.difficulty);
    if (!cardId) return null;
    return { action: 'discard', cardId };
  }
  if (wantsOpenCard(view.hand, view.openTop, view.wildRank, rules, view.difficulty)) {
    return { action: 'draw-open' };
  }
  return { action: 'draw-closed' };
};
