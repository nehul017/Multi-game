'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { maxSlide, resolveExitRow, snapSlideDelta } from '../puzzle';
import type { Block, HintMove, LevelDef } from '../types';

interface BlockBoardProps {
  level: LevelDef;
  blocks: Block[];
  hintHighlight: HintMove | null;
  disabled?: boolean;
  reducedMotion?: boolean;
  feedbackTick?: number;
  onSlide: (blockId: string, delta: number) => void;
}

const GAP = 4;
const PAD = 12;

interface DragState {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  orientation: 'h' | 'v';
  pitch: number;
  maxPos: number;
  maxNeg: number;
}

export function BlockBoard({
  level,
  blocks,
  hintHighlight,
  disabled,
  reducedMotion,
  onSlide,
}: BlockBoardProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [cell, setCell] = useState(40);
  const cellRef = useRef(cell);
  cellRef.current = cell;

  const blocksRef = useRef(blocks);
  blocksRef.current = blocks;
  const levelRef = useRef(level);
  levelRef.current = level;
  const onSlideRef = useRef(onSlide);
  onSlideRef.current = onSlide;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const dragRef = useRef<DragState | null>(null);
  const offsetRef = useRef(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [dragPx, setDragPx] = useState(0);

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const measure = () => {
      if (dragRef.current) return;
      const available = el.clientWidth;
      if (available < 80) return;
      const cols = level.width;
      const fitted = Math.floor((available - PAD - cols * GAP) / (cols + 1));
      const next = Math.max(22, Math.min(56, fitted));
      setCell((prev) => (prev === next ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [level.width]);

  const endDrag = useCallback((commit: boolean, pointerId?: number) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (pointerId != null && pointerId !== drag.pointerId) return;
    const px = offsetRef.current;
    dragRef.current = null;
    offsetRef.current = 0;
    setDragPx(0);
    setActiveId(null);
    if (!commit || disabledRef.current) return;
    const cells = snapSlideDelta(px, drag.pitch, drag.maxPos, drag.maxNeg);
    if (cells !== 0) onSlideRef.current(drag.id, cells);
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      if (e.cancelable) e.preventDefault();
      const raw = drag.orientation === 'h' ? e.clientX - drag.startX : e.clientY - drag.startY;
      const limit = drag.pitch;
      const px = Math.max(-drag.maxNeg * limit, Math.min(drag.maxPos * limit, raw));
      offsetRef.current = px;
      setDragPx(px);
    };
    const onUp = (e: PointerEvent) => endDrag(true, e.pointerId);
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    return () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
    };
  }, [endDrag]);

  const onPointerDown = (block: Block, e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || e.button !== 0 || dragRef.current) return;
    const levelNow = levelRef.current;
    const blocksNow = blocksRef.current;
    const exitRow = resolveExitRow(levelNow, blocksNow);
    const pitch = cellRef.current + GAP;
    dragRef.current = {
      id: block.id,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      orientation: block.orientation,
      pitch,
      maxPos: maxSlide(blocksNow, block.id, 1, levelNow.width, levelNow.height, exitRow),
      maxNeg: maxSlide(blocksNow, block.id, -1, levelNow.width, levelNow.height, exitRow),
    };
    offsetRef.current = 0;
    setActiveId(block.id);
    setDragPx(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* Document listeners still follow the pointer if capture is unavailable. */
    }
  };

  const onKeyDown = (block: Block, e: React.KeyboardEvent) => {
    if (disabled) return;
    const map: Record<string, number> = {
      ArrowLeft: block.orientation === 'h' ? -1 : 0,
      ArrowRight: block.orientation === 'h' ? 1 : 0,
      ArrowUp: block.orientation === 'v' ? -1 : 0,
      ArrowDown: block.orientation === 'v' ? 1 : 0,
    };
    const delta = map[e.key];
    if (!delta) return;
    e.preventDefault();
    onSlide(block.id, delta);
  };

  const pitch = cell + GAP;
  const exitRow = resolveExitRow(level, blocks);
  const boardWidth = PAD + (level.width + 1) * cell + level.width * GAP;
  const boardHeight = PAD * 2 + level.height * cell + (level.height - 1) * GAP;

  return (
    <div className="bex-board-wrap" ref={wrapRef}>
      <div
        className="bex-board"
        role="grid"
        aria-label="Sliding puzzle board"
        style={{ width: boardWidth, height: boardHeight }}
      >
        {Array.from({ length: level.height }).map((_, r) =>
          Array.from({ length: level.width }).map((__, c) => (
            <div
              key={`cell-${r}-${c}`}
              className="bex-cell"
              style={{
                left: PAD + c * pitch,
                top: PAD + r * pitch,
                width: cell,
                height: cell,
              }}
              aria-hidden
            />
          ))
        )}
        <div
          className="bex-exit"
          style={{
            left: PAD + level.width * pitch,
            top: PAD + exitRow * pitch,
            width: cell,
            height: cell,
          }}
          data-exit-row={exitRow}
          aria-label="Exit"
        />
        {blocks.map((block) => {
          const isHint = hintHighlight?.blockId === block.id;
          const isDragging = activeId === block.id;
          const shift = isDragging ? dragPx : 0;
          const alongRow = block.orientation === 'h';
          const exited =
            Boolean(block.isTarget) &&
            alongRow &&
            block.row === exitRow &&
            block.col + block.length > level.width;
          const width =
            alongRow ? block.length * cell + (block.length - 1) * GAP : cell;
          const height =
            alongRow ? cell : block.length * cell + (block.length - 1) * GAP;
          return (
            <button
              type="button"
              key={block.id}
              className={`bex-block ${block.isTarget ? 'bex-block-target' : ''} ${isHint ? 'bex-block-hint' : ''} ${isDragging ? 'is-dragging' : ''} ${exited ? 'bex-block-exiting' : ''}`}
              style={{
                left: PAD + block.col * pitch + (alongRow ? shift : 0),
                top: PAD + block.row * pitch + (alongRow ? 0 : shift),
                width,
                height,
                background: block.color,
                transition: isDragging || reducedMotion ? 'none' : undefined,
              }}
              data-orientation={block.orientation}
              data-row={block.row}
              data-col={block.col}
              onPointerDown={(e) => onPointerDown(block, e)}
              onKeyDown={(e) => onKeyDown(block, e)}
              onContextMenu={(e) => e.preventDefault()}
              disabled={disabled}
              aria-label={block.isTarget ? 'Target block' : `Block ${block.id}`}
            >
              <span className="bex-block-shine" aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}
