'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { arrowCenterlinePath, dirVector, headDirection } from '../geometry';
import { ARROW_MOTION, frameDelta, sampleNudge } from '../motion';
import {
  animateArrowEscapeStep,
  createSnakeEscapeState,
  planSnakeEscapeAnimation,
  type SnakeEscapeState,
} from '../snake';
import type { Arrow } from '../types';

const UNIT = 10;
const STROKE = 2.75;
const HIT_STROKE = 16;
const MARKER = {
  default: 'ape-arrowhead',
  hint: 'ape-arrowhead-hint',
  blocker: 'ape-arrowhead-blocker',
} as const;

interface VisualNodes {
  node: SVGGElement;
  visual: SVGGElement;
  stroke: SVGPathElement;
  hit: SVGPathElement;
  lead: SVGPathElement;
}

interface SnakePose {
  path: string;
  trackPath: string;
  dashArray: string;
  dashOffset: number;
  leadPath: string;
  opacity: number;
}

interface EscapeJob {
  kind: 'escape';
  id: string;
  serial: number;
  epoch: number;
  snake: SnakeEscapeState;
  headTravelCells: number;
  last: number;
  nodes: VisualNodes;
}

interface NudgeJob {
  kind: 'nudge';
  id: string;
  epoch: number;
  ampX: number;
  ampY: number;
  duration: number;
  elapsed: number;
  last: number;
  nodes: VisualNodes;
}

type MotionJob = EscapeJob | NudgeJob;

interface ArrowBoardProps {
  width: number;
  height: number;
  arrows: Arrow[];
  hintArrowId: string | null;
  highlightBlockerIds: string[];
  blockedArrowId: string | null;
  blockedTick: number;
  escapeArrowId: string | null;
  escapeGridSteps: number;
  escapeSerial: number;
  boardEpoch: number;
  paused: boolean;
  reducedMotion: boolean;
  disabled?: boolean;
  onTap: (id: string) => void;
  onEscapeDone: (id: string, serial: number) => void;
}

function readNodes(node: SVGGElement | undefined): VisualNodes | null {
  if (!node) return null;
  const visual = node.querySelector('.ape-visual');
  if (!(visual instanceof SVGGElement)) return null;
  const stroke = visual.querySelector('.ape-stroke');
  const lead = visual.querySelector('.ape-head-lead');
  const hit = node.querySelector('.ape-hit');
  if (
    !(stroke instanceof SVGPathElement) ||
    !(hit instanceof SVGPathElement) ||
    !(lead instanceof SVGPathElement)
  ) {
    return null;
  }
  return { node, visual, stroke, hit, lead };
}

function applyOpacity(visual: SVGGElement, opacity: number): void {
  visual.style.opacity = opacity >= 0.999 ? '' : opacity <= 0 ? '0' : opacity.toFixed(3);
}

function writeSnakeFrame(nodes: VisualNodes, pose: SnakePose): void {
  nodes.node.removeAttribute('transform');
  const marker = nodes.stroke.getAttribute('marker-end') || nodes.lead.getAttribute('marker-end');
  nodes.stroke.removeAttribute('marker-end');
  nodes.stroke.setAttribute('d', pose.trackPath);
  nodes.stroke.setAttribute('stroke-dasharray', pose.dashArray);
  nodes.stroke.setAttribute('stroke-dashoffset', String(pose.dashOffset));
  nodes.hit.setAttribute('d', pose.path);
  nodes.lead.setAttribute('d', pose.leadPath);
  if (marker) nodes.lead.setAttribute('marker-end', marker);
  applyOpacity(nodes.visual, pose.opacity);
}

function paintTranslate(nodes: VisualNodes, x: number, y: number, opacity: number): void {
  if (x === 0 && y === 0) nodes.node.removeAttribute('transform');
  else nodes.node.setAttribute('transform', `translate(${x} ${y})`);
  nodes.visual.style.opacity = opacity >= 0.999 ? '' : opacity <= 0 ? '0' : opacity.toFixed(3);
}

function resetNode(node: SVGGElement, baseD: string): void {
  const nodes = readNodes(node);
  if (!nodes) {
    node.removeAttribute('transform');
    return;
  }
  const marker = nodes.stroke.getAttribute('marker-end') || nodes.lead.getAttribute('marker-end');
  nodes.stroke.removeAttribute('stroke-dasharray');
  nodes.stroke.removeAttribute('stroke-dashoffset');
  nodes.stroke.setAttribute('d', baseD);
  if (marker) nodes.stroke.setAttribute('marker-end', marker);
  nodes.hit.setAttribute('d', baseD);
  nodes.lead.setAttribute('d', '');
  nodes.lead.removeAttribute('marker-end');
  nodes.node.removeAttribute('transform');
  nodes.visual.style.opacity = '';
}

export function ArrowBoard({
  width,
  height,
  arrows,
  hintArrowId,
  highlightBlockerIds,
  blockedArrowId,
  blockedTick,
  escapeArrowId,
  escapeGridSteps,
  escapeSerial,
  boardEpoch,
  paused,
  reducedMotion,
  disabled,
  onTap,
  onEscapeDone,
}: ArrowBoardProps) {
  const pad = 2;
  const vbW = (width + pad * 2) * UNIT;
  const vbH = (height + pad * 2) * UNIT;
  const groupsRef = useRef(new Map<string, SVGGElement>());
  const basePathRef = useRef(new Map<string, string>());
  const arrowsRef = useRef(arrows);
  arrowsRef.current = arrows;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const epochRef = useRef(boardEpoch);
  epochRef.current = boardEpoch;
  const onDoneRef = useRef(onEscapeDone);
  onDoneRef.current = onEscapeDone;
  const jobRef = useRef<MotionJob | null>(null);
  const rafRef = useRef(0);
  const runRef = useRef(0);
  const finishedSerialRef = useRef(0);
  const poseRef = useRef({
    active: false,
    id: '',
    mode: 'translate' as 'translate' | 'snake',
    x: 0,
    y: 0,
    path: '',
    trackPath: '',
    dashArray: '',
    dashOffset: 0,
    leadPath: '',
    opacity: 1,
  });
  const [hotId, setHotId] = useState<string | null>(null);
  const hotTimerRef = useRef(0);

  const rememberSnake = useCallback((id: string, pose: SnakePose) => {
    poseRef.current.active = true;
    poseRef.current.id = id;
    poseRef.current.mode = 'snake';
    poseRef.current.path = pose.path;
    poseRef.current.trackPath = pose.trackPath;
    poseRef.current.dashArray = pose.dashArray;
    poseRef.current.dashOffset = pose.dashOffset;
    poseRef.current.leadPath = pose.leadPath;
    poseRef.current.opacity = pose.opacity;
  }, []);

  const rememberTranslate = useCallback((id: string, x: number, y: number, opacity: number) => {
    poseRef.current.active = true;
    poseRef.current.id = id;
    poseRef.current.mode = 'translate';
    poseRef.current.x = x;
    poseRef.current.y = y;
    poseRef.current.opacity = opacity;
  }, []);

  const forgetPose = useCallback(() => {
    poseRef.current.active = false;
  }, []);

  const stopLoop = useCallback(() => {
    runRef.current += 1;
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    jobRef.current = null;
  }, []);

  const finishEscape = useCallback((id: string, serial: number) => {
    if (finishedSerialRef.current === serial) return;
    finishedSerialRef.current = serial;
    onDoneRef.current(id, serial);
  }, []);

  useLayoutEffect(() => {
    stopLoop();
    forgetPose();
    groupsRef.current.forEach((node, id) => {
      const base = basePathRef.current.get(id);
      if (base) resetNode(node, base);
      else node.removeAttribute('transform');
    });
    setHotId(null);
    window.clearTimeout(hotTimerRef.current);
  }, [boardEpoch, stopLoop, forgetPose]);

  useLayoutEffect(() => {
    return () => {
      stopLoop();
      window.clearTimeout(hotTimerRef.current);
    };
  }, [stopLoop]);

  useLayoutEffect(() => {
    if (!escapeSerial || !escapeArrowId) return undefined;
    const arrow = arrowsRef.current.find(
      (item) => item.id === escapeArrowId && item.status === 'escaping' && item.escapeSerial === escapeSerial
    );
    if (!arrow) return undefined;

    const id = escapeArrowId;
    const serial = escapeSerial;
    const epoch = epochRef.current;

    if (reducedMotion) {
      finishEscape(id, serial);
      return undefined;
    }

    const dir = headDirection(arrow.points);
    const plan = planSnakeEscapeAnimation(arrow.points, dir, escapeGridSteps, width, height, pad);
    let run = 0;

    const begin = (nodes: VisualNodes) => {
      const job: EscapeJob = {
        kind: 'escape',
        id,
        serial,
        epoch,
        snake: createSnakeEscapeState(arrow.points, dir, plan.headTravelCells, plan.durationMs),
        headTravelCells: plan.headTravelCells,
        last: performance.now(),
        nodes,
      };

      run = runRef.current + 1;
      runRef.current = run;
      cancelAnimationFrame(rafRef.current);
      jobRef.current = job;

      const tick = (now: number) => {
        if (run !== runRef.current) return;
        const current = jobRef.current;
        if (!current || current.kind !== 'escape' || current.serial !== serial) return;
        if (current.epoch !== epochRef.current) return;

        const dt = frameDelta(now, current.last, pausedRef.current);
        current.last = now;
        const step = animateArrowEscapeStep(
          current.snake,
          dt,
          ARROW_MOTION.cellsPerSecond,
          width,
          height,
          pad,
          current.headTravelCells,
          UNIT
        );
        const pose = {
          path: step.path,
          trackPath: step.trackPath,
          dashArray: step.dashArray,
          dashOffset: step.dashOffset,
          leadPath: step.leadPath,
          opacity: step.opacity,
        };
        writeSnakeFrame(current.nodes, pose);
        rememberSnake(current.id, pose);

        if (!step.done) {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }

        forgetPose();
        jobRef.current = null;
        rafRef.current = 0;
        if (run === runRef.current && current.epoch === epochRef.current) {
          finishEscape(id, serial);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    const nodes = readNodes(groupsRef.current.get(id));
    if (nodes) {
      begin(nodes);
    } else {
      run = runRef.current + 1;
      runRef.current = run;
      const retry = () => {
        if (run !== runRef.current || epochRef.current !== epoch) return;
        const next = readNodes(groupsRef.current.get(id));
        if (!next) {
          finishEscape(id, serial);
          return;
        }
        begin(next);
      };
      rafRef.current = requestAnimationFrame(retry);
    }

    return () => {
      if (run !== 0 && runRef.current === run) {
        runRef.current += 1;
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
        if (jobRef.current?.kind === 'escape' && jobRef.current.serial === serial) {
          jobRef.current = null;
        }
      }
    };
  }, [
    escapeSerial,
    escapeArrowId,
    escapeGridSteps,
    width,
    height,
    reducedMotion,
    finishEscape,
    rememberSnake,
    forgetPose,
    pad,
  ]);

  useLayoutEffect(() => {
    if (!blockedTick || !blockedArrowId || reducedMotion) return undefined;
    if (jobRef.current?.kind === 'escape') return undefined;
    const arrow = arrowsRef.current.find((item) => item.id === blockedArrowId);
    if (!arrow) return undefined;
    const nodes = readNodes(groupsRef.current.get(blockedArrowId));
    if (!nodes) return undefined;

    const dir = dirVector(headDirection(arrow.points));
    const job: NudgeJob = {
      kind: 'nudge',
      id: blockedArrowId,
      epoch: epochRef.current,
      ampX: dir.x * ARROW_MOTION.nudgeCells * UNIT,
      ampY: dir.y * ARROW_MOTION.nudgeCells * UNIT,
      duration: ARROW_MOTION.nudgeMs,
      elapsed: 0,
      last: performance.now(),
      nodes,
    };

    const run = runRef.current + 1;
    runRef.current = run;
    cancelAnimationFrame(rafRef.current);
    jobRef.current = job;

    const tick = (now: number) => {
      if (run !== runRef.current) return;
      const current = jobRef.current;
      if (!current || current.kind !== 'nudge' || current.id !== job.id) return;
      if (current.epoch !== epochRef.current) return;

      current.elapsed += frameDelta(now, current.last, false);
      current.last = now;
      const sample = sampleNudge(current.elapsed, current.duration, current.ampX, current.ampY);
      paintTranslate(current.nodes, sample.x, sample.y, 1);
      rememberTranslate(current.id, sample.x, sample.y, 1);

      if (!sample.done) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      forgetPose();
      const base = basePathRef.current.get(current.id);
      if (base) resetNode(current.nodes.node, base);
      else paintTranslate(current.nodes, 0, 0, 1);
      jobRef.current = null;
      rafRef.current = 0;
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (runRef.current !== run) return;
      runRef.current += 1;
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      forgetPose();
      const base = basePathRef.current.get(blockedArrowId);
      if (base) resetNode(nodes.node, base);
      if (jobRef.current?.kind === 'nudge') jobRef.current = null;
    };
  }, [blockedTick, blockedArrowId, reducedMotion, rememberTranslate, forgetPose]);

  useLayoutEffect(() => {
    const pose = poseRef.current;
    if (!pose.active) return;
    const nodes = readNodes(groupsRef.current.get(pose.id));
    if (!nodes) return;
    const job = jobRef.current;
    if (job && job.id === pose.id) job.nodes = nodes;

    if (pose.mode === 'snake' && pose.trackPath) {
      writeSnakeFrame(nodes, {
        path: pose.path,
        trackPath: pose.trackPath,
        dashArray: pose.dashArray,
        dashOffset: pose.dashOffset,
        leadPath: pose.leadPath,
        opacity: pose.opacity,
      });
      return;
    }
    paintTranslate(nodes, pose.x, pose.y, pose.opacity);
  });

  const pressArrow = useCallback(
    (id: string) => {
      if (disabled) return;
      setHotId(id);
      window.clearTimeout(hotTimerRef.current);
      hotTimerRef.current = window.setTimeout(() => {
        setHotId((current) => (current === id ? null : current));
      }, ARROW_MOTION.selectMs);
      onTap(id);
    },
    [disabled, onTap]
  );

  return (
    <motion.div
      className="ape-board-frame"
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: ARROW_MOTION.boardEnterSec, ease: [0.22, 1, 0.36, 1] }}
    >
      <svg
        viewBox={`0 0 ${vbW} ${vbH}`}
        className="ape-svg-board"
        role="img"
        aria-label="Arrow puzzle maze"
        overflow="visible"
        shapeRendering="geometricPrecision"
      >
        <defs>
          {(
            [
              [MARKER.default, '#1a1c2c'],
              [MARKER.hint, '#1d4ed8'],
              [MARKER.blocker, '#dc2626'],
            ] as const
          ).map(([id, fill]) => (
            <marker
              key={id}
              id={id}
              viewBox="0 0 10 10"
              refX="9.4"
              refY="5"
              markerWidth="4.8"
              markerHeight="4.8"
              orient="auto"
              markerUnits="strokeWidth"
            >
              <path d="M 0.4 0.4 L 9.6 5 L 0.4 9.6 Z" fill={fill} stroke="none" />
            </marker>
          ))}
        </defs>

        {arrows.map((arrow) => {
          if (arrow.status === 'removed') return null;
          const pts = arrow.points.map((point) => ({ x: point.x + pad, y: point.y + pad }));
          const d = arrowCenterlinePath(pts, UNIT);
          const isHint = hintArrowId === arrow.id;
          const isBlocker = highlightBlockerIds.includes(arrow.id);
          const isHot = hotId === arrow.id;
          const isEscaping = arrow.status === 'escaping';
          const markerId = isBlocker ? MARKER.blocker : isHint ? MARKER.hint : MARKER.default;

          return (
            <g
              key={arrow.id}
              ref={(node) => {
                if (node) {
                  groupsRef.current.set(arrow.id, node);
                  basePathRef.current.set(arrow.id, d);
                } else {
                  groupsRef.current.delete(arrow.id);
                  basePathRef.current.delete(arrow.id);
                }
              }}
              className={cn('ape-arrow', isHot && 'is-hot', isEscaping && 'is-escaping')}
              data-arrow-id={arrow.id}
              data-status={arrow.status}
            >
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={HIT_STROKE}
                strokeLinecap="round"
                strokeLinejoin="miter"
                className="ape-hit"
                onPointerDown={(event) => {
                  if (event.button !== 0) return;
                  event.preventDefault();
                  pressArrow(arrow.id);
                }}
                aria-label={`Arrow path ${arrow.id}`}
              />
              <g
                className={cn(
                  'ape-visual',
                  isBlocker && 'is-blocker',
                  isHint && 'is-hint',
                  isHot && 'is-hot'
                )}
              >
                <path
                  d={d}
                  className="ape-stroke"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  markerEnd={`url(#${markerId})`}
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
                <path
                  d=""
                  className="ape-head-lead"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                  pointerEvents="none"
                />
              </g>
            </g>
          );
        })}
      </svg>
    </motion.div>
  );
}
