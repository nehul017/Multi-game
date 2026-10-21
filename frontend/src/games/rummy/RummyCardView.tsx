'use client';

import type { RummyCard } from './types';
import { isRedSuit, suitSymbol } from './types';

interface RummyCardViewProps {
  card?: RummyCard | null;
  faceDown?: boolean;
  wild?: boolean;
  selected?: boolean;
  kind?: 'pure' | 'impure' | 'set' | 'loose';
  compact?: boolean;
  breakAfter?: boolean;
  label?: string;
  onClick?: () => void;
  onDragStart?: () => void;
  onDragOver?: () => void;
  onDrop?: () => void;
}

export function RummyCardView({
  card,
  faceDown,
  wild,
  selected,
  kind,
  compact,
  breakAfter,
  label,
  onClick,
  onDragStart,
  onDragOver,
  onDrop,
}: RummyCardViewProps) {
  const red = card ? isRedSuit(card.suit) : false;
  const joker = Boolean(card?.printedJoker || card?.suit === 'joker');
  const title = card ? (joker ? 'Printed joker' : `${card.rank} of ${card.suit}${wild ? ', wild' : ''}`) : 'Card';
  const className = [
    'rummy-card',
    faceDown ? 'is-down' : '',
    red ? 'is-red' : '',
    joker ? 'is-joker' : '',
    wild ? 'is-wild' : '',
    selected ? 'is-selected' : '',
    kind ? `is-${kind}` : '',
    compact ? 'is-compact' : '',
    breakAfter ? 'is-break' : '',
  ].filter(Boolean).join(' ');
  const face = faceDown || !card ? (
    <span className="rummy-card-back" aria-hidden />
  ) : joker ? (
        <span className="rummy-card-face">
          <strong>Joker</strong>
        </span>
  ) : (
    <span className="rummy-card-face">
      <strong>{card.rank}</strong>
      <em aria-hidden>{suitSymbol(card.suit)}</em>
      {wild && <small>Wild</small>}
    </span>
  );

  if (!onClick) {
    return (
      <div className={className} aria-hidden>
        {face}
      </div>
    );
  }

  return (
    <button
      type="button"
      className={className}
      aria-label={label || title}
      aria-pressed={selected}
      draggable={Boolean(onDragStart)}
      onClick={onClick}
      onDragStart={onDragStart}
      onDragOver={(event) => {
        if (!onDragOver && !onDrop) return;
        event.preventDefault();
        onDragOver?.();
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop?.();
      }}
    >
      {face}
    </button>
  );
}
