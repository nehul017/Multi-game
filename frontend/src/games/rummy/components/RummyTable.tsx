'use client';

import { useEffect, useMemo, useState } from 'react';
import { humanBotName } from '../botName';
import { RummyCardView } from '../RummyCardView';
import type { MeldKind, RummyBoard, RummyCard } from '../types';
import { formatTitle, suitSymbol } from '../types';
import { RummyResultModal } from './RummyResultModal';

interface SeatPerson {
  userId: string;
  username: string;
  avatar?: string;
}

interface RummyTableProps {
  board: RummyBoard;
  people: SeatPerson[];
  currentUserId: string;
  isMyTurn: boolean;
  connected: boolean;
  soundOn: boolean;
  hintsOn: boolean;
  onToggleSound: () => void;
  onToggleHints: () => void;
  onDrawClosed: () => void;
  onDrawOpen: () => void;
  onDiscard: (cardId: string) => void;
  onDeclare: (cardId: string) => void;
  onDrop: () => void;
  onSort: (mode: 'suit' | 'rank' | 'groups') => void;
  onReorder: (cardIds: string[]) => void;
  onNextDeal: () => void;
  onPlayAgain: () => void;
  onExit: () => void;
}

function playHint(
  board: RummyBoard,
  myTurn: boolean,
  between: boolean,
  selected: string | null,
  canDeclare: boolean,
): string {
  if (between) {
    return 'This deal is scored. Continue when ready, or wait for the clock.';
  }
  if (!myTurn) {
    return 'Arrange your hand while you wait. Tap a card, then another to move it — drag works too.';
  }
  if (board.turnPhase === 'draw') {
    return 'Draw from the closed deck or pick the open card. You can drop before drawing if the rules allow it.';
  }
  if (canDeclare) {
    return 'Your hand may be ready — select the discard for your show, then Declare.';
  }
  if (!selected) {
    return 'Select a card to discard, or rearrange into valid sequences and sets.';
  }
  return 'Tap Discard to play the selected card, or Declare when the remaining 13 cards form a valid show.';
}

export function RummyTable(props: RummyTableProps) {
  const { board } = props;
  const hand = board.myHand || [];
  const [order, setOrder] = useState<string[]>(hand.map((card) => card.id));
  const [splits, setSplits] = useState<number[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'drop' | 'declare' | null>(null);
  const [now, setNow] = useState(Date.now());
  const [dragging, setDragging] = useState<string | null>(null);

  useEffect(() => {
    setOrder(hand.map((card) => card.id));
    setSplits([]);
    setSelected((current) => (current && hand.some((card) => card.id === current) ? current : null));
  }, [hand.map((card) => card.id).join('|')]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  const orderedHand = useMemo(() => {
    const byId = new Map(hand.map((card) => [card.id, card]));
    return order.map((id) => byId.get(id)).filter((card): card is RummyCard => Boolean(card));
  }, [hand, order]);

  const kindById = useMemo(() => {
    const map = new Map<string, MeldKind>();
    if (!props.hintsOn) return map;
    for (const group of board.suggestedGroups || []) {
      for (const card of group.cards) map.set(card.id, group.kind);
    }
    return map;
  }, [board.suggestedGroups, props.hintsOn]);

  const seconds = board.turnDeadline ? Math.max(0, Math.ceil((board.turnDeadline - now) / 1000)) : null;
  const timerUrgent = seconds != null && seconds <= 10;
  const legal = new Set(board.legalActions || []);
  const myTurn = props.isMyTurn && board.phase === 'playing';
  const canDrawClosed = myTurn && legal.has('draw-closed');
  const canDrawOpen = myTurn && legal.has('draw-open');
  const canDiscard = myTurn && legal.has('discard') && Boolean(selected);
  const canDeclare = myTurn && Boolean(selected) && (board.declareCardIds || []).includes(selected || '');
  const canDrop = myTurn && legal.has('drop');
  const canNext = (board.legalActions || []).includes('next-deal');
  const formatName = formatTitle(board.format, board.poolLimit, board.dealCount);
  const people = new Map(props.people.map((person) => [person.userId, person]));

  const moveCard = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    const next = order.filter((id) => id !== sourceId);
    const index = next.indexOf(targetId);
    next.splice(index < 0 ? next.length : index, 0, sourceId);
    setOrder(next);
    setSplits([]);
    props.onReorder(next);
  };

  const stepCard = (direction: -1 | 1) => {
    if (!selected) return;
    const index = order.indexOf(selected);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= order.length) return;
    const next = [...order];
    const [card] = next.splice(index, 1);
    next.splice(target, 0, card);
    setOrder(next);
    setSplits([]);
    props.onReorder(next);
  };

  const splitGroup = () => {
    if (!selected) return;
    const index = order.indexOf(selected);
    if (index < 0 || index >= order.length - 1) return;
    setSplits((current) => (current.includes(index) ? current : [...current, index].sort((a, b) => a - b)));
  };

  const joinGroups = () => setSplits((current) => current.slice(0, -1));

  const selectCard = (id: string) => {
    if (!selected || selected === id) {
      setSelected((current) => (current === id ? null : id));
      return;
    }
    moveCard(selected, id);
    setSelected(id);
  };

  const finished = board.phase === 'finished';
  const between = board.phase === 'between';
  const hint = playHint(board, myTurn, between, selected, canDeclare);

  const primaryAction = canDeclare ? 'declare' : canDiscard ? 'discard' : canDrop && board.turnPhase === 'draw' ? 'drop' : null;

  return (
    <div className="rummy-table-shell rummy-play-stage">
      {!props.connected && (
        <p className="rummy-banner" role="status">
          Reconnecting to the table…
        </p>
      )}

      <header className="rummy-status-bar" aria-label="Game status">
        <div className={`rummy-stat ${myTurn ? 'is-active' : ''}`}>
          <p className="rummy-kicker">Turn</p>
          <strong>{between ? 'Between deals' : myTurn ? 'Your turn' : 'Waiting'}</strong>
          <span className="rummy-stat-detail">
            {between ? 'Review score' : board.turnPhase === 'draw' ? 'Draw a card' : 'Discard or declare'}
          </span>
        </div>
        <div className={`rummy-stat ${timerUrgent && myTurn ? 'is-urgent' : ''}`}>
          <p className="rummy-kicker">Clock</p>
          <strong aria-live="polite">{seconds == null ? '—' : `${seconds}s`}</strong>
        </div>
        <div className="rummy-stat">
          <p className="rummy-kicker">{formatName}{board.dealNumber ? ` · deal ${board.dealNumber}` : ''}</p>
          <strong>Wild {board.wildRank || '—'}</strong>
          {board.wildIndicator ? (
            <span className="rummy-stat-detail">
              Cut {suitSymbol(board.wildIndicator.suit)} {board.wildIndicator.rank}
            </span>
          ) : null}
        </div>
        <div className="rummy-stat">
          <p className="rummy-kicker">{board.format && board.format !== 'points' ? 'Your total' : 'Your deadwood'}</p>
          <strong>
            {board.format && board.format !== 'points'
              ? (board.totals?.[props.currentUserId] ?? 0)
              : (board.myDeadwood ?? '—')}
          </strong>
        </div>
        <div className="rummy-prefs">
          <button type="button" className="rummy-text-btn" onClick={props.onToggleSound} aria-pressed={props.soundOn}>
            Sound {props.soundOn ? 'on' : 'off'}
          </button>
          <button type="button" className="rummy-text-btn" onClick={props.onToggleHints} aria-pressed={props.hintsOn}>
            Hints {props.hintsOn ? 'on' : 'off'}
          </button>
        </div>
      </header>

      <div className="rummy-seats-strip" aria-label="Players">
        {board.seats.map((seat) => {
          const person = people.get(seat.playerId);
          const active = seat.seat === board.currentSeat && !finished && !between;
          const given = person?.username?.trim();
          const name =
            given && !/^bot(?:\s+\d+)?$/i.test(given)
              ? given
              : seat.isBot
                ? humanBotName(seat.playerId)
                : given || 'Player';
          const away = !person && !seat.isBot;
          const status = seat.eliminated
            ? 'Out'
            : seat.dropped
              ? `Dropped · ${seat.score ?? 0}`
              : away
                ? 'Offline'
                : `${seat.cardCount} cards`;
          const winnerSeat = finished ? board.winnerId === seat.playerId : board.dealWinnerId === seat.playerId;
          const isYou = seat.playerId === props.currentUserId;
          return (
            <article
              key={seat.playerId}
              className={`rummy-seat ${active ? 'is-turn' : ''} ${winnerSeat ? 'is-winner' : ''} ${seat.dropped || seat.eliminated ? 'is-out' : ''} ${away ? 'is-away' : ''} ${isYou ? 'is-you' : ''}`}
            >
              <div className="rummy-avatar" aria-hidden>
                {name.slice(0, 1).toUpperCase()}
              </div>
              <div className="rummy-seat-body">
                <p className="rummy-seat-name">
                  {name}
                  {isYou ? ' · You' : ''}
                  {seat.isDealer ? ' · Dealer' : ''}
                </p>
                <p className="rummy-seat-meta">
                  {status}
                  {board.format && board.format !== 'points' ? ` · total ${seat.total ?? 0}` : ''}
                </p>
              </div>
              {active ? <span className="rummy-turn-chip">Turn</span> : null}
              {board.botThinkingSeat === seat.seat ? <span className="rummy-thinking">Thinking</span> : null}
              {away ? <span className="rummy-thinking">Reconnecting</span> : null}
            </article>
          );
        })}
      </div>

      <section className="rummy-table-surface" aria-label="Table">
        <div className="rummy-pile-slot">
          <p className="rummy-pile-label">Wild card</p>
          <div className="rummy-pile rummy-pile-static">
            <RummyCardView
              card={board.wildIndicator}
              wild
              compact
              label={`Wild indicator ${board.wildIndicator?.rank || ''}`}
            />
          </div>
          <span className="rummy-pile-meta">
            {board.wildRank || '—'}
            {board.wildIndicator ? ` · ${suitSymbol(board.wildIndicator.suit)}` : ''}
          </span>
        </div>

        <div className="rummy-pile-slot">
          <p className="rummy-pile-label">Closed deck</p>
          <button
            type="button"
            className={`rummy-pile ${canDrawClosed ? 'is-drawable' : ''}`}
            disabled={!canDrawClosed}
            onClick={props.onDrawClosed}
            aria-label={`Draw from the closed deck, ${board.closedCount} cards`}
          >
            <RummyCardView faceDown label={`Closed deck, ${board.closedCount} cards. Draw.`} />
          </button>
          <span className="rummy-pile-meta">{board.closedCount} remaining</span>
        </div>

        <div className="rummy-pile-slot">
          <p className="rummy-pile-label">Open deck</p>
          <button
            type="button"
            className={`rummy-pile ${canDrawOpen ? 'is-drawable' : ''}`}
            disabled={!canDrawOpen}
            onClick={props.onDrawOpen}
            aria-label={
              board.openTop
                ? `Draw the open ${board.openTop.printedJoker ? 'joker' : `${board.openTop.rank} of ${board.openTop.suit}`}`
                : 'Open pile is empty'
            }
          >
            {board.openTop ? (
              <RummyCardView
                card={board.openTop}
                wild={board.openTop.rank === board.wildRank}
                label="Draw the open card"
              />
            ) : (
              <RummyCardView faceDown label="Open pile is empty" />
            )}
          </button>
          <span className="rummy-pile-meta">{board.openCount} in pile</span>
        </div>
      </section>

      <section className="rummy-hand-zone" aria-label="Your hand">
        <div className="rummy-hand-head">
          <h2 className="rummy-kicker">Your hand</h2>
          <span>{orderedHand.length} cards</span>
        </div>
        <div className="rummy-hand">
          {orderedHand.map((card, index) => (
            <RummyCardView
              key={card.id}
              card={card}
              wild={!card.printedJoker && card.rank === board.wildRank}
              kind={kindById.get(card.id) || 'loose'}
              selected={selected === card.id}
              breakAfter={splits.includes(index)}
              label={`${card.printedJoker ? 'Joker' : `${card.rank} ${card.suit}`}${selected && selected !== card.id ? '. Move the selected card here.' : selected === card.id ? '. Selected.' : '. Select.'}`}
              onClick={() => selectCard(card.id)}
              onDragStart={() => setDragging(card.id)}
              onDrop={() => {
                if (dragging) moveCard(dragging, card.id);
                setDragging(null);
              }}
            />
          ))}
        </div>
      </section>

      <div className="rummy-toolbar" role="toolbar" aria-label="Hand actions">
        <div className="rummy-toolbar-group rummy-toolbar-secondary">
          <button type="button" className="rummy-tool-btn" onClick={() => props.onSort('groups')}>
            Auto group
          </button>
          <button type="button" className="rummy-tool-btn" onClick={() => props.onSort('suit')}>
            Sort suit
          </button>
          <button type="button" className="rummy-tool-btn" disabled={!selected} onClick={() => stepCard(-1)}>
            Move left
          </button>
          <button type="button" className="rummy-tool-btn" disabled={!selected} onClick={() => stepCard(1)}>
            Move right
          </button>
          <button type="button" className="rummy-tool-btn" disabled={!selected} onClick={splitGroup}>
            New group
          </button>
          <button type="button" className="rummy-tool-btn" disabled={splits.length === 0} onClick={joinGroups}>
            Join
          </button>
        </div>
        <div className="rummy-toolbar-group rummy-toolbar-primary">
          <button
            type="button"
            className={`rummy-tool-btn is-primary ${primaryAction === 'discard' ? 'is-emphasis' : ''}`}
            disabled={!canDiscard}
            onClick={() => selected && props.onDiscard(selected)}
          >
            Discard
          </button>
          <button
            type="button"
            className={`rummy-tool-btn is-primary ${primaryAction === 'declare' ? 'is-emphasis' : ''}`}
            disabled={!canDeclare}
            onClick={() => setConfirm('declare')}
          >
            Declare
          </button>
          <button
            type="button"
            className={`rummy-tool-btn is-primary is-outline ${primaryAction === 'drop' ? 'is-emphasis' : ''}`}
            disabled={!canDrop}
            onClick={() => setConfirm('drop')}
          >
            Drop
          </button>
        </div>
      </div>

      <p className="rummy-hint rummy-play-hint" role="status">
        {hint}
      </p>

      {confirm && (
        <div className="rummy-modal" role="dialog" aria-modal="true" aria-labelledby="rummy-confirm-title">
          <div className="rummy-confirm-sheet">
            <h2 id="rummy-confirm-title">{confirm === 'drop' ? 'Drop this deal?' : 'Declare this hand?'}</h2>
            <p>
              {confirm === 'drop'
                ? 'A drop before your first completed turn scores 20. A later drop scores 40. Pool and Deals add that score to your total.'
                : 'A valid show needs two sequences, including one pure sequence. A wrong show scores 80. The server checks the hand itself.'}
            </p>
            <div className="rummy-confirm-actions">
              <button type="button" className="rummy-tool-btn is-outline" onClick={() => setConfirm(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="rummy-tool-btn is-primary is-emphasis"
                onClick={() => {
                  if (confirm === 'drop') props.onDrop();
                  else if (selected) props.onDeclare(selected);
                  setConfirm(null);
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {(between || finished) && (
        <RummyResultModal
          board={board}
          people={props.people}
          currentUserId={props.currentUserId}
          canNext={canNext}
          onExit={props.onExit}
          onPlayAgain={props.onPlayAgain}
          onNextDeal={props.onNextDeal}
        />
      )}
    </div>
  );
}
