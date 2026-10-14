/**
 * Shared timing for Arrows – Puzzle Escape.
 * Puzzle rules stay in the engine; this module only describes how motion should look.
 * Durations scale with travel distance so short and long exits share one glide speed.
 */

export const ARROW_MOTION = {
  /** Immediate press highlight before the slide or nudge begins. */
  selectMs: 140,
  /** One directional bump and return for a blocked arrow. */
  nudgeMs: 170,
  /** Peak nudge distance, in grid cells. Small enough to read as a refusal. */
  nudgeCells: 0.55,
  /** Cruise speed. Duration = distance / this, then clamped. */
  cellsPerSecond: 18,
  minExitMs: 280,
  /** Safety cap for a runaway path. Normal exits stay under this and keep one speed. */
  maxExitMs: 2400,
  /** Fade only at the end of the slide, once the shape is leaving the board. */
  exitFadePortion: 0.14,
  trailPeak: 0.16,
  /** How far the soft trail sits behind the moving shape, in grid cells. */
  trailLagCells: 0.48,
  /** Ignore huge gaps so a stalled frame cannot teleport an arrow. */
  maxFrameMs: 48,
  /** Board entrance, in seconds (one-shot, not per arrow). */
  boardEnterSec: 0.22,
} as const;

/** Extra travel past the logical exit so the shape clears the padded view. */
export const EXIT_CLEARANCE_CELLS = 4.2;

const GLIDE_SHOULDER = 0.12;

export function clamp01(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t;
}

/** Collapse signed zero so a finished nudge is exactly the origin. */
function axis(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Distance curve with a short ease-in, a constant cruise, and a short ease-out.
 * The middle is linear so a long exit does not feel slow in the center.
 */
export function glideProgress(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const s = GLIDE_SHOULDER;
  const peak = 1 / (1 - s);
  if (t < s) {
    return (peak * t * t) / (2 * s);
  }
  if (t > 1 - s) {
    const dt = 1 - t;
    return 1 - (peak * dt * dt) / (2 * s);
  }
  const ramp = (peak * s) / 2;
  return ramp + peak * (t - s);
}

/** Single smooth bump that is exactly 0 at both ends. */
export function nudgeWave(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  return Math.sin(Math.PI * t);
}

export function travelDurationMs(distanceCells: number): number {
  const cells = distanceCells > 0 ? distanceCells : 0;
  const ms = (cells / ARROW_MOTION.cellsPerSecond) * 1000;
  if (ms < ARROW_MOTION.minExitMs) return ARROW_MOTION.minExitMs;
  if (ms > ARROW_MOTION.maxExitMs) return ARROW_MOTION.maxExitMs;
  return ms;
}

export function frameDelta(now: number, last: number, paused: boolean): number {
  if (paused) return 0;
  const dt = now - last;
  if (!(dt > 0)) return 0;
  if (dt > ARROW_MOTION.maxFrameMs) return ARROW_MOTION.maxFrameMs;
  return dt;
}

export function exitOpacity(t: number): number {
  const start = 1 - ARROW_MOTION.exitFadePortion;
  if (t <= start) return 1;
  if (t >= 1) return 0;
  return 1 - (t - start) / ARROW_MOTION.exitFadePortion;
}

export function trailOpacity(t: number): number {
  if (t <= 0.04 || t >= 0.94) return 0;
  const u = (t - 0.04) / 0.9;
  return ARROW_MOTION.trailPeak * Math.sin(Math.PI * u);
}

export interface MotionSample {
  x: number;
  y: number;
  opacity: number;
  trail: number;
  done: boolean;
}

export function sampleEscape(
  elapsedMs: number,
  durationMs: number,
  destX: number,
  destY: number
): MotionSample {
  const t = durationMs <= 0 ? 1 : clamp01(elapsedMs / durationMs);
  const p = glideProgress(t);
  return {
    x: axis(destX * p),
    y: axis(destY * p),
    opacity: exitOpacity(t),
    trail: trailOpacity(t),
    done: t >= 1,
  };
}

export function sampleNudge(
  elapsedMs: number,
  durationMs: number,
  ampX: number,
  ampY: number
): MotionSample {
  const t = durationMs <= 0 ? 1 : clamp01(elapsedMs / durationMs);
  const wave = nudgeWave(t);
  return {
    x: axis(ampX * wave),
    y: axis(ampY * wave),
    opacity: 1,
    trail: 0,
    done: t >= 1,
  };
}
