export type Orientation = 'h' | 'v';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export type GameStatus = 'entry' | 'level-select' | 'playing' | 'paused' | 'completed';

export interface BlockDef {
  id: string;
  row: number;
  col: number;
  length: 2 | 3;
  orientation: Orientation;
  isTarget?: boolean;
  color?: string;
}

export interface Block extends BlockDef {
  color: string;
}

export interface LevelDef {
  globalId: number;
  difficulty: Difficulty;
  levelIndex: number;
  width: number;
  height: number;
  exitRow: number;
  blocks: BlockDef[];
  optimalMoves: number;
}

export interface LevelProgress {
  completed: boolean;
  bestMoves: number | null;
  bestTimeMs: number | null;
  bestStars: number;
}

export interface HintMove {
  blockId: string;
  delta: number;
  newRow: number;
  newCol: number;
}

export interface BlockExitSnapshot {
  status: GameStatus;
  difficulty: Difficulty;
  levelIndex: number;
  globalId: number;
  level: LevelDef;
  blocks: Block[];
  initialBlocks: Block[];
  moves: number;
  optimalMoves: number;
  hintsLeft: number;
  hintHighlight: HintMove | null;
  startedAt: number;
  elapsedMs: number;
  undoStack: Block[][];
  stars: number | null;
  soundOn: boolean;
  reducedMotion: boolean;
  maxUnlocked: Record<Difficulty, number>;
  totalStars: number;
  levelsCompleted: number;
  feedback: { kind: 'invalid' | 'win'; tick: number } | null;
  howToPlayOpen: boolean;
}