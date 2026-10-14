export type Direction = 'up' | 'down' | 'left' | 'right';

export type ArrowStatus = 'active' | 'escaping' | 'removed';

export interface Point {
  x: number;
  y: number;
}

export interface ArrowDef {
  id: string;
  /** Orthogonal polyline from tail to head (arrowhead at last point). */
  points: Point[];
}

export interface Arrow extends ArrowDef {
  status: ArrowStatus;
  /** Grid steps to slide off-board when escaping (computed at tap). */
  escapeSteps?: number;
  /** Matches the escape feedback serial so a stale animation cannot resolve a newer move. */
  escapeSerial?: number;
}

export type GameStatus = 'ready' | 'playing' | 'paused' | 'completed' | 'gameover';

export interface LevelDef {
  id: number;
  /** Puzzle bounds in grid units (paths must fit within). */
  width: number;
  height: number;
  arrows: ArrowDef[];
  optimalMoves?: number;
  seed?: number;
}

export interface LevelProgress {
  bestMoves: number | null;
  bestStars: number;
  completed: boolean;
}

export interface BlockedFeedback {
  kind: 'blocked';
  arrowId: string;
  blockerIds: string[];
  tick: number;
}

export interface EscapeFeedback {
  kind: 'escape';
  arrowId: string;
  tick: number;
  steps: number;
  /** Monotonic token for this slide. Completion must echo it. */
  serial: number;
}

export type InteractionFeedback = BlockedFeedback | EscapeFeedback;

export interface ArrowsSnapshot {
  status: GameStatus;
  level: number;
  maxUnlocked: number;
  width: number;
  height: number;
  arrows: Arrow[];
  initialArrows: Arrow[];
  remaining: number;
  moves: number;
  hearts: number;
  maxHearts: number;
  heartPulse: number;
  inputLocked: boolean;
  startedAt: number;
  elapsedMs: number;
  hintArrowId: string | null;
  feedback: InteractionFeedback | null;
  highlightBlockerIds: string[];
  stars: number | null;
  optimalMoves: number | null;
  soundOn: boolean;
  reducedMotion: boolean;
  completionTick: number;
  /** Bumps on level start and restart so in-flight motion cannot touch the new board. */
  layoutEpoch: number;
}
