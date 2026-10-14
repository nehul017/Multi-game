'use client';

import { motion } from 'framer-motion';
import { Loader2, RotateCcw, Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface LevelCompleteOverlayProps {
  level: number;
  moves: number;
  elapsedMs: number;
  stars: number;
  optimalMoves: number | null;
  heartsLeft: number;
  onContinue: () => void;
  onReplay: () => void;
  canContinue: boolean;
  saving?: boolean;
  saveError?: string | null;
  coins?: number;
  xp?: number;
}

function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function LevelCompleteOverlay({
  level,
  moves,
  elapsedMs,
  stars,
  optimalMoves,
  heartsLeft,
  onContinue,
  onReplay,
  canContinue,
  saving,
  saveError,
  coins,
  xp,
}: LevelCompleteOverlayProps) {
  return (
    <motion.div className="ape-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="ape-overlay-card ape-complete-card">
        <p className="ape-kicker">Level cleared</p>
        <h2>Level {level}</h2>
        <div className="ape-stars" aria-label={`${stars} stars`}>
          {[1, 2, 3].map((n) => (
            <Star
              key={n}
              className={n <= stars ? 'ape-star-on' : 'ape-star-off'}
              fill={n <= stars ? 'currentColor' : 'none'}
            />
          ))}
        </div>
        <dl className="ape-stats-grid">
          <div>
            <dt>Moves</dt>
            <dd>{moves}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{formatTime(elapsedMs)}</dd>
          </div>
          <div>
            <dt>Hearts</dt>
            <dd>{heartsLeft}</dd>
          </div>
        </dl>
        {(coins != null || xp != null) && (
          <p className="ape-copy ape-muted">
            {coins != null && `+${coins} coins`} {xp != null && `· +${xp} XP`}
          </p>
        )}
        {saveError && <p className="ape-error">{saveError}</p>}
        <div className="ape-complete-actions">
          <Button variant="outline" leftIcon={<RotateCcw className="w-4 h-4" />} onClick={onReplay}>
            Replay
          </Button>
          <Button variant="primary" onClick={onContinue} disabled={!canContinue || saving}>
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Saving…
              </>
            ) : canContinue ? (
              'Continue'
            ) : (
              'Max level'
            )}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
