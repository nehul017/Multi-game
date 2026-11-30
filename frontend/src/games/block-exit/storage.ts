import type { Difficulty, LevelProgress } from './types';
import { DIFFICULTIES } from './levels';

const PROGRESS_KEY = 'block-exit-progress';
const PREFS_KEY = 'block-exit-prefs';

export interface BlockExitPrefs {
  soundOn: boolean;
}

export interface BlockExitProgress {
  difficulties: Record<Difficulty, number>;
  lastDifficulty: Difficulty;
  lastLevelIndex: number;
  levels: Record<string, LevelProgress>;
  totalStars: number;
}

const defaultUnlocked = (): Record<Difficulty, number> =>
  Object.fromEntries(DIFFICULTIES.map((d) => [d, 1])) as Record<Difficulty, number>;

const defaultProgress = (): BlockExitProgress => ({
  difficulties: defaultUnlocked(),
  lastDifficulty: 'easy',
  lastLevelIndex: 1,
  levels: {},
  totalStars: 0,
});

function levelKey(difficulty: Difficulty, levelIndex: number): string {
  return `${difficulty}:${levelIndex}`;
}

export const blockExitStorage = {
  loadProgress(): BlockExitProgress {
    if (typeof window === 'undefined') return defaultProgress();
    try {
      const raw = window.localStorage.getItem(PROGRESS_KEY);
      if (!raw) return defaultProgress();
      const parsed = JSON.parse(raw) as Partial<BlockExitProgress>;
      const difficulties = { ...defaultUnlocked(), ...(parsed.difficulties || {}) };
      DIFFICULTIES.forEach((d) => {
        const n = Math.floor(Number(difficulties[d]));
        difficulties[d] = Number.isFinite(n) && n >= 1 ? Math.min(20, n) : 1;
      });
      return {
        difficulties,
        lastDifficulty: (parsed.lastDifficulty as Difficulty) || 'easy',
        lastLevelIndex: Math.max(1, Math.min(20, Number(parsed.lastLevelIndex) || 1)),
        levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
        totalStars: Math.max(0, Number(parsed.totalStars) || 0),
      };
    } catch {
      return defaultProgress();
    }
  },

  saveProgress(progress: BlockExitProgress): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  },

  loadPrefs(): BlockExitPrefs {
    if (typeof window === 'undefined') return { soundOn: true };
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (!raw) return { soundOn: true };
      return { soundOn: JSON.parse(raw)?.soundOn !== false };
    } catch {
      return { soundOn: true };
    }
  },

  savePrefs(prefs: BlockExitPrefs): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  },

  rememberSession(difficulty: Difficulty, levelIndex: number): BlockExitProgress {
    const progress = this.loadProgress();
    progress.lastDifficulty = difficulty;
    progress.lastLevelIndex = levelIndex;
    this.saveProgress(progress);
    return progress;
  },

  markLevelComplete(
    difficulty: Difficulty,
    levelIndex: number,
    moves: number,
    stars: number,
    timeMs: number
  ): BlockExitProgress {
    const progress = this.loadProgress();
    const key = levelKey(difficulty, levelIndex);
    const prev = progress.levels[key];
    const bestMoves = prev?.bestMoves != null ? Math.min(prev.bestMoves, moves) : moves;
    const bestTimeMs = prev?.bestTimeMs != null ? Math.min(prev.bestTimeMs, timeMs) : timeMs;
    const bestStars = Math.max(prev?.bestStars ?? 0, stars);
    const starGain = Math.max(0, stars - (prev?.bestStars ?? 0));
    progress.levels[key] = { completed: true, bestMoves, bestTimeMs, bestStars };
    progress.difficulties[difficulty] = Math.max(progress.difficulties[difficulty], levelIndex + 1);
    progress.totalStars += starGain;
    progress.lastDifficulty = difficulty;
    progress.lastLevelIndex = Math.min(20, levelIndex + 1);
    this.saveProgress(progress);
    return progress;
  },

  countCompleted(): number {
    const progress = this.loadProgress();
    return Object.values(progress.levels).filter((l) => l.completed).length;
  },
};