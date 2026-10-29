import type { LevelProgress } from './types';

const PROGRESS_KEY = 'arrows-puzzle-escape-progress';
const PREFS_KEY = 'arrows-puzzle-escape-prefs';

export interface ArrowsPrefs {
  soundOn: boolean;
}

export interface ArrowsProgress {
  maxUnlocked: number;
  lastLevel: number;
  levels: Record<string, LevelProgress>;
}

const defaultProgress = (): ArrowsProgress => ({
  maxUnlocked: 1,
  lastLevel: 1,
  levels: {},
});

function normalizeLevel(value: unknown, fallback: number): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

export function resumeLevelFrom(progress: ArrowsProgress): number {
  const maxUnlocked = Math.max(1, progress.maxUnlocked);
  return Math.min(maxUnlocked, Math.max(1, progress.lastLevel || maxUnlocked));
}

export const arrowsStorage = {
  loadProgress(): ArrowsProgress {
    if (typeof window === 'undefined') return defaultProgress();
    try {
      const raw = window.localStorage.getItem(PROGRESS_KEY);
      if (!raw) return defaultProgress();
      const parsed = JSON.parse(raw) as Partial<ArrowsProgress>;
      if (!parsed || typeof parsed !== 'object') return defaultProgress();
      const maxUnlocked = normalizeLevel(parsed.maxUnlocked, 1);
      const lastLevel = Math.min(maxUnlocked, normalizeLevel(parsed.lastLevel, maxUnlocked));
      return {
        maxUnlocked,
        lastLevel,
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

  rememberLevel(level: number): ArrowsProgress {
    const progress = this.loadProgress();
    const next = Math.min(progress.maxUnlocked, normalizeLevel(level, progress.lastLevel));
    if (progress.lastLevel === next) return progress;
    progress.lastLevel = next;
    this.saveProgress(progress);
    return progress;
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
    progress.lastLevel = Math.max(progress.lastLevel, level + 1);
    this.saveProgress(progress);
    return progress;
  },
};
