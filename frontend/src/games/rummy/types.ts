export type Suit = 'hearts' | 'diamonds' | 'clubs' | 'spades' | 'joker';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K' | 'JOKER';
export type MeldKind = 'pure' | 'impure' | 'set';
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type RummyFormat = 'points' | 'pool' | 'deals';

export interface RummyCard {
  id: string;
  suit: Suit;
  rank: Rank;
  deck: number;
  printedJoker: boolean;
}

export interface RummyGroup {
  kind: MeldKind;
  cards: RummyCard[];
}

export interface RummySeat {
  seat: number;
  playerId: string;
  cardCount: number;
  isBot: boolean;
  dropped: boolean;
  eliminated?: boolean;
  isDealer: boolean;
  score: number | null;
  total?: number;
}

export interface RummyReveal {
  playerId: string;
  hand: RummyCard[];
  groups: RummyGroup[];
  ungrouped: RummyCard[];
  score: number;
  total?: number;
  dropped: boolean;
  reason: string;
}

export interface RummyBoard {
  variant: 'indian-points-13' | 'indian-rummy';
  format?: RummyFormat;
  pointValue?: number;
  poolLimit?: number;
  dealCount?: number;
  dealNumber?: number;
  phase: 'playing' | 'between' | 'finished';
  turnPhase: 'draw' | 'discard';
  seats: RummySeat[];
  currentSeat: number;
  dealerSeat: number;
  wildRank: string | null;
  wildIndicator: RummyCard | null;
  openTop: RummyCard | null;
  openCount: number;
  closedCount: number;
  reshuffles: number;
  turnDeadline: number | null;
  turnTimeoutMs: number;
  lastEvent: { type: string; playerId: string } | null;
  winnerId: string | null;
  dealWinnerId?: string | null;
  winReason: string | null;
  declarationNotes?: string[];
  tiedPlayerIds: string[];
  scores: Record<string, number> | null;
  totals?: Record<string, number>;
  revealed: RummyReveal[] | null;
  deckCount: number;
  playerCount: number;
  botThinkingSeat: number | null;
  mySeat?: number | null;
  myHand?: RummyCard[];
  suggestedGroups?: RummyGroup[];
  ungrouped?: RummyCard[];
  myDeadwood?: number | null;
  legalActions?: string[];
  canDeclare?: boolean;
  declareCardIds?: string[];
}

export const readRummyBoard = (value: unknown): RummyBoard | null => {
  if (!value || typeof value !== 'object') return null;
  const board = value as RummyBoard;
  if ((board.variant !== 'indian-points-13' && board.variant !== 'indian-rummy') || !Array.isArray(board.seats)) return null;
  return board;
};

export const suitSymbol = (suit: string): string => {
  if (suit === 'hearts') return '♥';
  if (suit === 'diamonds') return '♦';
  if (suit === 'clubs') return '♣';
  if (suit === 'spades') return '♠';
  return 'Joker';
};

export const isRedSuit = (suit: string): boolean => suit === 'hearts' || suit === 'diamonds';

export const formatTitle = (format?: RummyFormat, poolLimit?: number, dealCount?: number): string => {
  if (format === 'pool') return `Pool ${poolLimit || 101}`;
  if (format === 'deals') return `Deals ${dealCount || 2}`;
  return 'Points';
};
