import { EXIT_CLEARANCE_CELLS, travelDurationMs } from './motion';
import type { ArrowDef, Direction, Point } from './types';

/** Arrowhead geometry in grid cells. The stroke tucks under the base so the join stays closed. */
export const ARROW_HEAD = {
  base: 0.22,
  overlap: 0.16,
  tip: 0.5,
  halfWidth: 0.38,
} as const;

const DIR_VEC: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function posKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function headDirection(points: Point[]): Direction {
  if (points.length < 2) return 'up';
  const a = points[points.length - 2];
  const b = points[points.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx > 0) return 'right';
  if (dx < 0) return 'left';
  if (dy > 0) return 'down';
  return 'up';
}

export function dirVector(dir: Direction): Point {
  return { ...DIR_VEC[dir] };
}

/** All grid cells occupied by an orthogonal polyline (inclusive). */
export function polylineCells(points: Point[]): Set<string> {
  const cells = new Set<string>();
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (a.x === b.x) {
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      for (let y = y0; y <= y1; y += 1) cells.add(posKey(a.x, y));
    } else if (a.y === b.y) {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      for (let x = x0; x <= x1; x += 1) cells.add(posKey(x, a.y));
    }
  }
  return cells;
}

export function translatePoints(points: Point[], dir: Direction): Point[] {
  const v = dirVector(dir);
  return points.map((p) => ({ x: p.x + v.x, y: p.y + v.y }));
}

export function clonePoints(points: Point[]): Point[] {
  return points.map((p) => ({ ...p }));
}

const PATH_EPS = 1e-6;

export function segmentLength(a: Point, b: Point): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Arc length of an orthogonal (or general) polyline in grid cells. */
export function polylineLength(points: Point[]): number {
  let length = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    length += segmentLength(points[i], points[i + 1]);
  }
  return length;
}

function segmentDirection(a: Point, b: Point): Direction {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

export interface PathSample {
  point: Point;
  dir: Direction;
  segmentIndex: number;
}

/** Point and tangent at a distance along the polyline, clamped to the path. */
export function pointAlongPolyline(points: Point[], dist: number): PathSample {
  if (points.length === 0) return { point: { x: 0, y: 0 }, dir: 'up', segmentIndex: 0 };
  if (points.length === 1) {
    return { point: { x: points[0].x, y: points[0].y }, dir: 'up', segmentIndex: 0 };
  }
  if (dist <= 0) {
    return { point: { x: points[0].x, y: points[0].y }, dir: segmentDirection(points[0], points[1]), segmentIndex: 0 };
  }
  let remaining = dist;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const len = segmentLength(a, b);
    if (remaining <= len + PATH_EPS) {
      const t = len <= PATH_EPS ? 0 : Math.min(1, remaining / len);
      return {
        point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        dir: segmentDirection(a, b),
        segmentIndex: i,
      };
    }
    remaining -= len;
  }
  const last = points.length - 1;
  return {
    point: { x: points[last].x, y: points[last].y },
    dir: segmentDirection(points[last - 1], points[last]),
    segmentIndex: last - 1,
  };
}

function pushUnique(out: Point[], point: Point): void {
  const prev = out[out.length - 1];
  if (prev && Math.abs(prev.x - point.x) < PATH_EPS && Math.abs(prev.y - point.y) < PATH_EPS) return;
  out.push({ x: point.x, y: point.y });
}

/**
 * Visible slice of a polyline between two arc-length positions.
 * This is the geometric equivalent of a stroke-dasharray window.
 */
export function polylineWindow(points: Point[], startDist: number, endDist: number): Point[] {
  if (points.length === 0) return [];
  const total = polylineLength(points);
  const start = Math.min(Math.max(startDist, 0), total);
  const end = Math.min(Math.max(endDist, start), total);
  if (end - start < PATH_EPS) return [pointAlongPolyline(points, start).point];

  const out: Point[] = [];
  pushUnique(out, pointAlongPolyline(points, start).point);

  let acc = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const b = points[i + 1];
    acc += segmentLength(points[i], b);
    if (acc > start + PATH_EPS && acc < end - PATH_EPS) pushUnique(out, b);
  }

  pushUnique(out, pointAlongPolyline(points, end).point);
  return out;
}

/**
 * Lengthen the last segment in the head direction so the original route plus
 * the straight exit form one continuous track.
 */
export function extendPolyline(points: Point[], dir: Direction, extra: number): Point[] {
  if (points.length === 0) return [];
  const v = dirVector(dir);
  const last = points[points.length - 1];
  const extended = { x: last.x + v.x * extra, y: last.y + v.y * extra };
  if (points.length === 1) return [{ x: last.x, y: last.y }, extended];
  return [...points.slice(0, -1).map((p) => ({ x: p.x, y: p.y })), extended];
}

/** Grid distance from a point to leaving the padded view in `dir`. */
export function distanceToLeaveView(
  point: Point,
  dir: Direction,
  width: number,
  height: number,
  pad: number
): number {
  if (dir === 'right') return Math.max(0, width + pad - point.x);
  if (dir === 'left') return Math.max(0, point.x + pad);
  if (dir === 'down') return Math.max(0, height + pad - point.y);
  return Math.max(0, point.y + pad);
}

export function allCellsOutside(points: Point[], width: number, height: number): boolean {
  const cells = polylineCells(points);
  let inside = false;
  cells.forEach((key) => {
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    if (x >= 0 && x < width && y >= 0 && y < height) inside = true;
  });
  if (inside) return false;
  return true;
}

export function occupancyMap(
  arrows: { id: string; points: Point[]; status: string }[],
  ignoreId?: string
): Map<string, string> {
  const map = new Map<string, string>();
  for (const arrow of arrows) {
    if (arrow.status === 'removed' || arrow.id === ignoreId) continue;
    polylineCells(arrow.points).forEach((cell) => {
      map.set(cell, arrow.id);
    });
  }
  return map;
}

/** Grid cells on the straight ray from the head cell in the head direction (inside the board). */
export function headExitRayCells(head: Point, dir: Direction, width: number, height: number): Point[] {
  const v = dirVector(dir);
  const cells: Point[] = [];
  let x = head.x + v.x;
  let y = head.y + v.y;
  while (x >= 0 && x < width && y >= 0 && y < height) {
    cells.push({ x, y });
    x += v.x;
    y += v.y;
  }
  return cells;
}

/** Other arrows whose path crosses the head exit ray. */
export function headExitRayBlockers(
  arrow: ArrowDef,
  arrows: (ArrowDef & { status?: string })[],
  width: number,
  height: number
): string[] {
  const dir = headDirection(arrow.points);
  const head = arrow.points[arrow.points.length - 1];
  const rayKeys = new Set(headExitRayCells(head, dir, width, height).map((c) => posKey(c.x, c.y)));
  if (rayKeys.size === 0) return [];

  const blockers = new Set<string>();
  for (const other of arrows) {
    if (other.id === arrow.id || other.status === 'removed') continue;
    polylineCells(other.points).forEach((cell) => {
      if (rayKeys.has(cell)) blockers.add(other.id);
    });
  }
  return Array.from(blockers);
}

/** Axis-aligned bounds of every cell the polyline occupies (grid units). */
export function polylineBounds(points: Point[]): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  polylineCells(points).forEach((key) => {
    const [xs, ys] = key.split(',');
    const x = Number(xs);
    const y = Number(ys);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  });
  if (!Number.isFinite(minX)) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  return { minX, maxX, minY, maxY };
}

/** Rigid slide: every vertex moves the same distance along the head direction. Shape is unchanged. */
export function rigidSlidePoints(points: Point[], dir: Direction, cells: number): Point[] {
  const v = dirVector(dir);
  return points.map((p) => ({ x: p.x + v.x * cells, y: p.y + v.y * cells }));
}

/**
 * Snake escape is legal when the straight exit lane in front of the head is empty.
 * The folded body stays on its own route, so only the ray ahead of the tip can collide.
 */
export function escapeAnalysis(
  arrow: ArrowDef & { status?: string },
  arrows: (ArrowDef & { status?: string })[],
  width: number,
  height: number
): { ok: true; steps: number } | { ok: false; blockerIds: string[] } {
  if (arrow.status && arrow.status !== 'active') return { ok: false, blockerIds: [] };
  const dir = headDirection(arrow.points);
  const rayBlockers = headExitRayBlockers(arrow, arrows, width, height);
  if (rayBlockers.length > 0) return { ok: false, blockerIds: rayBlockers };

  const head = arrow.points[arrow.points.length - 1];
  const ray = headExitRayCells(head, dir, width, height);
  const steps = Math.max(1, ray.length + 1);
  return { ok: true, steps };
}

/**
 * Slide far enough to leave the board, then a short clearance so the shape
 * finishes outside the view. Duration follows distance, not a fixed timer.
 * `width` and `height` stay in the signature so callers can pass the puzzle bounds.
 */
export function escapeAnimationDistance(
  points: Point[],
  gridSteps: number,
  dir: Direction,
  unit: number,
  width: number,
  height: number,
  viewPad = 2
): { x: number; y: number; durationMs: number; totalGridSteps: number } {
  const v = dirVector(dir);
  const bounds = polylineBounds(points);
  void viewPad;
  void width;
  void height;
  const span =
    v.x !== 0 ? bounds.maxX - bounds.minX + 1 : bounds.maxY - bounds.minY + 1;
  const totalGridSteps =
    Math.max(0, gridSteps) + EXIT_CLEARANCE_CELLS + ARROW_HEAD.tip + span * 0.12;
  return {
    x: v.x * totalGridSteps * unit,
    y: v.y * totalGridSteps * unit,
    durationMs: travelDurationMs(totalGridSteps),
    totalGridSteps,
  };
}

/** One continuous orthogonal centerline (sharp 90° bends) for a snake-shaped arrow. */
export function arrowCenterlinePath(points: Point[], unit: number): string {
  return polylineToSvgPath(points, unit, 0);
}

/**
 * Body path ending slightly before the head so the arrow marker sits cleanly on the tip.
 */
export function polylineBodyPoints(points: Point[], trimHead = ARROW_HEAD.base - ARROW_HEAD.overlap): Point[] {
  if (points.length < 2) return points;
  const dir = headDirection(points);
  const v = dirVector(dir);
  const head = points[points.length - 1];
  const prev = points[points.length - 2];
  const seg = Math.abs(head.x - prev.x) + Math.abs(head.y - prev.y);
  const trim = Math.min(trimHead, Math.max(0, seg - 0.15));
  const trimmedHead = { x: head.x - v.x * trim, y: head.y - v.y * trim };
  const same =
    Math.abs(trimmedHead.x - prev.x) < 0.01 && Math.abs(trimmedHead.y - prev.y) < 0.01;
  if (same) return points;
  return [...points.slice(0, -1), trimmedHead];
}

/** SVG path `d` with optional rounded orthogonal corners (Q curves). Use radius 0 for sharp bends. */
export function polylineToSvgPath(points: Point[], unit: number, radius = 0.35): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x * unit} ${p.y * unit}`;
  }

  if (radius <= 0) {
    const parts: string[] = [];
    const p0 = points[0];
    parts.push(`M ${p0.x * unit} ${p0.y * unit}`);
    for (let i = 1; i < points.length; i += 1) {
      const p = points[i];
      parts.push(`L ${p.x * unit} ${p.y * unit}`);
    }
    return parts.join(' ');
  }

  const r = Math.min(radius * unit, unit * 0.45);
  const parts: string[] = [];
  const p0 = points[0];
  parts.push(`M ${p0.x * unit} ${p0.y * unit}`);

  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];
    const cx = curr.x * unit;
    const cy = curr.y * unit;

    if (!next) {
      parts.push(`L ${cx} ${cy}`);
      break;
    }

    const v1x = curr.x - prev.x;
    const v1y = curr.y - prev.y;
    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len1 = Math.abs(v1x) + Math.abs(v1y);
    const len2 = Math.abs(v2x) + Math.abs(v2y);
    const rr = Math.min(r, len1 * unit * 0.45, len2 * unit * 0.45);

    const inX = cx - Math.sign(v1x) * rr;
    const inY = cy - Math.sign(v1y) * rr;
    const outX = cx + Math.sign(v2x) * rr;
    const outY = cy + Math.sign(v2y) * rr;

    parts.push(`L ${inX} ${inY}`);
    parts.push(`Q ${cx} ${cy} ${outX} ${outY}`);
  }
  return parts.join(' ');
}

/** Sharp triangle seated on the head cell. Coordinates are SVG user units. */
export function arrowheadPoints(head: Point, dir: Direction, unit: number): string {
  const v = dirVector(dir);
  const nx = -v.y;
  const ny = v.x;
  const tipX = (head.x + v.x * ARROW_HEAD.tip) * unit;
  const tipY = (head.y + v.y * ARROW_HEAD.tip) * unit;
  const baseX = head.x - v.x * ARROW_HEAD.base;
  const baseY = head.y - v.y * ARROW_HEAD.base;
  const half = ARROW_HEAD.halfWidth;
  const leftX = (baseX + nx * half) * unit;
  const leftY = (baseY + ny * half) * unit;
  const rightX = (baseX - nx * half) * unit;
  const rightY = (baseY - ny * half) * unit;
  return `${tipX},${tipY} ${leftX},${leftY} ${rightX},${rightY}`;
}
