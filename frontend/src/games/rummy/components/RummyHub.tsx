'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Bot, Lock, Settings, Users } from 'lucide-react';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { Avatar } from '@/components/ui/Avatar';
import { useLeaderboard, useWallet } from '@/hooks';
import { userService } from '@/services/user.service';
import { useAuthStore } from '@/store/auth.store';
import type { LeaderboardEntry, Match } from '@/types';
import type { BotDifficulty, RummyFormat } from '../types';
import { formatTitle } from '../types';
import { useRummySounds } from '../useRummySounds';

export function RummyHub() {
  return (
    <AuthGuard>
      <RummyHubInner />
    </AuthGuard>
  );
}

const asList = <T,>(payload: unknown): T[] => {
  const root = payload && typeof payload === 'object' && 'data' in payload ? (payload as { data: unknown }).data : payload;
  if (Array.isArray(root)) return root as T[];
  if (root && typeof root === 'object' && Array.isArray((root as { data?: unknown }).data)) {
    return (root as { data: T[] }).data;
  }
  return [];
};

function RummyHubInner() {
  const router = useRouter();
  const { user } = useAuthStore();
  const wallet = useWallet();
  const sounds = useRummySounds();
  const [format, setFormat] = useState<RummyFormat>('points');
  const [poolLimit, setPoolLimit] = useState<101 | 201>(101);
  const [dealCount, setDealCount] = useState(2);
  const [pointValue, setPointValue] = useState(1);
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [seats, setSeats] = useState(2);
  const [code, setCode] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);

  const history = useQuery({
    queryKey: ['rummy-history', user?.id],
    enabled: Boolean(user?.id),
    queryFn: () => userService.getMatchHistory(user?.id, 1, 8),
    retry: 0,
  });
  const leaderboard = useLeaderboard('all', 'rummy', 1);

  const coins = wallet.data?.data?.coins ?? user?.coins ?? 0;
  const played = user?.gamesPlayed ?? 0;
  const wins = user?.wins ?? 0;
  const matches = useMemo(
    () => asList<Match>(history.data).filter((match) => match.gameSlug === 'rummy' || /rummy/i.test(match.gameName || '')),
    [history.data]
  );
  const ranks = asList<LeaderboardEntry & { user?: { username?: string; _id?: string } }>(leaderboard.data);

  const play = (mode: 'bots' | 'match' | 'private', extra?: Record<string, string>) => {
    const params = new URLSearchParams({
      mode,
      difficulty,
      seats: String(seats),
      format,
      pool: String(poolLimit),
      deals: String(dealCount),
      pointValue: String(pointValue),
      ...extra,
    });
    router.push(`/games/rummy/play?${params.toString()}`);
  };

  return (
    <div className="rummy-root rummy-lobby">
      <div className="rummy-ambience" aria-hidden />
      <nav className="rummy-nav">
        <Link href="/games" className="rummy-nav-back">
          <ArrowLeft className="w-4 h-4" />
          Games
        </Link>
        <p className="rummy-nav-brand">Rummy Table</p>
        <button type="button" className="rummy-text-btn" onClick={() => setSettingsOpen((open) => !open)} aria-expanded={settingsOpen} aria-label="Settings">
          <Settings className="w-4 h-4" />
        </button>
      </nav>

      <div className="rummy-lobby-wrap">
        <header className="rummy-profile">
          <Link href="/profile" className="rummy-profile-id">
            <Avatar src={user?.avatar} name={user?.username || 'Player'} size="md" />
            <span>
              <strong>{user?.username || 'Player'}</strong>
              <small>{played === 0 ? 'No games yet' : `${wins} wins · ${played} played`}</small>
            </span>
          </Link>
          <p className="rummy-coins">
            <span>Coins</span>
            <strong>{wallet.isLoading ? '…' : coins.toLocaleString()}</strong>
          </p>
        </header>

        {settingsOpen && (
          <section className="rummy-settings" aria-label="Settings">
            <button type="button" aria-pressed={sounds.enabled} onClick={sounds.toggle}>Sound {sounds.enabled ? 'on' : 'off'}</button>
            <button type="button" aria-pressed={sounds.music} onClick={sounds.toggleMusic}>Music {sounds.music ? 'on' : 'off'}</button>
            <button type="button" aria-pressed={sounds.hints} onClick={sounds.toggleHints}>Meld hints {sounds.hints ? 'on' : 'off'}</button>
          </section>
        )}

        <section className="rummy-play-card">
          <p className="rummy-kicker">{formatTitle(format, poolLimit, dealCount)}</p>
          <h1>Play now</h1>
          <p>13 cards. Two sequences, and one of them pure. Practice starts immediately.</p>
          <button type="button" className="rummy-play" onClick={() => play('bots')}>
            <Bot className="w-5 h-5" />
            Play now
          </button>
        </section>

        <div className="rummy-formats" role="tablist" aria-label="Rummy formats">
          {([
            ['points', 'Points', 'One deal'],
            ['pool', 'Pool', '101 or 201'],
            ['deals', 'Deals', 'Best total'],
          ] as const).map(([id, label, detail]) => (
            <button key={id} type="button" role="tab" aria-selected={format === id} className={format === id ? 'is-on' : ''} onClick={() => setFormat(id)}>
              <strong>{label}</strong>
              <span>{detail}</span>
            </button>
          ))}
        </div>

        {format === 'points' && (
          <div className="rummy-pick" role="group" aria-label="Point value">
            <span>Point value</span>
            {[1, 5, 10].map((value) => (
              <button key={value} type="button" className={pointValue === value ? 'is-on' : ''} onClick={() => setPointValue(value)}>
                {value}
              </button>
            ))}
          </div>
        )}
        {format === 'pool' && (
          <div className="rummy-pick" role="group" aria-label="Pool limit">
            <span>Elimination</span>
            {[101, 201].map((value) => (
              <button key={value} type="button" className={poolLimit === value ? 'is-on' : ''} onClick={() => setPoolLimit(value as 101 | 201)}>
                {value}
              </button>
            ))}
          </div>
        )}
        {format === 'deals' && (
          <div className="rummy-pick" role="group" aria-label="Number of deals">
            <span>Deals</span>
            {[2, 3, 6].map((value) => (
              <button key={value} type="button" className={dealCount === value ? 'is-on' : ''} onClick={() => setDealCount(value)}>
                {value}
              </button>
            ))}
          </div>
        )}

        <div className="rummy-pick" role="group" aria-label="Players">
          <span>Players</span>
          {[2, 3, 4, 5, 6].map((count) => (
            <button key={count} type="button" className={seats === count ? 'is-on' : ''} onClick={() => setSeats(count)}>
              {count}
            </button>
          ))}
        </div>
        <div className="rummy-pick" role="group" aria-label="Bot strength">
          <span>Bots</span>
          {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((level) => (
            <button key={level} type="button" className={difficulty === level ? 'is-on' : ''} onClick={() => setDifficulty(level)}>
              {level}
            </button>
          ))}
        </div>

        <div className="rummy-mode-list">
          <button type="button" className="rummy-mode" onClick={() => play('match')}>
            <Users className="w-5 h-5" />
            <strong>Find a match</strong>
            <span>Public {formatTitle(format, poolLimit, dealCount).toLowerCase()} table. Empty seats fill with bots.</span>
          </button>
          <button type="button" className="rummy-mode" onClick={() => play('private', { create: '1' })}>
            <Lock className="w-5 h-5" />
            <strong>Private table</strong>
            <span>Create a room and share the code.</span>
          </button>
          <form
            className="rummy-join"
            onSubmit={(event) => {
              event.preventDefault();
              const room = code.trim();
              if (!room) return;
              router.push(`/games/rummy/play?room=${encodeURIComponent(room)}`);
            }}
          >
            <label htmlFor="rummy-code">Join private table</label>
            <div>
              <input id="rummy-code" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Room code" autoComplete="off" />
              <button type="submit">Join</button>
            </div>
          </form>
        </div>

        <section className="rummy-panels">
          <article>
            <h2>Recent matches</h2>
            {history.isLoading && <p className="rummy-hint">Loading matches…</p>}
            {history.isError && <p className="rummy-hint">Couldn’t load recent matches.</p>}
            {!history.isLoading && !history.isError && matches.length === 0 && <p className="rummy-hint">No rummy matches yet.</p>}
            <ul>
              {matches.slice(0, 4).map((match) => (
                <li key={match.id}>
                  <span>{match.status === 'finished' ? 'Finished' : match.status}</span>
                  <strong>{match.players?.length || 0} players</strong>
                </li>
              ))}
            </ul>
          </article>
          <article>
            <h2>Leaderboard</h2>
            {leaderboard.isLoading && <p className="rummy-hint">Loading ranks…</p>}
            {leaderboard.isError && <p className="rummy-hint">Couldn’t load the leaderboard.</p>}
            {!leaderboard.isLoading && !leaderboard.isError && ranks.length === 0 && <p className="rummy-hint">No ranked players yet.</p>}
            <ol>
              {ranks.slice(0, 5).map((row) => (
                <li key={row.userId || row.user?._id || row.username}>
                  <span>{row.rank}. {row.username || row.user?.username || 'Player'}</span>
                  <strong>{row.elo}</strong>
                </li>
              ))}
            </ol>
          </article>
        </section>

        <section className="rummy-rules-card">
          <h2>How a show works</h2>
          <ul>
            <li>Pure sequence: one suit, in order, no joker standing in.</li>
            <li>A second sequence may use the wild card or a printed joker.</li>
            <li>Sets are three or four cards of one rank.</li>
            <li>First drop 20 · later drop 40 · wrong show 80.</li>
            <li>Pool eliminates at the limit. Deals ranks the lowest total.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
