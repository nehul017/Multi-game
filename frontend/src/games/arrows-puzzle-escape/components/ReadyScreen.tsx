'use client';

import { motion } from 'framer-motion';
import { Play, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface ReadyScreenProps {
  level: number;
  maxUnlocked: number;
  onStart: () => void;
  starting?: boolean;
  error?: string | null;
}

export function ReadyScreen({ level, maxUnlocked, onStart, starting, error }: ReadyScreenProps) {
  const returning = level > 1 || maxUnlocked > 1;
  return (
    <motion.div
      className="ape-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      role="dialog"
      aria-labelledby="ape-ready-title"
    >
      <div className="ape-overlay-card">
        <p className="ape-kicker">Arrows – Puzzle Escape</p>
        <h2 id="ape-ready-title">{returning ? `Continue level ${level}` : `Level ${level}`}</h2>
        <p className="ape-copy">
          {returning
            ? 'Welcome back — pick up the board you left and keep clearing arrows.'
            : 'Tap a path to slide it out in the direction of its arrowhead. You have three hearts — blocked moves cost one.'}
        </p>
        <p className="ape-copy ape-muted">Unlocked through level {maxUnlocked}.</p>
        {error && <p className="ape-error">{error}</p>}
        <Button
          variant="primary"
          size="lg"
          leftIcon={starting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
          onClick={onStart}
          disabled={starting}
        >
          {starting ? 'Starting…' : returning ? 'Continue' : 'Play level'}
        </Button>
      </div>
    </motion.div>
  );
}
