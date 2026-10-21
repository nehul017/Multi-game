'use client';

import { useEffect, useMemo, useState } from 'react';
import { RummyCardView } from '../RummyCardView';
import type { MeldKind, RummyBoard, RummyCard } from '../types';
import { formatTitle, suitSymbol } from '../types';
import { RummyShow, RummyWinBurst } from './RummyShow';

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
  const legal = new Set(board.legalActions || []);
  const myTurn = props.isMyTurn && board.phase === 'playing';
  const canDrawClosed = myTurn && legal.has('draw-closed');
  const canDrawOpen = myTurn && legal.has('draw-open');
  const canDiscard = myTurn && legal.has('discard') && Boolean(selected);
  const canDeclare = myTurn && Boolean(selected) && (board.declareCardIds || []).includes(selected || '');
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
  const iWon = (finished ? board.winnerId : board.dealWinnerId) === props.currentUserId;
  const wrongShow = board.winReason === 'invalid-declaration';
  const declared = board.winReason === 'declared' || wrongShow;
  const showPlayerId = declared
    ? board.lastEvent?.playerId || board.dealWinnerId || board.winnerId
    : board.dealWinnerId || board.winnerId;
  const showReveal = (board.revealed || []).find((row) => row.playerId === showPlayerId) || null;
  const showName = showReveal
    ? people.get(showReveal.playerId)?.username || (showReveal.playerId.startsWith('bot:') ? 'Bot' : 'Player')
    : '';

  return (
    <div className="rummy-table-shell">
      {!props.connected && (
        <p className="rummy-banner" role="status">Reconnecting to the table…</p>
      )}
      <header className="rummy-hud">
        <div>
          <p className="rummy-kicker">{formatName}{board.dealNumber ? ` · deal ${board.dealNumber}` : ''}</p>
          <strong>Wild {board.wildRank || '—'}</strong>
        </div>
        <div>
          <p className="rummy-kicker">{between ? 'Between deals' : myTurn ? 'Your turn' : 'Waiting'}</p>
          <strong>{between ? 'Review the score' : board.turnPhase === 'draw' ? 'Draw a card' : 'Discard or declare'}</strong>
        </div>
        <div>
          <p className="rummy-kicker">Clock</p>
          <strong aria-live="polite">{seconds == null ? '—' : `${seconds}s`}</strong>
        </div>
        <div>
          <p className="rummy-kicker">{board.format && board.format !== 'points' ? 'Your total' : 'Your deadwood'}</p>
          <strong>{board.format && board.format !== 'points' ? (board.totals?.[props.currentUserId] ?? 0) : (board.myDeadwood ?? '—')}</strong>
        </div>
        <button type="button" className="rummy-text-btn" onClick={props.onToggleSound} aria-pressed={props.soundOn}>
          Sound {props.soundOn ? 'on' : 'off'}
        </button>
        <button type="button" className="rummy-text-btn" onClick={props.onToggleHints} aria-pressed={props.hintsOn}>
          Hints {props.hintsOn ? 'on' : 'off'}
        </button>
      </header>

      <div className="rummy-seats" aria-label="Players">
        {board.seats.map((seat) => {
          const person = people.get(seat.playerId);
          const active = seat.seat === board.currentSeat && !finished && !between;
          const name = person?.username || (seat.isBot ? `Bot ${seat.seat + 1}` : 'Player');
          const away = !person && !seat.isBot;
          const status = seat.eliminated
            ? 'Out of the match'
            : seat.dropped
              ? `Dropped · ${seat.score ?? 0}`
              : away
                ? 'Reconnecting'
                : `${seat.cardCount} cards`;
          const winnerSeat = finished ? board.winnerId === seat.playerId : board.dealWinnerId === seat.playerId;
          return (
            <article key={seat.playerId} className={`rummy-seat ${active ? 'is-turn' : ''} ${winnerSeat ? 'is-winner' : ''} ${seat.dropped || seat.eliminated ? 'is-out' : ''} ${away ? 'is-away' : ''}`}>
              <div className="rummy-avatar" aria-hidden>{name.slice(0, 1).toUpperCase()}</div>
              <div>
                <p>{name}{seat.playerId === props.currentUserId ? ' · you' : ''}{seat.isDealer ? ' · dealer' : ''}</p>
                <p>{status}{board.format && board.format !== 'points' ? ` · total ${seat.total ?? 0}` : ''}</p>
              </div>
              {board.botThinkingSeat === seat.seat && <span className="rummy-thinking">Thinking</span>}
              {away && <span className="rummy-thinking">Offline</span>}
            </article>
          );
        })}
      </div>

      <section className="rummy-felt" aria-label="Table">
        <div className="rummy-pile">
          <RummyCardView card={board.wildIndicator} wild compact label={`Wild indicator ${board.wildIndicator?.rank || ''}`} />
          <span>Cut {board.wildRank}{board.wildIndicator ? ` ${suitSymbol(board.wildIndicator.suit)}` : ''}</span>
        </div>
        <button type="button" className="rummy-pile" disabled={!canDrawClosed} onClick={props.onDrawClosed} aria-label={`Draw from the closed deck, ${board.closedCount} cards`}>
          <RummyCardView faceDown label={`Closed deck, ${board.closedCount} cards. Draw.`} />
          <span>Closed · {board.closedCount}</span>
        </button>
        <button type="button" className="rummy-pile" disabled={!canDrawOpen} onClick={props.onDrawOpen} aria-label={board.openTop ? `Draw the open ${board.openTop.printedJoker ? 'joker' : `${board.openTop.rank} of ${board.openTop.suit}`}` : 'Open pile is empty'}>
          {board.openTop ? (
            <RummyCardView card={board.openTop} wild={board.openTop.rank === board.wildRank} label="Draw the open card" />
          ) : (
            <RummyCardView faceDown label="Open pile is empty" />
          )}
          <span>Open · {board.openCount}</span>
        </button>
      </section>

      <section className="rummy-hand" aria-label="Your hand">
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
      </section>

      <div className="rummy-actions">
        <button type="button" onClick={() => props.onSort('groups')}>Auto group</button>
        <button type="button" onClick={() => props.onSort('suit')}>Sort suit</button>
        <button type="button" disabled={!selected} onClick={() => stepCard(-1)}>Move left</button>
        <button type="button" disabled={!selected} onClick={() => stepCard(1)}>Move right</button>
        <button type="button" disabled={!selected} onClick={splitGroup}>New group</button>
        <button type="button" disabled={splits.length === 0} onClick={joinGroups}>Join</button>
        <button type="button" disabled={!canDiscard} onClick={() => selected && props.onDiscard(selected)}>Discard</button>
        <button type="button" disabled={!canDeclare} onClick={() => setConfirm('declare')}>Declare</button>
        <button type="button" disabled={!myTurn || !legal.has('drop')} onClick={() => setConfirm('drop')}>Drop</button>
      </div>
      <p className="rummy-hint">
        {between
          ? 'This deal is scored. The next deal starts when you continue, or when the clock runs out.'
          : myTurn
          ? board.turnPhase === 'draw'
            ? 'Tap the closed deck or the open card. You can also drop before drawing.'
            : 'Tap a card, then Discard. Declare only when the other 13 cards are a valid show.'
          : 'Tap a card, then tap another card to move it. Drag works too.'}
      </p>

      {confirm && (
        <div className="rummy-modal" role="dialog" aria-modal="true" aria-labelledby="rummy-confirm-title">
          <div>
            <h2 id="rummy-confirm-title">{confirm === 'drop' ? 'Drop this deal?' : 'Declare this hand?'}</h2>
            <p>
              {confirm === 'drop'
                ? 'A drop before your first completed turn scores 20. A later drop scores 40. Pool and Deals add that score to your total.'
                : 'A valid show needs two sequences, including one pure sequence. A wrong show scores 80. The server checks the hand itself.'}
            </p>
            <div>
              <button type="button" onClick={() => setConfirm(null)}>Cancel</button>
              <button
                type="button"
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
        <div className="rummy-modal" role="dialog" aria-modal="true" aria-labelledby="rummy-result-title">
          <div className={`rummy-result ${iWon ? 'is-win' : ''} ${showReveal ? 'is-show' : ''}`}>
            {iWon && <RummyWinBurst />}
            {declared && (
              <p className={`rummy-show-stamp ${wrongShow ? 'is-wrong' : ''}`}>{wrongShow ? 'Wrong show' : 'Show'}</p>
            )}
            <h2 id="rummy-result-title" className={iWon ? 'rummy-win-title' : undefined}>
              {finished
                ? board.winnerId
                  ? board.winnerId === props.currentUserId
                    ? 'You won the match'
                    : `${people.get(board.winnerId)?.username || 'Opponent'} won the match`
                  : 'The match is a tie'
                : board.dealWinnerId
                  ? board.dealWinnerId === props.currentUserId
                    ? 'You won this deal'
                    : `${people.get(board.dealWinnerId)?.username || 'Opponent'} won this deal`
                  : 'This deal is a tie'}
            </h2>
            <p>{resultCopy(board.winReason, formatName)}</p>
            {showReveal && (
              <RummyShow
                reveal={showReveal}
                wildRank={board.wildRank}
                playerName={showName}
              />
            )}
            {(board.declarationNotes || []).length > 0 && (
              <ul className="rummy-notes">
                {board.declarationNotes?.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            )}
            <ul>
              {(board.revealed || []).map((row, index) => {
                const winner = row.playerId === (finished ? board.winnerId : board.dealWinnerId);
                const name = people.get(row.playerId)?.username || (row.playerId.startsWith('bot:') ? 'Bot' : 'Player');
                const label = row.playerId === props.currentUserId ? `${name} · you` : name;
                const opponent = row.playerId !== showReveal?.playerId;
                return (
                  <li key={row.playerId} className={`${winner ? 'is-winner' : ''} ${opponent ? 'is-opponent' : ''}`}>
                    <span className="rummy-result-player">
                      <span>{label}{row.dropped ? ' · dropped' : ''}</span>
                      <strong>
                        {board.format && board.format !== 'points'
                          ? (row.total ?? row.score)
                          : `${row.score}${(board.pointValue || 1) > 1 ? ` × ${board.pointValue}` : ''}`}
                      </strong>
                    </span>
                    {opponent && (
                      <RummyShow
                        reveal={row}
                        wildRank={board.wildRank}
                        playerName={label}
                        compact
                        delayFrom={13 + index * 4}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
            <p className="rummy-hint">
              {between ? 'Totals carry into the next deal.' : 'The result is saved with this match.'}
            </p>
            <div>
              <button type="button" onClick={props.onExit}>Lobby</button>
              {between ? (
                <button type="button" disabled={!canNext} onClick={props.onNextDeal}>Next deal</button>
              ) : (
                <button type="button" onClick={props.onPlayAgain}>Play again</button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const resultCopy = (reason: string | null, formatName: string): string => {
  if (reason === 'declared') return `A valid 13-card show in ${formatName}. The winner scores 0 for this deal.`;
  if (reason === 'invalid-declaration') return 'The declaration was rejected. The declarer scores 80.';
  if (reason === 'opponents-dropped') return 'Everyone else left the deal.';
  if (reason === 'deck-exhausted') return 'The pack could not be rebuilt, so remaining hands were counted.';
  return 'The deal is complete.';
};
