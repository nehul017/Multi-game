'use client';

import { motion } from 'framer-motion';
import { BookOpen, Play, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import type { Difficulty } from '../types';
import { DIFFICULTIES } from '../levels';

const LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

interface EntryScreenProps {
  difficulty: Difficulty;
  levelsCompleted: number;
  totalStars: number;
  bestMovesKey: string | null;
  onPlay: () => void;
  onHowToPlay: () => void;
  onDifficulty: (d: Difficulty) => void;
  onLevelSelect: () => void;
}

export function EntryScreen({
  difficulty,
  levelsCompleted,
  totalStars,
  onPlay,
  onHowToPlay,
  onDifficulty,
  onLevelSelect,
}: EntryScreenProps) {
  return (
    <motion.div className="bex-entry" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <div className="bex-logo" aria-hidden>
        <span className="bex-logo-block bex-logo-target" />
        <span className="bex-logo-block" />
        <span className="bex-logo-block" />
      </div>
      <p className="bex-kicker">Block Exit</p>
      <h1 className="bex-title">Unblock Puzzle</h1>
      <p className="bex-tagline">Slide blocks, carve a path, and guide the red block to freedom.</p>

      <div className="bex-stats-row">
        <div className="bex-stat">
          <Trophy className="w-4 h-4" />
          <span>{levelsCompleted} / 80 levels</span>
        </div>
        <div className="bex-stat">
          <span className="bex-stars">★ {totalStars}</span>
        </div>
      </div>

      <div className="bex-difficulty">
        <p className="bex-diff-label">Difficulty</p>
        <div className="bex-diff-grid">
          {DIFFICULTIES.map((d) => (
            <button
              key={d}
              type="button"
              className={`bex-diff-btn ${difficulty === d ? 'active' : ''}`}
              onClick={() => onDifficulty(d)}
            >
              {LABELS[d]}
            </button>
          ))}
        </div>
      </div>

      <div className="bex-entry-actions">
        <Button variant="primary" size="lg" leftIcon={<Play className="w-5 h-5" />} onClick={onPlay}>
          Play
        </Button>
        <Button variant="secondary" size="md" leftIcon={<BookOpen className="w-4 h-4" />} onClick={onHowToPlay}>
          How to Play
        </Button>
        <button type="button" className="bex-link-btn" onClick={onLevelSelect}>
          Level select
        </button>
      </div>
    </motion.div>
  );
}