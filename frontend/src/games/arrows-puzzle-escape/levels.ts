import { optimalMoveCount, solveRemovalOrder } from './puzzle';
import type { ArrowDef, LevelDef, Point } from './types';

function p(id: string, points: Point[]): ArrowDef {
  return { id, points };
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function generateProcedural(levelId: number): LevelDef {
  const seed = (levelId * 2654435761) >>> 0;
  const rng = mulberry32(seed);
  const width = levelId < 40 ? 28 : 32;
  const height = levelId < 40 ? 36 : 40;
  const count = Math.min(5 + Math.floor(levelId / 3), 14);

  for (let attempt = 0; attempt < 80; attempt++) {
    const occupied = new Set<string>();
    const arrows: ArrowDef[] = [];
    let failed = false;

    for (let i = 0; i < count; i += 1) {
      let placed = false;
      for (let tries = 0; tries < 50; tries += 1) {
        const horiz = rng() > 0.5;
        const len = 2 + Math.floor(rng() * 4);
        const x = 1 + Math.floor(rng() * (width - len - 2));
        const y = 1 + Math.floor(rng() * (height - len - 2));
        const points: Point[] = horiz
          ? [
              { x, y },
              { x: x + len, y },
            ]
          : [
              { x, y },
              { x, y: y + len },
            ];
        const cells = new Set<string>();
        for (let j = 0; j < points.length - 1; j += 1) {
          const a = points[j];
          const b = points[j + 1];
          if (a.x === b.x) {
            for (let yy = Math.min(a.y, b.y); yy <= Math.max(a.y, b.y); yy += 1) cells.add(`${a.x},${yy}`);
          } else {
            for (let xx = Math.min(a.x, b.x); xx <= Math.max(a.x, b.x); xx += 1) cells.add(`${xx},${a.y}`);
          }
        }
        let clash = false;
        cells.forEach((c) => {
          if (occupied.has(c)) clash = true;
        });
        if (clash) continue;
        cells.forEach((c) => occupied.add(c));
        arrows.push({ id: String(i + 1), points });
        placed = true;
        break;
      }
      if (!placed) {
        failed = true;
        break;
      }
    }
    if (failed) continue;
    const def: LevelDef = { id: levelId, width, height, arrows, seed: seed + attempt };
    if (!solveRemovalOrder(def)) continue;
    def.optimalMoves = optimalMoveCount(def) ?? arrows.length;
    return def;
  }

  return finalizeLevel({
    id: levelId,
    width: 24,
    height: 30,
    arrows: [p('1', [{ x: 12, y: 18 }, { x: 12, y: 12 }])],
  });
}

function finalizeLevel(def: LevelDef): LevelDef {
  const solution = solveRemovalOrder(def);
  if (!solution) return generateProcedural(def.id);
  return { ...def, optimalMoves: optimalMoveCount(def) ?? solution.length };
}

function lvl(id: number, width: number, height: number, arrows: ArrowDef[]): LevelDef {
  return finalizeLevel({ id, width, height, arrows });
}

/** Hand-crafted orthogonal paths — verified solvable. */
const PREDEFINED: LevelDef[] = [
  lvl(1, 24, 30, [p('1', [{ x: 12, y: 20 }, { x: 12, y: 14 }])]),
  lvl(2, 24, 30, [
    p('1', [{ x: 8, y: 16 }, { x: 14, y: 16 }]),
    p('2', [{ x: 18, y: 12 }, { x: 18, y: 18 }]),
  ]),
  lvl(3, 28, 34, [
    p('1', [{ x: 6, y: 10 }, { x: 12, y: 10 }, { x: 12, y: 16 }]),
    p('2', [{ x: 16, y: 8 }, { x: 16, y: 14 }]),
    p('3', [{ x: 20, y: 18 }, { x: 14, y: 18 }]),
  ]),
  lvl(4, 28, 34, [
    p('1', [{ x: 5, y: 12 }, { x: 11, y: 12 }]),
    p('2', [{ x: 11, y: 12 }, { x: 11, y: 18 }, { x: 17, y: 18 }]),
    p('3', [{ x: 20, y: 14 }, { x: 20, y: 20 }]),
  ]),
  lvl(5, 32, 40, [
    p('1', [{ x: 8, y: 8 }, { x: 14, y: 8 }, { x: 14, y: 14 }]),
    p('2', [{ x: 18, y: 10 }, { x: 18, y: 16 }]),
    p('3', [{ x: 10, y: 18 }, { x: 16, y: 18 }]),
    p('4', [{ x: 22, y: 12 }, { x: 22, y: 18 }]),
  ]),
  // Reference-style dense upper band + lower band (original layout)
  lvl(6, 36, 48, [
    p('1', [{ x: 6, y: 6 }, { x: 6, y: 12 }, { x: 12, y: 12 }]),
    p('2', [{ x: 14, y: 6 }, { x: 14, y: 10 }, { x: 18, y: 10 }]),
    p('3', [{ x: 20, y: 8 }, { x: 26, y: 8 }]),
    p('4', [{ x: 10, y: 14 }, { x: 16, y: 14 }, { x: 16, y: 18 }]),
    p('5', [{ x: 18, y: 14 }, { x: 18, y: 20 }]),
    p('6', [{ x: 22, y: 12 }, { x: 28, y: 12 }, { x: 28, y: 16 }]),
    p('7', [{ x: 8, y: 22 }, { x: 14, y: 22 }]),
    p('8', [{ x: 16, y: 24 }, { x: 22, y: 24 }]),
    p('9', [{ x: 24, y: 20 }, { x: 24, y: 26 }]),
    p('10', [{ x: 6, y: 32 }, { x: 12, y: 32 }]),
    p('11', [{ x: 14, y: 34 }, { x: 20, y: 34 }]),
    p('12', [{ x: 22, y: 32 }, { x: 28, y: 32 }]),
  ]),
  lvl(7, 32, 40, [
    p('1', [{ x: 4, y: 8 }, { x: 10, y: 8 }, { x: 10, y: 14 }, { x: 16, y: 14 }]),
    p('2', [{ x: 18, y: 6 }, { x: 18, y: 12 }]),
    p('3', [{ x: 20, y: 10 }, { x: 26, y: 10 }]),
    p('4', [{ x: 8, y: 18 }, { x: 14, y: 18 }, { x: 14, y: 24 }]),
    p('5', [{ x: 22, y: 16 }, { x: 22, y: 22 }]),
  ]),
  lvl(8, 34, 42, [
    p('1', [{ x: 5, y: 10 }, { x: 11, y: 10 }]),
    p('2', [{ x: 11, y: 10 }, { x: 11, y: 16 }, { x: 17, y: 16 }]),
    p('3', [{ x: 19, y: 8 }, { x: 19, y: 14 }, { x: 25, y: 14 }]),
    p('4', [{ x: 7, y: 20 }, { x: 13, y: 20 }]),
    p('5', [{ x: 15, y: 22 }, { x: 21, y: 22 }]),
    p('6', [{ x: 24, y: 18 }, { x: 24, y: 24 }]),
  ]),
  lvl(9, 36, 44, [
    p('1', [{ x: 6, y: 7 }, { x: 12, y: 7 }, { x: 12, y: 13 }]),
    p('2', [{ x: 14, y: 9 }, { x: 20, y: 9 }]),
    p('3', [{ x: 22, y: 7 }, { x: 22, y: 13 }, { x: 28, y: 13 }]),
    p('4', [{ x: 10, y: 17 }, { x: 16, y: 17 }, { x: 16, y: 23 }]),
    p('5', [{ x: 18, y: 19 }, { x: 24, y: 19 }]),
    p('6', [{ x: 8, y: 26 }, { x: 14, y: 26 }]),
  ]),
  lvl(10, 36, 46, [
    p('1', [{ x: 4, y: 6 }, { x: 10, y: 6 }, { x: 10, y: 12 }, { x: 16, y: 12 }]),
    p('2', [{ x: 18, y: 8 }, { x: 24, y: 8 }]),
    p('3', [{ x: 26, y: 6 }, { x: 26, y: 12 }]),
    p('4', [{ x: 6, y: 16 }, { x: 12, y: 16 }]),
    p('5', [{ x: 14, y: 14 }, { x: 14, y: 20 }, { x: 20, y: 20 }]),
    p('6', [{ x: 22, y: 16 }, { x: 28, y: 16 }]),
    p('7', [{ x: 8, y: 24 }, { x: 14, y: 24 }, { x: 14, y: 30 }]),
    p('8', [{ x: 18, y: 26 }, { x: 24, y: 26 }]),
  ]),
  lvl(11, 38, 48, [
    p('1', [{ x: 5, y: 8 }, { x: 11, y: 8 }, { x: 11, y: 14 }]),
    p('2', [{ x: 13, y: 10 }, { x: 19, y: 10 }, { x: 19, y: 16 }]),
    p('3', [{ x: 21, y: 8 }, { x: 27, y: 8 }]),
    p('4', [{ x: 7, y: 18 }, { x: 13, y: 18 }]),
    p('5', [{ x: 15, y: 20 }, { x: 21, y: 20 }, { x: 21, y: 26 }]),
    p('6', [{ x: 23, y: 18 }, { x: 29, y: 18 }]),
    p('7', [{ x: 9, y: 28 }, { x: 15, y: 28 }]),
  ]),
  lvl(12, 40, 50, [
    p('1', [{ x: 4, y: 6 }, { x: 10, y: 6 }]),
    p('2', [{ x: 10, y: 6 }, { x: 10, y: 12 }, { x: 16, y: 12 }]),
    p('3', [{ x: 18, y: 8 }, { x: 24, y: 8 }, { x: 24, y: 14 }]),
    p('4', [{ x: 26, y: 10 }, { x: 32, y: 10 }]),
    p('5', [{ x: 6, y: 16 }, { x: 12, y: 16 }, { x: 12, y: 22 }]),
    p('6', [{ x: 14, y: 18 }, { x: 20, y: 18 }]),
    p('7', [{ x: 22, y: 16 }, { x: 22, y: 22 }]),
    p('8', [{ x: 8, y: 26 }, { x: 14, y: 26 }]),
    p('9', [{ x: 16, y: 28 }, { x: 22, y: 28 }]),
  ]),
  lvl(13, 40, 50, [
    p('1', [{ x: 6, y: 5 }, { x: 12, y: 5 }, { x: 12, y: 11 }, { x: 18, y: 11 }]),
    p('2', [{ x: 20, y: 7 }, { x: 26, y: 7 }]),
    p('3', [{ x: 28, y: 5 }, { x: 28, y: 11 }]),
    p('4', [{ x: 8, y: 15 }, { x: 14, y: 15 }]),
    p('5', [{ x: 16, y: 13 }, { x: 16, y: 19 }, { x: 22, y: 19 }]),
    p('6', [{ x: 24, y: 15 }, { x: 30, y: 15 }]),
    p('7', [{ x: 10, y: 23 }, { x: 16, y: 23 }, { x: 16, y: 29 }]),
  ]),
  lvl(14, 42, 52, [
    p('1', [{ x: 5, y: 7 }, { x: 11, y: 7 }]),
    p('2', [{ x: 11, y: 7 }, { x: 11, y: 13 }, { x: 17, y: 13 }]),
    p('3', [{ x: 19, y: 9 }, { x: 25, y: 9 }, { x: 25, y: 15 }]),
    p('4', [{ x: 27, y: 11 }, { x: 33, y: 11 }]),
    p('5', [{ x: 7, y: 17 }, { x: 13, y: 17 }, { x: 13, y: 23 }]),
    p('6', [{ x: 15, y: 19 }, { x: 21, y: 19 }]),
    p('7', [{ x: 23, y: 17 }, { x: 23, y: 23 }]),
    p('8', [{ x: 9, y: 27 }, { x: 15, y: 27 }]),
    p('9', [{ x: 17, y: 29 }, { x: 23, y: 29 }]),
  ]),
  lvl(15, 42, 52, [
    p('1', [{ x: 4, y: 6 }, { x: 10, y: 6 }, { x: 10, y: 12 }, { x: 16, y: 12 }]),
    p('2', [{ x: 18, y: 8 }, { x: 24, y: 8 }]),
    p('3', [{ x: 26, y: 6 }, { x: 26, y: 12 }, { x: 32, y: 12 }]),
    p('4', [{ x: 6, y: 16 }, { x: 12, y: 16 }]),
    p('5', [{ x: 14, y: 14 }, { x: 14, y: 20 }, { x: 20, y: 20 }]),
    p('6', [{ x: 22, y: 16 }, { x: 28, y: 16 }]),
    p('7', [{ x: 8, y: 24 }, { x: 14, y: 24 }, { x: 14, y: 30 }]),
    p('8', [{ x: 16, y: 26 }, { x: 22, y: 26 }]),
    p('9', [{ x: 24, y: 24 }, { x: 30, y: 24 }]),
  ]),
];

const PREDEFINED_BY_ID = new Map(PREDEFINED.map((l) => [l.id, l]));

export function getLevel(levelId: number): LevelDef {
  const id = Math.max(1, Math.floor(levelId));
  const preset = PREDEFINED_BY_ID.get(id);
  if (preset) {
    return {
      ...preset,
      arrows: preset.arrows.map((ar) => ({ ...ar, points: ar.points.map((pt) => ({ ...pt })) })),
    };
  }
  return generateProcedural(id);
}

export const MAX_PREDEFINED = PREDEFINED.length;
