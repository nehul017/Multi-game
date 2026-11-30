'use client';

import { DIFFICULTIES, LEVELS_PER_DIFFICULTY } from '../levels';
import type { Difficulty, LevelProgress } from '../types';

const LABELS: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  expert: 'Expert',
};

interface LevelSelectProps {
  difficulty: Difficulty;
  maxUnlocked: Record<Difficulty, number>;
  levels: Record<string, LevelProgress>;
  onSelect: (difficulty: Difficulty, levelIndex: number) => void;
  onDifficulty: (d: Difficulty) => void;
  onBack: () => void;
}

function key(difficulty: Difficulty, index: number): string {
  return `${difficulty}:${index}`;
}

export function LevelSelect({
  difficulty,
  maxUnlocked,
  levels,
  onSelect,
  onDifficulty,
  onBack,
}: LevelSelectProps) {
  return (
    <div className="bex-level-select">
      <div className="bex-level-select-head">
        <button type="button" className="bex-back-lite" onClick={onBack}>
          ← Back
        </button>
        <h2>{LABELS[difficulty]} levels</h2>
      </div>
      <div className="bex-diff-grid compact">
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
      <div className="bex-level-grid">
        {Array.from({ length: LEVELS_PER_DIFFICULTY }).map((_, i) => {
          const index = i + 1;
          const unlocked = index <= maxUnlocked[difficulty];
          const prog = levels[key(difficulty, index)];
          return (
            <button
              key={index}
              type="button"
              className={`bex-level-btn ${prog?.completed ? 'done' : ''} ${!unlocked ? 'locked' : ''}`}
              disabled={!unlocked}
              onClick={() => onSelect(difficulty, index)}
            >
              <span>{index}</span>
              {prog?.completed && (
                <span className="bex-level-stars" aria-label={`${prog.bestStars} stars`}>
                  {'★'.repeat(prog.bestStars)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}