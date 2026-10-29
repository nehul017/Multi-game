'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { humanBotName } from '../botName';
import type { RummyBoard, RummyReveal } from '../types';
import { formatTitle } from '../types';
import { RummyShow, RummyWinBurst } from './RummyShow';

interface SeatPerson {
  userId: string;
  username: string;
  avatar?: string;
}

interface RummyResultModalProps {
  board: RummyBoard;
  people: SeatPerson[];
  currentUserId: string;
  canNext: boolean;
  onExit: () => void;
  onPlayAgain: () => void;
  onNextDeal: () => void;
}

function resultCopy(reason: string | null, formatName: string): string {
  if (reason === 'declared') return `Valid 13-card show · ${formatName}`;
  if (reason === 'invalid-declaration') return 'Declaration rejected · declarer scores 80';
  if (reason === 'opponents-dropped') return 'Everyone else left the deal';
  if (reason === 'deck-exhausted') return 'Pack exhausted · remaining hands counted';
  return 'Deal complete';
}

function scoringHint(format: RummyBoard['format']): string | null {
  if (format === 'pool') return 'Pool Rummy: lower totals are better. Crossing the pool limit eliminates you.';
  if (format === 'deals') return 'Deals Rummy: lowest total across all deals wins the match.';
  return 'Points Rummy: lower deal points are better. A valid show scores 0 for the winner; others count unmatched card values.';
}

function displayName(
  playerId: string,
  people: Map<string, SeatPerson>,
  currentUserId: string,
  seatIndex?: number,
): string {
  const person = people.get(playerId);
  if (person?.username && !/^bot(?:\s+\d+)?$/i.test(person.username.trim())) return person.username;
  if (playerId.startsWith('bot:')) return humanBotName(playerId);
  return person?.username || 'Player';
}

function formatScore(row: RummyReveal, board: RummyBoard): string {
  if (board.format && board.format !== 'points') {
    return String(row.total ?? row.score);
  }
  const mult = (board.pointValue || 1) > 1 ? ` × ${board.pointValue}` : '';
  return `${row.score}${mult}`;
}

function winnerHeadline(
  finished: boolean,
  winnerId: string | null,
  currentUserId: string,
  people: Map<string, SeatPerson>,
): string {
  const activeWinner = winnerId;
  if (!activeWinner) return finished ? 'MATCH TIED' : 'DEAL TIED';
  if (activeWinner === currentUserId) return finished ? 'YOU WIN THE MATCH!' : 'YOU WIN!';
  const name = displayName(activeWinner, people, currentUserId).toUpperCase();
  return finished ? `${name} WINS THE MATCH!` : `${name} WINS!`;
}

export function RummyResultModal({
  board,
  people: peopleList,
  currentUserId,
  canNext,
  onExit,
  onPlayAgain,
  onNextDeal,
}: RummyResultModalProps) {
  const reduceMotion = useReducedMotion();
  const people = useMemo(() => new Map(peopleList.map((person) => [person.userId, person])), [peopleList]);
  const finished = board.phase === 'finished';
  const between = board.phase === 'between';
  const winnerId = finished ? board.winnerId : board.dealWinnerId;
  const iWon = winnerId === currentUserId;
  const wrongShow = board.winReason === 'invalid-declaration';
  const declared = board.winReason === 'declared' || wrongShow;
  const formatName = formatTitle(board.format, board.poolLimit, board.dealCount);

  const showPlayerId = declared
    ? board.lastEvent?.playerId || board.dealWinnerId || board.winnerId
    : board.dealWinnerId || board.winnerId;

  const showReveal = (board.revealed || []).find((row) => row.playerId === showPlayerId) || null;
  const showName = showReveal ? displayName(showReveal.playerId, people, currentUserId) : '';

  const revealed = board.revealed || [];
  const seatIndexByPlayer = useMemo(() => {
    const map = new Map<string, number>();
    board.seats.forEach((seat) => map.set(seat.playerId, seat.seat));
    return map;
  }, [board.seats]);

  const otherHands = revealed.filter((row) => row.playerId !== showPlayerId);
  const myHandRow = otherHands.find((row) => row.playerId === currentUserId) || null;
  const restHands = otherHands.filter((row) => row.playerId !== currentUserId);

  const defaultExpanded = useMemo(() => {
    const set = new Set<string>();
    if (myHandRow) set.add(myHandRow.playerId);
    return set;
  }, [myHandRow?.playerId]);

  const [expanded, setExpanded] = useState<Set<string>>(() => defaultExpanded);

  const togglePlayer = (playerId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(playerId)) next.delete(playerId);
      else next.add(playerId);
      return next;
    });
  };

  const winnerScore = showReveal ? formatScore(showReveal, board) : null;
  const hint = scoringHint(board.format);

  return (
    <div className="rummy-modal rummy-result-overlay" role="dialog" aria-modal="true" aria-labelledby="rummy-result-title">
      <motion.div
        className={`rummy-result-sheet ${iWon ? 'is-win' : ''} ${showReveal ? 'has-show' : ''}`}
        initial={reduceMotion ? false : { opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      >
        {iWon && <RummyWinBurst />}

        <header className="rummy-result-hero">
          <div className="rummy-result-hero-badge" aria-hidden>
            <Trophy strokeWidth={1.75} />
          </div>
          <div className="rummy-result-hero-copy">
            {declared && (
              <p className={`rummy-show-stamp ${wrongShow ? 'is-wrong' : ''}`}>{wrongShow ? 'Wrong show' : 'Valid show'}</p>
            )}
            <h2 id="rummy-result-title" className={iWon ? 'rummy-win-title' : undefined}>
              {winnerHeadline(finished, winnerId, currentUserId, people)}
            </h2>
            <p className="rummy-result-sub">{resultCopy(board.winReason, formatName)}</p>
            <div className="rummy-result-pills">
              <span className="rummy-result-pill">{formatName}</span>
              {board.dealNumber ? <span className="rummy-result-pill">Deal {board.dealNumber}</span> : null}
              {winnerScore != null && board.winReason === 'declared' ? (
                <span className="rummy-result-pill is-gold">{winnerScore} pts this deal</span>
              ) : null}
            </div>
          </div>
          {showReveal && (
            <div className="rummy-result-hero-avatar" aria-hidden>
              {displayName(showReveal.playerId, people, currentUserId, seatIndexByPlayer.get(showReveal.playerId))
                .slice(0, 1)
                .toUpperCase()}
            </div>
          )}
        </header>

        <div className="rummy-result-body">
          {hint ? <p className="rummy-result-scoring-hint">{hint}</p> : null}

          {(board.declarationNotes || []).length > 0 && (
            <ul className="rummy-notes rummy-result-notes">
              {board.declarationNotes?.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}

          <section className="rummy-result-scoreboard" aria-label="Deal scores">
            <h3>Scores</h3>
            <table>
              <thead>
                <tr>
                  <th scope="col">Player</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="is-num">
                    {board.format && board.format !== 'points' ? 'Total' : 'Points'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {revealed.map((row) => {
                  const isWinner = row.playerId === winnerId;
                  const seat = seatIndexByPlayer.get(row.playerId);
                  const name = displayName(row.playerId, people, currentUserId, seat);
                  const you = row.playerId === currentUserId;
                  let status = 'Player';
                  if (isWinner) status = 'Winner';
                  else if (row.dropped) status = 'Dropped';

                  return (
                    <tr key={row.playerId} className={isWinner ? 'is-winner' : you ? 'is-you' : ''}>
                      <td>
                        <span className="rummy-result-row-id">
                          <span className="rummy-result-mini-avatar" aria-hidden>
                            {name.slice(0, 1).toUpperCase()}
                          </span>
                          <span>
                            {name}
                            {you ? ' · You' : ''}
                          </span>
                          {isWinner ? <Trophy className="rummy-result-trophy" aria-label="Winner" /> : null}
                        </span>
                      </td>
                      <td>{status}</td>
                      <td className="is-num">
                        <strong>{formatScore(row, board)}</strong>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {showReveal && (
            <section className="rummy-result-winning-hand" aria-label="Winning hand">
              <h3>Winning hand · {showName}</h3>
              <RummyShow reveal={showReveal} wildRank={board.wildRank} playerName={showName} />
            </section>
          )}

          {(myHandRow || restHands.length > 0) && (
            <section className="rummy-result-hands" aria-label="Hand details">
              <h3>Hand details</h3>

              {myHandRow && (
                <article className="rummy-result-hand-panel is-open">
                  <div className="rummy-result-hand-head">
                    <span>
                      Your hand
                      {myHandRow.dropped ? ' · dropped' : ''}
                    </span>
                    <strong>{formatScore(myHandRow, board)} pts</strong>
                  </div>
                  {myHandRow.ungrouped.length > 0 && (
                    <p className="rummy-result-deadwood-note">
                      Unmatched cards ({myHandRow.ungrouped.length}) contribute to your deal score.
                    </p>
                  )}
                  <RummyShow reveal={myHandRow} wildRank={board.wildRank} playerName="You" compact delayFrom={0} />
                </article>
              )}

              {restHands.map((row, index) => {
                const seat = seatIndexByPlayer.get(row.playerId);
                const name = displayName(row.playerId, people, currentUserId, seat);
                const open = expanded.has(row.playerId);
                const panelId = `rummy-hand-${row.playerId}`;
                return (
                  <article key={row.playerId} className={`rummy-result-hand-panel ${open ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="rummy-result-hand-toggle"
                      aria-expanded={open}
                      aria-controls={panelId}
                      onClick={() => togglePlayer(row.playerId)}
                    >
                      <span>
                        {name}
                        {row.dropped ? ' · dropped' : ''}
                      </span>
                      <span className="rummy-result-hand-toggle-meta">
                        <strong>{formatScore(row, board)}</strong>
                        <ChevronDown aria-hidden className={open ? 'is-open' : ''} />
                      </span>
                    </button>
                    {open && (
                      <div id={panelId} className="rummy-result-hand-body">
                        {row.ungrouped.length > 0 ? (
                          <p className="rummy-result-deadwood-note">
                            Unmatched cards ({row.ungrouped.length})
                            {board.format === 'points' || !board.format ? ' · deadwood' : ''}
                          </p>
                        ) : null}
                        <RummyShow
                          reveal={row}
                          wildRank={board.wildRank}
                          playerName={name}
                          compact
                          delayFrom={index * 3}
                        />
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </div>

        <footer className="rummy-result-footer">
          <p className="rummy-result-status">
            {between ? 'Totals carry into the next deal.' : 'Result saved with this match.'}
          </p>
          <div className="rummy-result-actions">
            <button type="button" className="rummy-result-btn is-primary" onClick={between ? onNextDeal : onPlayAgain} disabled={between && !canNext}>
              {between ? 'Next deal' : 'Play again'}
            </button>
            <button type="button" className="rummy-result-btn is-secondary" onClick={onExit}>
              Back to lobby
            </button>
          </div>
        </footer>
      </motion.div>
    </div>
  );
}
