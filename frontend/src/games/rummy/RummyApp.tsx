'use client';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { Button } from '@/components/ui/Button';
import { SOCKET_EVENTS } from '@/constants/socket';
import { useGameClient } from '@/games/sdk';
import { toId } from '@/lib/id';
import { useGameSocket } from '@/socket/hooks';
import { useAuthStore } from '@/store/auth.store';
import { useGameStore } from '@/store/game.store';
import { useSocketStore } from '@/store/socket.store';
import { RummyHub } from './components/RummyHub';
import { RummyTable } from './components/RummyTable';
import { formatTitle, readRummyBoard, type BotDifficulty, type RummyFormat } from './types';
import { useRummySounds } from './useRummySounds';

interface RummyAppProps {
  variant: 'hub' | 'play';
}

export function RummyApp({ variant }: RummyAppProps) {
  if (variant === 'hub') return <RummyHub />;
  return (
    <AuthGuard>
      <RummyPlay />
    </AuthGuard>
  );
}

function RummyPlay() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomParam = searchParams.get('room');
  const mode = searchParams.get('mode') || (roomParam ? 'private' : 'match');
  const difficulty = (searchParams.get('difficulty') || 'medium') as BotDifficulty;
  const format = (searchParams.get('format') || 'points') as RummyFormat;
  const poolLimit = Number(searchParams.get('pool') || 101);
  const dealCount = Number(searchParams.get('deals') || 2);
  const pointValue = Number(searchParams.get('pointValue') || 1);
  const seats = Number(searchParams.get('seats') || 2);
  const tableSettings = { format, poolLimit, dealCount, pointValue, seatCount: seats, botDifficulty: difficulty };
  const create = searchParams.get('create') === '1';
  const { user } = useAuthStore();
  const { gameState, players, countdown, isMatchmaking, currentRoom } = useGameStore();
  const { joinRoom, leaveRoom, makeMove, surrender, startMatchmaking, cancelMatchmaking, fillBot, createRoom, ready, isGameConnected } =
    useGameSocket();
  const gameOn = useSocketStore((state) => state.gameOn);
  const gameOff = useSocketStore((state) => state.gameOff);
  useGameClient('rummy', roomParam || undefined);
  const sounds = useRummySounds();
  const started = useRef(false);
  const myId = toId(user?.id);
  const roomId = currentRoom?.id || roomParam || '';
  const board = readRummyBoard(gameState?.board);
  const gameStatus = gameState?.status || 'waiting';

  useEffect(() => {
    const onError = (data: unknown) => {
      const payload = data as { message?: string; code?: string };
      if (payload.code === 'INVALID_ACTION' && payload.message) {
        sounds.play('error');
        toast.error(payload.message);
      }
    };
    gameOn(SOCKET_EVENTS.GAME.ERROR, onError);
    gameOn('error', onError);
    return () => {
      gameOff(SOCKET_EVENTS.GAME.ERROR, onError);
      gameOff('error', onError);
    };
  }, [gameOff, gameOn, sounds]);

  useEffect(() => {
    if (!isGameConnected || started.current) return;
    started.current = true;
    if (roomParam) {
      joinRoom(roomParam);
      return;
    }
    if (mode === 'private' && create) {
      createRoom('rummy', { mode: 'private', format, poolLimit, dealCount, pointValue, seatCount: seats, botDifficulty: difficulty });
      return;
    }
    startMatchmaking('rummy', { mode, format, poolLimit, dealCount, pointValue, seatCount: seats, botDifficulty: difficulty });
  }, [create, createRoom, dealCount, difficulty, format, isGameConnected, joinRoom, mode, pointValue, poolLimit, roomParam, seats, startMatchmaking]);

  useEffect(() => {
    if (mode !== 'bots' || !isGameConnected) return;
    const target = roomId || (typeof window !== 'undefined' ? sessionStorage.getItem('activeGameRoom') : null);
    if (!target || players.length >= seats) return;
    const timer = window.setTimeout(() => fillBot(target), 400);
    return () => window.clearTimeout(timer);
  }, [fillBot, isGameConnected, mode, players.length, roomId, seats]);

  useEffect(() => {
    return () => {
      const active = useGameStore.getState().currentRoom?.id;
      if (active) leaveRoom(active);
      else cancelMatchmaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = useCallback(
    (action: string, moveData: Record<string, unknown> = {}) => {
      const id = roomId || useGameStore.getState().currentRoom?.id;
      if (!id) return;
      makeMove({ roomId: id, action, moveData: { action, ...moveData } });
    },
    [makeMove, roomId]
  );

  const isMyTurn = useMemo(() => {
    if (!board || board.phase !== 'playing' || !myId) return false;
    return board.seats[board.currentSeat]?.playerId === myId;
  }, [board, myId]);

  const previousTurn = useRef<string | null>(null);
  const announced = useRef<string | null>(null);
  useEffect(() => {
    const current = board?.seats[board.currentSeat]?.playerId || null;
    if (current && current !== previousTurn.current) {
      if (previousTurn.current && current === myId) sounds.play('turn');
      previousTurn.current = current;
    }
  }, [board, myId, sounds]);

  useEffect(() => {
    if (!board || (board.phase !== 'between' && board.phase !== 'finished')) return;
    const winnerId = board.phase === 'finished' ? board.winnerId : board.dealWinnerId;
    const key = `${board.dealNumber ?? 0}-${board.phase}-${winnerId || 'tie'}`;
    if (announced.current === key) return;
    announced.current = key;
    if (winnerId && winnerId === myId) sounds.play('win');
    else if (board.winReason === 'invalid-declaration' && board.lastEvent?.playerId === myId) sounds.play('error');
  }, [board, myId, sounds]);

  const waiting = !board || (gameStatus !== 'playing' && gameStatus !== 'finished' && board.phase !== 'playing' && board.phase !== 'finished');
  const showTable = Boolean(board && (board.phase === 'playing' || board.phase === 'between' || board.phase === 'finished' || gameStatus === 'playing'));

  return (
    <div className={`rummy-root ${showTable ? 'is-live' : ''}`}>
      <div className="rummy-ambience" aria-hidden />
      <nav className={`rummy-nav ${showTable ? 'is-play' : ''}`}>
        <div className="rummy-nav-start">
          <Link href="/games/rummy" className="rummy-nav-back">
            <ArrowLeft className="w-4 h-4" aria-hidden />
            Lobby
          </Link>
        </div>
        <div className="rummy-nav-center">
          <h1 className="rummy-nav-brand">{formatTitle(format, poolLimit, dealCount)} Rummy</h1>
        </div>
        <div className="rummy-nav-end">
          {roomId ? (
            <button
              type="button"
              className="rummy-room-code"
              title="Copy room code"
              onClick={() => {
                void navigator.clipboard.writeText(roomId).then(() => toast.success('Room code copied'));
              }}
            >
              <span className="rummy-kicker">Room</span>
              <code>{roomId}</code>
            </button>
          ) : null}
          {waiting && mode === 'private' ? <span className="rummy-nav-hint">Share the room code to invite</span> : null}
        </div>
      </nav>

      {gameStatus === 'countdown' && countdown !== null && (
        <div className="rummy-countdown" aria-live="assertive">{countdown || 'Deal'}</div>
      )}

      {!showTable ? (
        <section className="rummy-wait" role="status">
          <h1>{!isGameConnected ? 'Connecting' : isMatchmaking ? 'Finding a table' : 'Waiting for players'}</h1>
          <p>
            {players.length} seated
            {mode === 'private' ? `. Ready when at least two players are set.` : ''}
          </p>
          <ul>
            {players.map((player) => (
              <li key={toId(player.userId)}>
                {player.username} {player.isReady ? '· ready' : ''}
              </li>
            ))}
          </ul>
          <div className="rummy-actions">
            {mode === 'private' && roomId && (
              <Button type="button" onClick={() => ready(roomId)}>
                Ready
              </Button>
            )}
            {roomId && players.length < seats && (
              <Button type="button" variant="secondary" onClick={() => fillBot(roomId)}>
                Fill with bots
              </Button>
            )}
            {mode === 'match' && (
              <Button type="button" variant="secondary" onClick={() => fillBot(roomId || undefined)}>
                Play with a bot
              </Button>
            )}
          </div>
        </section>
      ) : board ? (
        <RummyTable
          board={board}
          people={players.map((player) => ({
            userId: toId(player.userId),
            username: player.username,
            avatar: player.avatar,
          }))}
          currentUserId={myId}
          isMyTurn={isMyTurn}
          connected={isGameConnected}
          soundOn={sounds.enabled}
          hintsOn={sounds.hints}
          onToggleSound={sounds.toggle}
          onToggleHints={sounds.toggleHints}
          onDrawClosed={() => {
            sounds.play('draw');
            send('draw-closed');
          }}
          onDrawOpen={() => {
            sounds.play('draw');
            send('draw-open');
          }}
          onDiscard={(cardId) => {
            sounds.play('discard');
            send('discard', { cardId });
          }}
          onDeclare={(cardId) => send('declare', { cardId })}
          onDrop={() => send('drop')}
          onSort={(sortMode) => send('sort', { mode: sortMode })}
          onReorder={(cardIds) => send('reorder', { cardIds })}
          onNextDeal={() => send('next-deal')}
          onPlayAgain={() => startMatchmaking('rummy', { mode: 'bots', ...tableSettings })}
          onExit={() => {
            if (roomId && board.phase !== 'finished') surrender(roomId);
            router.push('/games/rummy');
          }}
        />
      ) : null}
    </div>
  );
}
