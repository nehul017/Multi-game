import type { LevelProgress } from './types';

const PROGRESS_KEY = 'arrows-puzzle-escape-progress';
const PREFS_KEY = 'arrows-puzzle-escape-prefs';

export interface ArrowsPrefs {
  soundOn: boolean;
}

export interface ArrowsProgress {
  maxUnlocked: number;
  levels: Record<string, LevelProgress>;
}

const defaultProgress = (): ArrowsProgress => ({
  maxUnlocked: 1,
  levels: {},
});

export const arrowsStorage = {
  loadProgress(): ArrowsProgress {
    if (typeof window === 'undefined') return defaultProgress();
    try {
      const raw = window.localStorage.getItem(PROGRESS_KEY);
      if (!raw) return defaultProgress();
      const parsed = JSON.parse(raw) as ArrowsProgress;
      if (!parsed || typeof parsed !== 'object') return defaultProgress();
      return {
        maxUnlocked: Math.max(1, Math.floor(Number(parsed.maxUnlocked) || 1)),
        levels: parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {},
      };
    } catch {
      return defaultProgress();
    }
  },

  saveProgress(progress: ArrowsProgress): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  },

  loadPrefs(): ArrowsPrefs {
    if (typeof window === 'undefined') return { soundOn: true };
    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (!raw) return { soundOn: true };
      const parsed = JSON.parse(raw) as ArrowsPrefs;
      return { soundOn: parsed?.soundOn !== false };
    } catch {
      return { soundOn: true };
    }
  },

  savePrefs(prefs: ArrowsPrefs): void {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  },

  markLevelComplete(level: number, moves: number, stars: number): ArrowsProgress {
    const progress = this.loadProgress();
    const key = String(level);
    const prev = progress.levels[key];
    const bestMoves =
      prev?.bestMoves != null ? Math.min(prev.bestMoves, moves) : moves;
    const bestStars = Math.max(prev?.bestStars ?? 0, stars);
    progress.levels[key] = { completed: true, bestMoves, bestStars };
    progress.maxUnlocked = Math.max(progress.maxUnlocked, level + 1);
    this.saveProgress(progress);
    return progress;
  },
};
