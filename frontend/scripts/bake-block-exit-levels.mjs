import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '../src/games/block-exit');
const { blocksFromDefs, canSlide, maxSlide } = await import(join(root, 'puzzle.ts'));
const { solvePuzzle } = await import(join(root, 'solver.ts'));

const WIDTH = 6;
const HEIGHT = 6;
const MAX_STATES = 20000;

const EXIT_ROWS = [2, 0, 4, 1, 5, 3];
const ROW_OFFSET = { easy: 0, medium: 1, hard: 2, expert: 3 };
const TARGET_COLS = [0, 1, 0, 2, 1, 0, 2, 1, 0, 2, 1, 0, 2, 1, 0, 2, 0, 1, 2, 0];

const TIERS = [
  { difficulty: 'easy', baseBlocks: 3, every: 5, baseMin: 3, minEvery: 4, spread: 3 },
  { difficulty: 'medium', baseBlocks: 5, every: 4, baseMin: 5, minEvery: 5, spread: 5 },
  { difficulty: 'hard', baseBlocks: 6, every: 4, baseMin: 7, minEvery: 5, spread: 5 },
  { difficulty: 'expert', baseBlocks: 8, every: 4, baseMin: 8, minEvery: 5, spread: 6 },
];

function makeRand(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffle(items, rand) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function cellsOf(piece) {
  const cells = [];
  for (let i = 0; i < piece.length; i += 1) {
    if (piece.orientation === 'h') cells.push([piece.row, piece.col + i]);
    else cells.push([piece.row + i, piece.col]);
  }
  return cells;
}

function fits(piece) {
  return cellsOf(piece).every(([row, col]) => row >= 0 && col >= 0 && row < HEIGHT && col < WIDTH);
}

const POOL = [];
for (let row = 0; row < HEIGHT; row += 1) {
  for (let col = 0; col < WIDTH; col += 1) {
    for (const length of [2, 3]) {
      for (const orientation of ['h', 'v']) {
        const piece = { row, col, length, orientation };
        if (fits(piece)) POOL.push(piece);
      }
    }
  }
}

function fingerprint(blocks) {
  return blocks
    .map((block) => `${block.isTarget ? 'T' : 'o'}:${block.orientation}:${block.length}:${block.row},${block.col}`)
    .sort()
    .join('|');
}

function stepsToExit(target) {
  return WIDTH - target.length + 1 - target.col;
}

function coversExitLane(piece, target) {
  return cellsOf(piece).some(([row, col]) => row === target.row && col >= target.col + target.length);
}

function occupiedSet(blocks) {
  const taken = new Set();
  for (const block of blocks) {
    for (const [row, col] of cellsOf(block)) taken.add(`${row},${col}`);
  }
  return taken;
}

function clashes(taken, piece) {
  return cellsOf(piece).some(([row, col]) => taken.has(`${row},${col}`));
}

function claim(taken, piece) {
  for (const [row, col] of cellsOf(piece)) taken.add(`${row},${col}`);
}

function solve(blocks, exitRow) {
  const level = {
    width: WIDTH,
    height: HEIGHT,
    exitRow,
    blocks,
    optimalMoves: 0,
    globalId: 1,
    difficulty: 'easy',
    levelIndex: 1,
  };
  return solvePuzzle(blocksFromDefs(blocks), level, MAX_STATES).optimalMoves;
}

function obstacleCanMove(blocks, exitRow) {
  const live = blocksFromDefs(blocks);
  return live.some(
    (block) =>
      !block.isTarget &&
      (canSlide(live, block.id, 1, WIDTH, HEIGHT, exitRow) ||
        canSlide(live, block.id, -1, WIDTH, HEIGHT, exitRow))
  );
}

function buildCandidate(rand, spec) {
  const maxCol = WIDTH - spec.targetLength - 1;
  const target = {
    id: 't',
    row: spec.exitRow,
    col: Math.min(spec.targetCol, maxCol),
    length: spec.targetLength,
    orientation: 'h',
    isTarget: true,
  };
  if (target.col < 0 || target.col + target.length > WIDTH) return null;
  const blocks = [target];
  const taken = occupiedSet(blocks);
  const lane = shuffle(POOL.filter((piece) => coversExitLane(piece, target)), rand);
  const gate = lane.find((piece) => !clashes(taken, piece));
  if (!gate) return null;
  blocks.push({ id: 'b1', ...gate });
  claim(taken, gate);

  for (const piece of shuffle(POOL, rand)) {
    if (blocks.length >= spec.blockCount) break;
    if (clashes(taken, piece)) continue;
    blocks.push({ id: `b${blocks.length}`, ...piece });
    claim(taken, piece);
  }
  if (blocks.length < spec.blockCount) return null;
  const hasHorizontal = blocks.some((block) => !block.isTarget && block.orientation === 'h');
  const hasVertical = blocks.some((block) => block.orientation === 'v');
  const hasLong = blocks.some((block) => block.length === 3);
  const hasShort = blocks.some((block) => block.length === 2);
  if (!hasHorizontal || !hasVertical || !hasLong || !hasShort) return null;

  const live = blocksFromDefs(blocks);
  const free = maxSlide(live, 't', 1, WIDTH, HEIGHT, target.row);
  if (free >= stepsToExit(target)) return null;
  if (!obstacleCanMove(blocks, target.row)) return null;
  const optimal = solve(blocks, target.row);
  if (optimal == null || optimal < spec.minOpt || optimal > spec.maxOpt) return null;
  return { blocks, optimal };
}

function specsForTier(tier, tierIndex) {
  const specs = [];
  for (let index = 0; index < 20; index += 1) {
    const exitRow = EXIT_ROWS[(index + ROW_OFFSET[tier.difficulty]) % EXIT_ROWS.length];
    const blockCount = Math.min(12, tier.baseBlocks + Math.floor(index / tier.every));
    const minOpt = tier.baseMin + Math.floor(index / tier.minEvery);
    const targetLength = index >= 8 && index % 3 === 0 ? 3 : 2;
    specs.push({
      difficulty: tier.difficulty,
      index,
      seed: 50011 * (tierIndex * 20 + index + 1) + 91,
      exitRow,
      blockCount,
      minOpt,
      maxOpt: minOpt + tier.spread,
      targetLength,
      targetCol: TARGET_COLS[index],
    });
  }
  return specs;
}

function relax(spec, attempt) {
  const phase = Math.floor(attempt / 80);
  return {
    ...spec,
    minOpt: spec.minOpt,
    maxOpt: spec.maxOpt + phase * 2,
    blockCount: spec.blockCount,
  };
}

const seen = new Set();
const pack = {};

for (let tierIndex = 0; tierIndex < TIERS.length; tierIndex += 1) {
  const tier = TIERS[tierIndex];
  pack[tier.difficulty] = [];
  for (const spec of specsForTier(tier, tierIndex)) {
    let chosen = null;
    let used = null;
    for (let attempt = 0; attempt < 400 && !chosen; attempt += 1) {
      const rand = makeRand(spec.seed + attempt * 104729);
      const next = relax(spec, attempt);
      const candidate = buildCandidate(rand, next);
      if (!candidate) continue;
      const key = fingerprint(candidate.blocks);
      if (seen.has(key)) continue;
      chosen = candidate;
      used = next;
      seen.add(key);
    }
    if (!chosen || !used) {
      throw new Error(`Could not generate ${spec.difficulty} level ${spec.index + 1}`);
    }
    pack[tier.difficulty].push(chosen.blocks);
    const empty = WIDTH * HEIGHT - chosen.blocks.reduce((sum, block) => sum + block.length, 0);
    console.log(
      `${spec.difficulty} ${String(spec.index + 1).padStart(2, ' ')} exit ${spec.exitRow} blocks ${chosen.blocks.length} empty ${empty} par ${chosen.optimal} len ${used.targetLength}`
    );
  }
}

const outPath = join(root, 'levels-baked.json');
writeFileSync(outPath, JSON.stringify(pack, null, 2));
console.log('wrote', outPath, 'unique', seen.size);
