'use client';

import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatTime } from './formatTime';

interface LevelCompleteOverlayProps {
  levelIndex: number;
  difficulty: string;
  moves: number;
  optimalMoves: number;
  elapsedMs: number;
  stars: number;
  onNext: () => void;
  onReplay: () => void;
  onLevels: () => void;
  canContinue: boolean;
  saving?: boolean;
  saveError?: string | null;
  coins?: number;
  xp?: number;
}

export function LevelCompleteOverlay({
  levelIndex,
  difficulty,
  moves,
  optimalMoves,
  elapsedMs,
  stars,
  onNext,
  onReplay,
  onLevels,
  canContinue,
  saving,
  saveError,
  coins,
  xp,
}: LevelCompleteOverlayProps) {
  return (
    <motion.div className="bex-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <motion.div
        className="bex-overlay-card bex-win-card"
        initial={{ scale: 0.92, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
      >
        <div className="bex-confetti" aria-hidden />
        <p className="bex-kicker">Level clear</p>
        <h2>
          {difficulty} {levelIndex}
        </h2>
        <p className="bex-tagline">The red block cleared the exit.</p>
        <p className="bex-stars-lg" aria-label={`${stars} stars`}>
          {Array.from({ length: 3 }).map((_, i) => (
            <motion.span
              key={i}
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.08 + i * 0.07, type: 'spring', stiffness: 360, damping: 18 }}
            >
              {i < stars ? '★' : '☆'}
            </motion.span>
          ))}
        </p>
        <ul className="bex-result-stats">
          <li>
            Moves <strong>{moves}</strong> <span className="bex-muted">(par {optimalMoves})</span>
          </li>
          <li>
            Time <strong>{formatTime(elapsedMs)}</strong>
          </li>
        </ul>
        {(coins != null || xp != null) && (
          <p className="bex-rewards">
            {coins != null && <span>+{coins} coins</span>}
            {xp != null && <span>+{xp} XP</span>}
          </p>
        )}
        {saveError && <p className="bex-error">{saveError}</p>}
        <div className="bex-overlay-actions">
          {canContinue && (
            <Button variant="primary" onClick={onNext} disabled={saving}>
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Next level'}
            </Button>
          )}
          <Button variant="secondary" onClick={onReplay}>
            Restart
          </Button>
          <Button variant="outline" onClick={onLevels}>
            Back to levels
          </Button>
        </div>
      </motion.div>
    </motion.div>
  );
}