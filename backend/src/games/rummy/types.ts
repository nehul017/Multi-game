/**
 * 13-card Indian Points Rummy.
 * Rule differences live in `RummyRules` (see rules.ts). This file only defines data shapes.
 */

export const RUMMY_GAME_TYPE = 'rummy';
export const RUMMY_HAND_SIZE = 13;
export const RUMMY_MIN_PLAYERS = 2;
export const RUMMY_MAX_PLAYERS = 6;

export const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'] as const;
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
export type BotDifficulty = 'easy' | 'medium' | 'hard';
export type MeldKind = 'pure' | 'impure' | 'set';
export type TurnPhase = 'draw' | 'discard';
export type RummyFormat = 'points' | 'pool' | 'deals';
export type MatchPhase = 'playing' | 'between' | 'finished';

export interface RummyCard {
  id: string;
  suit: Suit | 'joker';
  rank: Rank | 'JOKER';
  deck: number;
  printedJoker: boolean;
}

export interface RummyRules {
  /** Cards dealt to each player. Fixed at 13 for this variant. */
  handSize: number;
  printedJokersPerDeck: number;
  /** 'auto' uses 1 deck for 2 players and 2 decks for 3–6. */
  deckCount: number | 'auto';
  minSequences: number;
  minPureSequences: number;
  minSetSize: number;
  maxSetSize: number;
  /** A set needs this many natural cards. Jokers fill the rest. */
  minNaturalCardsInSet: number;
  /** An impure sequence needs this many natural cards. */
  minNaturalCardsInImpureSequence: number;
  /** 'auto' allows duplicate suits only when two decks are in use. */
  allowSameSuitInSet: boolean | 'auto';
  /**
   * Ace may be low (A-2-3) or high (Q-K-A). Wrapping (K-A-2) is never legal
   * in this variant, so this flag stays false.
   */
  aceWraps: false;
  pointCap: number;
  firstDropPoints: number;
  middleDropPoints: number;
  invalidDeclarationPoints: number;
  /** Other players score this many points when a declaration is rejected. */
  invalidDeclarationOpponentPoints: number;
  /** Printed jokers and wild-rank cards cannot be taken from the discard pile. */
  canDrawDiscardedJoker: false;
  reshuffleDiscard: boolean;
  maxReshuffles: number;
  /** 0 disables the server turn clock. */
  turnTimeoutMs: number;
  facePoints: number;
}

export interface RummyGroup {
  kind: MeldKind;
  cards: RummyCard[];
}

export interface RummySeatPublic {
  seat: number;
  playerId: string;
  cardCount: number;
  isBot: boolean;
  dropped: boolean;
  eliminated: boolean;
  isDealer: boolean;
  score: number | null;
  total: number;
}

export interface RummyReveal {
  playerId: string;
  hand: RummyCard[];
  groups: RummyGroup[];
  ungrouped: RummyCard[];
  score: number;
  total: number;
  dropped: boolean;
  reason: string;
}

export interface RummyPublicBoard {
  variant: 'indian-points-13';
  format: RummyFormat;
  pointValue: number;
  poolLimit: number;
  dealCount: number;
  dealNumber: number;
  phase: MatchPhase;
  turnPhase: TurnPhase;
  seats: RummySeatPublic[];
  currentSeat: number;
  dealerSeat: number;
  wildRank: Rank | null;
  wildIndicator: RummyCard | null;
  openTop: RummyCard | null;
  openCount: number;
  closedCount: number;
  reshuffles: number;
  turnDeadline: number | null;
  turnTimeoutMs: number;
  lastEvent: { type: string; playerId: string } | null;
  winnerId: string | null;
  dealWinnerId: string | null;
  winReason: string | null;
  declarationNotes: string[];
  tiedPlayerIds: string[];
  scores: Record<string, number> | null;
  totals: Record<string, number>;
  revealed: RummyReveal[] | null;
  deckCount: number;
  playerCount: number;
  botThinkingSeat: number | null;
}

export interface RummyAuthorizedBoard extends RummyPublicBoard {
  mySeat: number | null;
  myHand: RummyCard[];
  suggestedGroups: RummyGroup[];
  ungrouped: RummyCard[];
  myDeadwood: number | null;
  legalActions: string[];
  canDeclare: boolean;
  declareCardIds: string[];
}

export interface RummyBotView {
  playerId: string;
  seat: number;
  hand: RummyCard[];
  phase: TurnPhase;
  openTop: RummyCard | null;
  wildRank: Rank | null;
  difficulty: BotDifficulty;
  rules: RummyRules;
}

export interface RummySettings {
  deckSeed?: string;
  dealerSeat?: number;
  firstSeat?: number;
  botDifficulty?: BotDifficulty;
  rules?: Partial<RummyRules>;
  seatCount?: number;
  format?: RummyFormat;
  pointValue?: number;
  poolLimit?: number;
  dealCount?: number;
  /** Pause between pool and deals hands. 0 lets tests advance manually. */
  betweenDealMs?: number;
  /** Ordered deck. When set, shuffle is skipped. */
  testDeck?: RummyCard[];
  /** Skip the normal deal and seat these hands. Used by tests. */
  testHands?: RummyCard[][];
  testClosed?: RummyCard[];
  testOpen?: RummyCard[];
  testIndicator?: RummyCard;
}
