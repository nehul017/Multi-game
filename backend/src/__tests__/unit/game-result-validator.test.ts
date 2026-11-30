import {
  botEloForDifficulty,
  isSoloSessionAllowed,
  soloCoinsForScore,
  validateSoloResult,
} from '../../games/core/result-validator';
import { AppError } from '../../utils/AppError';

describe('solo result validator', () => {
  it('allows block-master, puzzle-world, jigsaw-world, bottle-shooter-3d, arrows-puzzle-escape, block-exit, and chess computer/local sessions only', () => {
    expect(isSoloSessionAllowed('block-master')).toBe(true);
    expect(isSoloSessionAllowed('puzzle-world')).toBe(true);
    expect(isSoloSessionAllowed('jigsaw-world')).toBe(true);
    expect(isSoloSessionAllowed('bottle-shooter-3d')).toBe(true);
    expect(isSoloSessionAllowed('arrows-puzzle-escape')).toBe(true);
    expect(isSoloSessionAllowed('block-exit')).toBe(true);
    expect(isSoloSessionAllowed('chess', { mode: 'computer' })).toBe(true);
    expect(isSoloSessionAllowed('chess', { mode: 'local' })).toBe(true);
    expect(isSoloSessionAllowed('chess', { mode: 'ranked' })).toBe(false);
    expect(isSoloSessionAllowed('tic-tac-toe')).toBe(false);
    expect(isSoloSessionAllowed('poker')).toBe(false);
  });

  it('accepts a plausible block-master score', () => {
    const result = validateSoloResult('block-master', {
      score: 1200,
      lines: 12,
      level: 2,
      durationMs: 40_000,
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(1200);
  });

  it('rejects impossible block-master scores', () => {
    expect(() =>
      validateSoloResult('block-master', { score: 999999, lines: 1, level: 1, durationMs: 2000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('block-master', { score: 2000, lines: 2, level: 1, durationMs: 200 })
    ).toThrow(AppError);
  });

  it('accepts a plausible puzzle-world score', () => {
    const result = validateSoloResult('puzzle-world', {
      score: 860,
      lines: 3,
      level: 3,
      moves: 18,
      durationMs: 40_000,
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(860);
  });

  it('rejects impossible puzzle-world scores', () => {
    expect(() =>
      validateSoloResult('puzzle-world', { score: 999999, lines: 1, level: 1, durationMs: 8000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('puzzle-world', { score: 800, lines: 1, level: 1, durationMs: 200 })
    ).toThrow(AppError);
  });

  it('accepts a plausible jigsaw-world score', () => {
    const result = validateSoloResult('jigsaw-world', {
      score: 860,
      lines: 12,
      level: 1,
      moves: 14,
      durationMs: 40_000,
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(860);
  });

  it('rejects impossible jigsaw-world scores', () => {
    expect(() =>
      validateSoloResult('jigsaw-world', { score: 999999, lines: 12, level: 1, durationMs: 8000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('jigsaw-world', { score: 800, lines: 12, level: 1, durationMs: 200 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('jigsaw-world', { score: 800, lines: 18, level: 2, durationMs: 20_000 })
    ).toThrow(AppError);
  });

  it('accepts a plausible block-exit score', () => {
    const result = validateSoloResult('block-exit', {
      score: 620,
      lines: 5,
      level: 3,
      moves: 8,
      durationMs: 25_000,
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(620);
  });

  it('rejects impossible block-exit scores', () => {
    expect(() =>
      validateSoloResult('block-exit', { score: 999999, lines: 5, level: 1, durationMs: 8000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('block-exit', { score: 800, lines: 5, level: 1, durationMs: 50 })
    ).toThrow(AppError);
  });

  it('accepts a plausible arrows-puzzle-escape score', () => {
    const result = validateSoloResult('arrows-puzzle-escape', {
      score: 520,
      lines: 4,
      level: 5,
      moves: 6,
      durationMs: 40_000,
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(520);
  });

  it('accepts a perfect level-1 arrows-puzzle-escape clear', () => {
    const result = validateSoloResult('arrows-puzzle-escape', {
      score: 972,
      lines: 1,
      level: 1,
      moves: 1,
      durationMs: 1949,
      result: 'completed',
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(972);
  });

  it('rejects impossible arrows-puzzle-escape scores', () => {
    expect(() =>
      validateSoloResult('arrows-puzzle-escape', { score: 999999, lines: 4, level: 1, durationMs: 8000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('arrows-puzzle-escape', { score: 800, lines: 4, level: 1, durationMs: 50 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('arrows-puzzle-escape', { score: 1100, lines: 1, level: 1, durationMs: 8000 })
    ).toThrow(AppError);
  });

  it('accepts a plausible bottle-shooter-3d score', () => {
    const result = validateSoloResult('bottle-shooter-3d', {
      score: 1860,
      lines: 8,
      level: 2,
      moves: 14,
      durationMs: 40_000,
    });
    expect(result.result).toBe('completed');
    expect(result.score).toBe(1860);
  });

  it('rejects impossible bottle-shooter-3d scores', () => {
    expect(() =>
      validateSoloResult('bottle-shooter-3d', { score: 999999, lines: 2, level: 1, durationMs: 8000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('bottle-shooter-3d', { score: 800, lines: 1, level: 1, durationMs: 200 })
    ).toThrow(AppError);
  });

  it('rejects forged chess checkmates', () => {
    expect(() =>
      validateSoloResult('chess', { result: 'win', reason: 'checkmate', moves: 1, durationMs: 5000 })
    ).toThrow(AppError);
    expect(() =>
      validateSoloResult('chess', { result: 'win', reason: 'checkmate', moves: 20, durationMs: 100 })
    ).toThrow(AppError);
  });

  it('accepts a valid chess computer result', () => {
    const result = validateSoloResult('chess', {
      result: 'win',
      reason: 'checkmate',
      moves: 24,
      durationMs: 90_000,
      mode: 'computer',
    });
    expect(result.result).toBe('win');
  });

  it('accepts a Coil Rush personal score and rejects instant high scores', () => {
    const result = validateSoloResult('snake-multiplayer', {
      score: 240,
      durationMs: 12_000,
      foodEaten: 8,
      kills: 1,
      length: 12,
    });
    expect(result.score).toBe(240);
    expect(() =>
      validateSoloResult('snake-multiplayer', { score: 400, durationMs: 100 })
    ).toThrow(AppError);
  });

  it('maps bot difficulty to ratings and scores to coin brackets', () => {
    expect(botEloForDifficulty('beginner')).toBe(800);
    expect(botEloForDifficulty('expert')).toBe(1600);
    expect(soloCoinsForScore(0)).toBe(5);
    expect(soloCoinsForScore(1200)).toBe(20);
    expect(soloCoinsForScore(8000)).toBe(50);
  });
});
