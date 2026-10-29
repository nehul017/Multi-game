'use client';

import { RummyCardView } from '../RummyCardView';
import type { MeldKind, RummyReveal } from '../types';

const KIND_LABEL: Record<MeldKind | 'loose', string> = {
  pure: 'Pure sequence',
  impure: 'Sequence',
  set: 'Set',
  loose: 'Unmatched',
};

interface RummyShowProps {
  reveal: RummyReveal;
  wildRank: string | null;
  playerName: string;
  compact?: boolean;
  delayFrom?: number;
}

export function RummyShow({ reveal, wildRank, playerName, compact = false, delayFrom = 0 }: RummyShowProps) {
  const groups = [
    ...reveal.groups.map((group) => ({ kind: group.kind, cards: group.cards })),
    ...(reveal.ungrouped.length ? [{ kind: 'loose' as const, cards: reveal.ungrouped }] : []),
  ];
  let order = delayFrom;

  if (groups.length === 0) return null;

  return (
    <div className={`rummy-show ${compact ? 'is-compact' : ''}`} aria-label={`${playerName} show`}>
      {groups.map((group) => (
        <div key={`${group.kind}-${group.cards[0]?.id || 'empty'}`} className={`rummy-show-group is-${group.kind}`}>
          <span>{KIND_LABEL[group.kind]}</span>
          <div className="rummy-show-row">
            {group.cards.map((card) => {
              const delay = order;
              order += 1;
              return (
                <span key={card.id} className="rummy-show-card" style={{ animationDelay: `${delay * 55}ms` }}>
                  <RummyCardView
                    card={card}
                    wild={!card.printedJoker && card.rank === wildRank}
                    kind={group.kind}
                  />
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

const COLORS = ['#d4b56a', '#f7f3ea', '#1f8a4c', '#c4332c', '#7eb6ff', '#f3e4a4'];

export function RummyWinBurst() {
  return (
    <div className="rummy-win-burst" aria-hidden>
      {Array.from({ length: 18 }, (_, index) => (
        <span
          key={index}
          className="rummy-confetti"
          style={{
            left: `${(index * 37) % 100}%`,
            background: COLORS[index % COLORS.length],
            animationDelay: `${(index % 8) * 0.07}s`,
            animationDuration: `${1.25 + (index % 5) * 0.16}s`,
          }}
        />
      ))}
    </div>
  );
}
