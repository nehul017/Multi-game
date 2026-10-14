/**
 * Folded-arrow snake escape: a fixed-length window slides along the original
 * polyline plus a straight exit extension. The head leads; the tail follows
 * the existing route so each bend unfolds instead of translating as a rigid shape.
 */

import {
  dirVector,
  extendPolyline,
  headDirection,
  pointAlongPolyline,
  polylineLength,
  polylineToSvgPath,
  polylineWindow,
  distanceToLeaveView,
} from './geometry';
import { EXIT_CLEARANCE_CELLS, clamp01, exitOpacity, glideProgress, travelDurationMs } from './motion';
import { canEscape as canArrowEscape } from './puzzle';
import type { Direction, Point } from './types';

export { canArrowEscape };

const SNAKE_CORNER_RADIUS = 0;

/** Ordered grid cells from tail to head along the folded polyline. */
export function buildSnakePath(points: Point[]): Point[] {
  if (points.length === 0) return [];
  const chain: Point[] = [{ x: points[0].x, y: points[0].y }];
  for (let i = 0; i < points.length - 1; i += 1) {
    let x = points[i].x;
    let y = points[i].y;
    const target = points[i + 1];
    while (x !== target.x || y !== target.y) {
      if (x !== target.x) x += Math.sign(target.x - x);
      else y += Math.sign(target.y - y);
      chain.push({ x, y });
    }
  }
  return chain;
}

export function getNextHeadPosition(head: Point, dir: Direction, step: number): Point {
  const v = dirVector(dir);
  return { x: head.x + v.x * step, y: head.y + v.y * step };
}

/** Short segment ending at the moving tip so an SVG marker can ride the snake head. */
export function snakeHeadLeadPath(head: Point, dir: Direction, unit: number, pad: number, back = 0.2): string {
  const v = dirVector(dir);
  const tipX = (head.x + pad) * unit;
  const tipY = (head.y + pad) * unit;
  const baseX = (head.x - v.x * back + pad) * unit;
  const baseY = (head.y - v.y * back + pad) * unit;
  return `M ${baseX} ${baseY} L ${tipX} ${tipY}`;
}

export function snakeDashParams(bodyLength: number, travel: number, trackLength: number, unit: number): {
  dashArray: string;
  dashOffset: number;
  bodyPx: number;
  travelPx: number;
} {
  const bodyPx = bodyLength * unit;
  const gapPx = Math.max(trackLength, bodyLength) * unit;
  return {
    dashArray: `${bodyPx} ${gapPx}`,
    dashOffset: -travel * unit,
    bodyPx,
    travelPx: travel * unit,
  };
}

/** Head advances; the body is the same-length window pulled along the original track. */
export function updateBodyFollowing(chain: Point[], dir: Direction, headStep: number): Point[] {
  if (chain.length === 0) return chain;
  const bodyLength = polylineLength(chain);
  const travel = Math.max(0, headStep);
  const track = extendPolyline(chain, dir, travel + 1);
  return polylineWindow(track, travel, travel + bodyLength);
}

export function advanceSnakeChain(chain: Point[], dir: Direction, headStep: number): Point[] {
  return updateBodyFollowing(chain, dir, headStep);
}

/** Drop collinear chain cells so SVG paths stay a clean folded polyline. */
export function simplifyChainToVertices(chain: Point[]): Point[] {
  if (chain.length <= 2) return chain.map((p) => ({ x: p.x, y: p.y }));
  const out: Point[] = [{ x: chain[0].x, y: chain[0].y }];
  for (let i = 1; i < chain.length - 1; i += 1) {
    const prev = chain[i - 1];
    const curr = chain[i];
    const next = chain[i + 1];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    if (dx1 !== dx2 || dy1 !== dy2) out.push({ x: curr.x, y: curr.y });
  }
  out.push({ x: chain[chain.length - 1].x, y: chain[chain.length - 1].y });
  return out;
}

export function pointInsidePaddedView(
  point: Point,
  width: number,
  height: number,
  pad: number
): boolean {
  return point.x >= -pad && point.x < width + pad && point.y >= -pad && point.y < height + pad;
}

export function snakeChainAllOutside(
  chain: Point[],
  width: number,
  height: number,
  margin = 0
): boolean {
  if (chain.length === 0) return true;
  for (let i = 0; i < chain.length; i += 1) {
    if (pointInsidePaddedView(chain[i], width, height, margin)) return false;
    if (i < chain.length - 1) {
      const a = chain[i];
      const b = chain[i + 1];
      const minX = Math.min(a.x, b.x);
      const maxX = Math.max(a.x, b.x);
      const minY = Math.min(a.y, b.y);
      const maxY = Math.max(a.y, b.y);
      const hits =
        maxX >= -margin && minX < width + margin && maxY >= -margin && minY < height + margin;
      if (hits) return false;
    }
  }
  return true;
}

export function simulateSnakeExitHeadTravel(
  points: Point[],
  dir: Direction,
  width: number,
  height: number,
  viewPad: number
): number {
  const bodyLength = polylineLength(points);
  const head = points[points.length - 1] ?? { x: 0, y: 0 };
  return bodyLength + distanceToLeaveView(head, dir, width, height, viewPad);
}

export function planSnakeEscapeAnimation(
  points: Point[],
  dir: Direction,
  logicSteps: number,
  width: number,
  height: number,
  viewPad: number
): { headTravelCells: number; durationMs: number; chainLength: number; bodyLength: number } {
  const bodyLength = polylineLength(points);
  const simulated = simulateSnakeExitHeadTravel(points, dir, width, height, viewPad);
  const headTravelCells = Math.max(simulated, logicSteps, bodyLength) + EXIT_CLEARANCE_CELLS;
  return {
    headTravelCells,
    durationMs: travelDurationMs(headTravelCells),
    chainLength: buildSnakePath(points).length,
    bodyLength,
  };
}

export function snakeChainToSvgPath(
  chain: Point[],
  unit: number,
  pad: number,
  cornerRadius = SNAKE_CORNER_RADIUS
): string {
  const verts = simplifyChainToVertices(chain).map((p) => ({ x: p.x + pad, y: p.y + pad }));
  if (verts.length === 0) return '';
  return polylineToSvgPath(verts, unit, cornerRadius);
}

export interface SnakeEscapeState {
  points: Point[];
  track: Point[];
  dir: Direction;
  bodyLength: number;
  headTravelCells: number;
  durationMs: number;
  elapsedMs: number;
  travel: number;
}

export function createSnakeEscapeState(
  points: Point[],
  dir?: Direction,
  headTravelCells = 0,
  durationMs = 0
): SnakeEscapeState {
  const heading = dir ?? headDirection(points);
  const bodyLength = polylineLength(points);
  const travel = Math.max(0, headTravelCells);
  return {
    points: points.map((p) => ({ x: p.x, y: p.y })),
    track: extendPolyline(points, heading, travel),
    dir: heading,
    bodyLength,
    headTravelCells: travel,
    durationMs,
    elapsedMs: 0,
    travel: 0,
  };
}

export function sampleSnakeWindow(state: SnakeEscapeState, travel = state.travel): Point[] {
  return polylineWindow(state.track, travel, travel + state.bodyLength);
}

export function stepSnakeEscape(
  state: SnakeEscapeState,
  dtMs: number,
  _cellsPerSecond: number
): void {
  if (dtMs <= 0) return;
  state.elapsedMs += dtMs;
  const t = state.durationMs <= 0 ? 1 : clamp01(state.elapsedMs / state.durationMs);
  state.travel = glideProgress(t) * state.headTravelCells;
}

export function snakeEscapeOpacity(
  chain: Point[],
  width: number,
  height: number,
  viewPad: number,
  headProgress: number,
  headTravelCells: number
): number {
  if (snakeChainAllOutside(chain, width, height, viewPad)) {
    const tail = headTravelCells <= 0 ? 1 : Math.min(1, headProgress / headTravelCells);
    if (tail > 0.88) return Math.max(0, 1 - (tail - 0.88) / 0.12);
  }
  return 1;
}

export function animateArrowEscapeStep(
  state: SnakeEscapeState,
  dtMs: number,
  cellsPerSecond: number,
  width: number,
  height: number,
  viewPad: number,
  headTravelCells: number,
  unit: number
): {
  done: boolean;
  opacity: number;
  path: string;
  window: Point[];
  travel: number;
  dashArray: string;
  dashOffset: number;
  trackPath: string;
  leadPath: string;
} {
  if (state.headTravelCells <= 0) state.headTravelCells = headTravelCells;
  stepSnakeEscape(state, dtMs, cellsPerSecond);
  const t = state.durationMs <= 0 ? 1 : clamp01(state.elapsedMs / state.durationMs);
  const window = sampleSnakeWindow(state);
  const dash = snakeDashParams(
    state.bodyLength,
    state.travel,
    polylineLength(state.track),
    unit
  );
  const head = pointAlongPolyline(state.track, state.travel + state.bodyLength);
  const done = t >= 1 || snakeChainAllOutside(window, width, height, viewPad);
  const opacity = exitOpacity(t);
  return {
    done,
    opacity,
    path: snakeChainToSvgPath(window, unit, viewPad),
    window,
    travel: state.travel,
    dashArray: dash.dashArray,
    dashOffset: dash.dashOffset,
    trackPath: snakeChainToSvgPath(state.track, unit, viewPad),
    leadPath: snakeHeadLeadPath(head.point, head.dir, unit, viewPad),
  };
}
