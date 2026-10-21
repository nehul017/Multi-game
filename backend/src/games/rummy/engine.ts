import { GameEngine, GameState } from '../engine';
import { isBotPlayerId } from '../ludo-bot';
import { discardChoice } from './bot/strategy';
import { cloneCard, isJokerLike, isPrintedJoker, orderByIds, sameIds, sortByRank, sortBySuit } from './cards';
import { createSecureRng, createSeededRng, createShuffledDeck, type Rng } from './deck';
import { analyzeHand, analyzeHandCached, explainHand } from './melds';
import { resolveMatchConfig, resolveRummyRules, type ResolvedRummyRules } from './rules';
import type {
  BotDifficulty,
  MatchPhase,
  Rank,
  RummyAuthorizedBoard,
  RummyBotView,
  RummyCard,
  RummyFormat,
  RummyPublicBoard,
  RummyReveal,
  RummySettings,
  TurnPhase,
} from './types';
import { RUMMY_MAX_PLAYERS, RUMMY_MIN_PLAYERS } from './types';

const REJECT = {
  TURN: 'It is not your turn.',
  PHASE: 'That action is not available right now.',
  CARD: 'That card is not in your hand.',
  OPEN: 'You cannot take that discard.',
  OVER: 'This match is already over.',
  PLAYER: 'You are not seated at this table.',
  DROP: 'You can only drop before drawing.',
  ORDER: 'Those cards do not match your hand.',
} as const;

export class Rummy extends GameEngine {
  private readonly rules: ResolvedRummyRules;
  private readonly difficulty: BotDifficulty;
  private readonly format: RummyFormat;
  private readonly pointValue: number;
  private readonly poolLimit: number;
  private readonly dealCount: number;
  private readonly betweenDealMs: number;
  private deckSeed: string;
  private rng: Rng;
  private hands: RummyCard[][];
  private closed: RummyCard[];
  private open: RummyCard[];
  private indicator: RummyCard | null;
  private wildRank: Rank | null;
  private dealerSeat: number;
  private currentSeat: number;
  private turnPhase: TurnPhase;
  private phase: MatchPhase;
  private dealNumber: number;
  private dropped: boolean[];
  private eliminated: boolean[];
  private inDeal: boolean[];
  private hasCompletedTurn: boolean[];
  private scores: Record<string, number>;
  private cumulative: Record<string, number>;
  private dropReason: Array<string | null>;
  private over: boolean;
  private winnerId: string | null;
  private dealWinnerId: string | null;
  private winReason: string | null;
  private declarationNotes: string[];
  private tiedIds: string[];
  private reshuffles: number;
  private lastRejectReason: string | null;
  private lastEvent: { type: string; playerId: string } | null;
  private botThinkingSeat: number | null;
  private turnDeadline: number | null;
  private seenActions = new Set<string>();
  private duplicateReplay = false;
  private readonly deckCount: number;

  constructor(players: string[], settings: RummySettings = {}) {
    const unique = [...new Set(players)].slice(0, RUMMY_MAX_PLAYERS);
    super(unique);
    this.rules = resolveRummyRules(settings.rules, unique.length);
    const match = resolveMatchConfig(settings);
    this.format = match.format;
    this.pointValue = match.pointValue;
    this.poolLimit = match.poolLimit;
    this.dealCount = match.dealCount;
    this.betweenDealMs = match.betweenDealMs;
    this.deckCount = this.rules.deckCount;
    this.difficulty = settings.botDifficulty || 'medium';
    this.deckSeed = settings.deckSeed || '';
    this.rng = createSecureRng();
    this.hands = unique.map(() => []);
    this.closed = [];
    this.open = [];
    this.indicator = null;
    this.wildRank = null;
    this.dealerSeat = settings.dealerSeat ?? 0;
    this.currentSeat = 0;
    this.turnPhase = 'draw';
    this.phase = 'playing';
    this.dealNumber = 1;
    this.dropped = unique.map(() => false);
    this.eliminated = unique.map(() => false);
    this.inDeal = unique.map(() => true);
    this.hasCompletedTurn = unique.map(() => false);
    this.scores = {};
    this.cumulative = Object.fromEntries(unique.map((id) => [id, 0]));
    this.dropReason = unique.map(() => null);
    this.over = false;
    this.winnerId = null;
    this.dealWinnerId = null;
    this.winReason = null;
    this.declarationNotes = [];
    this.tiedIds = [];
    this.reshuffles = 0;
    this.lastRejectReason = null;
    this.lastEvent = null;
    this.botThinkingSeat = null;
    this.turnDeadline = null;
    this.initGame(settings);
  }

  initGame(settings: RummySettings = {}): void {
    const count = this.state.players.length;
    if (count < RUMMY_MIN_PLAYERS || count > RUMMY_MAX_PLAYERS) {
      this.state.status = 'waiting';
      this.sync();
      return;
    }
    this.openDeal(settings, true);
  }

  isBetweenDeals(): boolean {
    return this.phase === 'between' && !this.over;
  }

  makeMove(player: string, move: Record<string, unknown>): boolean {
    if (typeof move.actionId === 'string' && move.actionId && this.seenActions.has(move.actionId)) {
      this.duplicateReplay = true;
      return true;
    }
    const action = String(move.action || '');
    const seat = this.state.players.indexOf(player);
    if (seat < 0) return this.reject(REJECT.PLAYER);
    if (this.over || this.state.status !== 'playing') return this.reject(REJECT.OVER);

    let accepted = false;
    if (action === 'sort') accepted = this.applySort(seat, String(move.mode || 'suit'));
    else if (action === 'reorder') accepted = this.applyReorder(seat, move.cardIds);
    else if (action === 'next-deal') accepted = this.startNextDeal();
    else if (this.phase !== 'playing') return this.reject(REJECT.PHASE);
    else if (this.dropped[seat] || this.eliminated[seat]) return this.reject(REJECT.PLAYER);
    else if (seat !== this.currentSeat) return this.reject(REJECT.TURN);
    else if (action === 'draw-closed') accepted = this.applyDrawClosed(seat);
    else if (action === 'draw-open') accepted = this.applyDrawOpen(seat);
    else if (action === 'discard') accepted = this.applyDiscard(seat, String(move.cardId || ''));
    else if (action === 'declare') accepted = this.applyDeclare(seat, String(move.cardId || ''));
    else if (action === 'drop') accepted = this.applyDrop(seat, 'drop');
    else if (action === 'timeout') accepted = this.applyTimeout(seat);
    else return this.reject('Unknown action.');

    if (!accepted) return false;
    if (typeof move.actionId === 'string' && move.actionId) {
      this.seenActions.add(move.actionId);
      if (this.seenActions.size > 400) {
        const first = this.seenActions.values().next().value;
        if (first) this.seenActions.delete(first);
      }
    }
    return true;
  }

  validateMove(player: string, move: Record<string, unknown>): boolean {
    const seat = this.state.players.indexOf(player);
    if (seat < 0 || this.over) return false;
    const action = String(move.action || '');
    if (this.phase === 'between') return action === 'next-deal' || action === 'sort' || action === 'reorder' || action === 'timeout';
    if (action === 'sort' || action === 'reorder') return true;
    if (seat !== this.currentSeat || this.dropped[seat] || this.eliminated[seat]) return false;
    if (action === 'draw-closed') return this.turnPhase === 'draw';
    if (action === 'draw-open') return this.turnPhase === 'draw' && this.canTakeOpen();
    if (action === 'discard' || action === 'declare') return this.turnPhase === 'discard';
    if (action === 'drop') return this.turnPhase === 'draw';
    if (action === 'timeout') return true;
    return false;
  }

  checkWin(): string | null {
    return this.winnerId;
  }

  checkDraw(): boolean {
    return this.over && !this.winnerId;
  }

  getValidMoves(player: string): Record<string, unknown>[] {
    const seat = this.state.players.indexOf(player);
    if (seat < 0 || this.over) return [];
    return this.legalActions(seat).map((action) => ({ action }));
  }

  eliminatePlayer(playerId: string): void {
    const seat = this.state.players.indexOf(playerId);
    if (seat < 0 || this.over || this.dropped[seat] || this.state.status !== 'playing') return;
    this.applyDrop(seat, 'left');
  }

  getAuthorizedState(viewerId: string | null): GameState {
    const state = this.getGameState();
    const publicBoard = state.board as RummyPublicBoard;
    const seat = viewerId ? this.state.players.indexOf(viewerId) : -1;
    const hand = seat >= 0 ? this.hands[seat].map(cloneCard) : [];
    const analysis = seat >= 0 ? analyzeHandCached(hand, this.wildRank, this.rules) : null;
    const declareCardIds =
      this.phase === 'playing' && seat === this.currentSeat && this.turnPhase === 'discard' && !this.over
        ? this.declareOptions(hand)
        : [];
    const board: RummyAuthorizedBoard = {
      ...publicBoard,
      mySeat: seat >= 0 ? seat : null,
      myHand: hand,
      suggestedGroups: analysis?.groups || [],
      ungrouped: analysis?.ungrouped || [],
      myDeadwood: analysis ? analysis.cappedScore : null,
      legalActions: this.legalActions(seat),
      canDeclare: declareCardIds.length > 0,
      declareCardIds,
    };
    return { ...state, board };
  }

  getBotView(playerId: string): RummyBotView | null {
    const seat = this.state.players.indexOf(playerId);
    if (this.phase !== 'playing' || seat < 0 || this.over || this.dropped[seat] || seat !== this.currentSeat) return null;
    return {
      playerId,
      seat,
      hand: this.hands[seat].map(cloneCard),
      phase: this.turnPhase,
      openTop: this.openTop(),
      wildRank: this.wildRank,
      difficulty: this.difficulty,
      rules: this.rules,
    };
  }

  getCardInventory(): string[] {
    const ids = [...this.hands.flat(), ...this.closed, ...this.open].map((card) => card.id);
    if (this.indicator) ids.push(this.indicator.id);
    return ids;
  }

  refreshTurnDeadline(): void {
    if (this.over) {
      this.turnDeadline = null;
      this.sync();
      return;
    }
    const budget = this.phase === 'between' ? this.betweenDealMs : this.rules.turnTimeoutMs;
    this.turnDeadline = budget > 0 ? Date.now() + budget : null;
    this.sync();
  }

  msUntilTimeout(): number | null {
    if (this.over || this.turnDeadline == null) return null;
    return Math.max(0, this.turnDeadline - Date.now());
  }

  setBotThinking(playerId: string | null): void {
    const seat = playerId ? this.state.players.indexOf(playerId) : -1;
    this.botThinkingSeat = seat >= 0 ? seat : null;
    this.sync();
  }

  getLastRejectReason(): string | null {
    return this.lastRejectReason;
  }

  takeDuplicateReplay(): boolean {
    const duplicate = this.duplicateReplay;
    this.duplicateReplay = false;
    return duplicate;
  }

  getDeckSeed(): string {
    return this.deckSeed;
  }

  getDifficulty(): BotDifficulty {
    return this.difficulty;
  }

  private openDeal(settings: RummySettings | null, first: boolean): void {
    const count = this.state.players.length;
    const active = this.activeSeatList();
    if (active.length < RUMMY_MIN_PLAYERS) {
      this.finishByLowest(active);
      return;
    }

    this.inDeal = this.state.players.map((_, seat) => !this.eliminated[seat]);
    this.hands = this.state.players.map(() => []);
    this.dropped = this.eliminated.map((value) => value);
    this.hasCompletedTurn = this.state.players.map(() => false);
    this.scores = {};
    this.dropReason = this.state.players.map(() => null);
    this.reshuffles = 0;
    this.over = false;
    this.phase = 'playing';
    this.winnerId = null;
    this.tiedIds = [];
    if (first) this.declarationNotes = [];

    if (first && settings?.testHands?.length) {
      this.installTestDeal(settings);
    } else {
      if (!first) this.dealerSeat = this.nextActive(this.dealerSeat);
      else this.dealerSeat = ((settings?.dealerSeat ?? this.dealerSeat) || 0) % count;
      const requested = first ? settings?.firstSeat : undefined;
      const firstSeat = requested == null ? this.nextActive(this.dealerSeat) : requested % count;
      this.currentSeat = this.eliminated[firstSeat] ? this.nextActive(firstSeat) : firstSeat;
      const seed = first
        ? settings?.deckSeed || this.deckSeed || undefined
        : `${this.deckSeed || 'rummy'}:deal:${this.dealNumber}`;
      const dealt = createShuffledDeck(this.deckCount, this.rules.printedJokersPerDeck, seed, first ? settings?.testDeck : undefined);
      if (first) this.deckSeed = dealt.seed;
      this.rng = createSeededRng(`${this.deckSeed || dealt.seed}:reshuffle:${this.dealNumber}`);
      const order: number[] = [];
      for (let step = 0; step < count; step += 1) {
        const seat = (this.currentSeat + step) % count;
        if (!this.eliminated[seat]) order.push(seat);
      }
      let cursor = 0;
      for (let round = 0; round < this.rules.handSize; round += 1) {
        for (const seat of order) {
          const card = dealt.deck[cursor];
          if (card) this.hands[seat].push(card);
          cursor += 1;
        }
      }
      this.indicator = dealt.deck[cursor] || null;
      cursor += 1;
      this.open = dealt.deck[cursor] ? [dealt.deck[cursor]] : [];
      cursor += 1;
      this.closed = dealt.deck.slice(cursor);
    }

    this.wildRank = this.resolveWild(this.indicator);
    this.turnPhase = this.hands[this.currentSeat]?.length === this.rules.handSize + 1 ? 'discard' : 'draw';
    this.state.status = 'playing';
    this.refreshTurnDeadline();
  }

  private startNextDeal(): boolean {
    if (this.phase !== 'between' || this.over) return this.reject(REJECT.PHASE);
    if (this.activeSeatList().length < RUMMY_MIN_PLAYERS) {
      this.finishByLowest(this.activeSeatList());
      return true;
    }
    this.dealNumber += 1;
    this.dealWinnerId = null;
    this.winReason = null;
    this.declarationNotes = [];
    this.openDeal(null, false);
    this.lastEvent = { type: 'next-deal', playerId: this.playerId(this.currentSeat) };
    this.sync();
    return true;
  }

  private installTestDeal(settings: RummySettings): void {
    const count = this.state.players.length;
    this.hands = settings.testHands!.slice(0, count).map((hand) => hand.map(cloneCard));
    while (this.hands.length < count) this.hands.push([]);
    this.indicator = settings.testIndicator ? cloneCard(settings.testIndicator) : null;
    this.open = (settings.testOpen || []).map(cloneCard);
    this.closed = (settings.testClosed || []).map(cloneCard);
    this.dealerSeat = (settings.dealerSeat ?? 0) % count;
    this.currentSeat = (settings.firstSeat ?? 0) % count;
    this.deckSeed = settings.deckSeed || 'test-hands';
    this.rng = createSeededRng(this.deckSeed);
  }

  private resolveWild(indicator: RummyCard | null): Rank | null {
    if (!indicator || isPrintedJoker(indicator)) return indicator ? 'A' : null;
    return indicator.rank === 'JOKER' ? 'A' : indicator.rank;
  }

  private legalActions(seat: number): string[] {
    if (seat < 0 || this.over || this.eliminated[seat]) return [];
    if (this.phase === 'between') return ['next-deal', 'sort', 'reorder'];
    if (this.dropped[seat]) return [];
    const common = ['sort', 'reorder'];
    if (seat !== this.currentSeat) return common;
    if (this.turnPhase === 'draw') {
      const actions = ['draw-closed', 'drop', ...common];
      if (this.canTakeOpen()) actions.splice(1, 0, 'draw-open');
      return actions;
    }
    return ['discard', 'declare', ...common];
  }

  private canTakeOpen(): boolean {
    const top = this.openTop();
    if (!top) return false;
    if (!this.rules.canDrawDiscardedJoker && isJokerLike(top, this.wildRank)) return false;
    return true;
  }

  private openTop(): RummyCard | null {
    return this.open.length ? this.open[this.open.length - 1] : null;
  }

  private declareOptions(hand: RummyCard[]): string[] {
    if (hand.length !== this.rules.handSize + 1) return [];
    return hand
      .filter((card) => analyzeHandCached(hand.filter((other) => other.id !== card.id), this.wildRank, this.rules).valid)
      .map((card) => card.id);
  }

  private applySort(seat: number, mode: string): boolean {
    const hand = this.hands[seat];
    if (!hand) return this.reject(REJECT.PLAYER);
    const resolved = mode === 'rank' || mode === 'groups' ? mode : 'suit';
    if (resolved === 'rank') this.hands[seat] = sortByRank(hand);
    else if (resolved === 'groups') this.hands[seat] = this.orderByGroups(hand);
    else this.hands[seat] = sortBySuit(hand);
    this.addMoveToHistory(this.playerId(seat), 'sort', { action: 'sort', mode: resolved });
    this.lastEvent = { type: 'sort', playerId: this.playerId(seat) };
    this.sync();
    return true;
  }

  private orderByGroups(hand: RummyCard[]): RummyCard[] {
    const analysis = analyzeHand(hand, this.wildRank, this.rules);
    const used = new Set<string>();
    const ordered: RummyCard[] = [];
    for (const group of analysis.groups) {
      for (const card of group.cards) {
        if (used.has(card.id)) continue;
        used.add(card.id);
        const owned = hand.find((candidate) => candidate.id === card.id);
        if (owned) ordered.push(owned);
      }
    }
    for (const card of hand) if (!used.has(card.id)) ordered.push(card);
    return ordered;
  }

  private applyReorder(seat: number, cardIds: unknown): boolean {
    if (!Array.isArray(cardIds) || !cardIds.every((id) => typeof id === 'string')) return this.reject(REJECT.ORDER);
    const ids = cardIds as string[];
    if (!sameIds(this.hands[seat], ids)) return this.reject(REJECT.ORDER);
    this.hands[seat] = orderByIds(this.hands[seat], ids);
    this.addMoveToHistory(this.playerId(seat), 'reorder', { action: 'reorder', cardIds: ids });
    this.sync();
    return true;
  }

  private applyDrawClosed(seat: number): boolean {
    if (this.turnPhase !== 'draw') return this.reject(REJECT.PHASE);
    const card = this.pullClosed();
    if (!card) {
      this.scoreRemaining('deck-exhausted');
      return true;
    }
    this.hands[seat].push(card);
    this.turnPhase = 'discard';
    this.lastEvent = { type: 'draw-closed', playerId: this.playerId(seat) };
    this.addMoveToHistory(this.playerId(seat), 'draw-closed', { action: 'draw-closed' });
    this.sync();
    return true;
  }

  private applyDrawOpen(seat: number): boolean {
    if (this.turnPhase !== 'draw') return this.reject(REJECT.PHASE);
    if (!this.canTakeOpen()) return this.reject(REJECT.OPEN);
    const card = this.open.pop();
    if (!card) return this.reject(REJECT.OPEN);
    this.hands[seat].push(card);
    this.turnPhase = 'discard';
    this.lastEvent = { type: 'draw-open', playerId: this.playerId(seat) };
    this.addMoveToHistory(this.playerId(seat), 'draw-open', { action: 'draw-open', cardId: card.id });
    this.sync();
    return true;
  }

  private applyDiscard(seat: number, cardId: string): boolean {
    if (this.turnPhase !== 'discard') return this.reject(REJECT.PHASE);
    const index = this.hands[seat].findIndex((card) => card.id === cardId);
    if (index < 0) return this.reject(REJECT.CARD);
    const [card] = this.hands[seat].splice(index, 1);
    this.open.push(card);
    this.hasCompletedTurn[seat] = true;
    this.lastEvent = { type: 'discard', playerId: this.playerId(seat) };
    this.addMoveToHistory(this.playerId(seat), 'discard', { action: 'discard', cardId: card.id });
    this.advanceTurn();
    return true;
  }

  private applyDeclare(seat: number, cardId: string): boolean {
    if (this.turnPhase !== 'discard') return this.reject(REJECT.PHASE);
    const index = this.hands[seat].findIndex((card) => card.id === cardId);
    if (index < 0) return this.reject(REJECT.CARD);
    const [card] = this.hands[seat].splice(index, 1);
    this.open.push(card);
    const analysis = analyzeHand(this.hands[seat], this.wildRank, this.rules);
    this.addMoveToHistory(this.playerId(seat), 'declare', {
      action: 'declare',
      cardId: card.id,
      valid: analysis.valid,
    });
    if (!analysis.valid || this.hands[seat].length !== this.rules.handSize) {
      this.declarationNotes = explainHand(this.hands[seat], this.wildRank, this.rules);
      this.scores[this.playerId(seat)] = this.rules.invalidDeclarationPoints;
      for (let other = 0; other < this.state.players.length; other += 1) {
        if (other === seat || this.dropped[other]) continue;
        this.scores[this.playerId(other)] = this.rules.invalidDeclarationOpponentPoints;
      }
      this.lastEvent = { type: 'invalid-declaration', playerId: this.playerId(seat) };
      this.settleDeal('invalid-declaration', null);
      return true;
    }
    this.scores[this.playerId(seat)] = 0;
    for (let other = 0; other < this.state.players.length; other += 1) {
      if (other === seat || this.dropped[other]) continue;
      this.scores[this.playerId(other)] = analyzeHand(this.hands[other], this.wildRank, this.rules).cappedScore;
    }
    this.lastEvent = { type: 'declare', playerId: this.playerId(seat) };
    this.settleDeal('declared', this.playerId(seat));
    return true;
  }

  private applyDrop(seat: number, reason: string): boolean {
    if (reason === 'drop' && (this.turnPhase !== 'draw' || seat !== this.currentSeat)) return this.reject(REJECT.DROP);
    if (this.dropped[seat]) return this.reject(REJECT.PLAYER);
    this.dropped[seat] = true;
    const points = this.hasCompletedTurn[seat] ? this.rules.middleDropPoints : this.rules.firstDropPoints;
    this.scores[this.playerId(seat)] = points;
    this.dropReason[seat] = reason;
    if (reason === 'left') this.eliminated[seat] = true;
    this.lastEvent = { type: 'drop', playerId: this.playerId(seat) };
    this.addMoveToHistory(this.playerId(seat), 'drop', { action: 'drop', reason, points });
    const active = this.dropped.filter((value) => !value).length;
    if (active <= 1) {
      const winnerSeat = this.dropped.findIndex((value) => !value);
      if (winnerSeat >= 0) this.scores[this.playerId(winnerSeat)] = 0;
      this.settleDeal('opponents-dropped', winnerSeat >= 0 ? this.playerId(winnerSeat) : null);
      return true;
    }
    if (seat === this.currentSeat) this.advanceTurn();
    else this.sync();
    return true;
  }

  private applyTimeout(seat: number): boolean {
    if (seat !== this.currentSeat) return this.reject(REJECT.TURN);
    if (this.phase === 'between') return this.startNextDeal();
    if (this.turnPhase === 'discard') {
      return this.applyDiscard(seat, discardChoice(this.hands[seat], this.wildRank, this.rules, 'hard'));
    }
    if (!this.hasCompletedTurn[seat]) return this.applyDrop(seat, 'timeout');
    const drawn = this.applyDrawClosed(seat);
    if (!drawn || this.over) return drawn;
    return this.applyDiscard(seat, discardChoice(this.hands[seat], this.wildRank, this.rules, 'hard'));
  }

  private pullClosed(): RummyCard | null {
    if (this.closed.length === 0) {
      if (!this.rules.reshuffleDiscard || this.open.length <= 1 || this.reshuffles >= this.rules.maxReshuffles) return null;
      const top = this.open[this.open.length - 1];
      const rest = this.open.slice(0, -1);
      this.open = [top];
      this.closed = this.shuffle(rest);
      this.reshuffles += 1;
    }
    return this.closed.pop() || null;
  }

  private shuffle(cards: RummyCard[]): RummyCard[] {
    const next = cards.map(cloneCard);
    for (let index = next.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(this.rng() * (index + 1));
      const current = next[index];
      next[index] = next[swap];
      next[swap] = current;
    }
    return next;
  }

  private advanceTurn(): void {
    const count = this.state.players.length;
    for (let step = 1; step <= count; step += 1) {
      const seat = (this.currentSeat + step) % count;
      if (!this.dropped[seat]) {
        this.currentSeat = seat;
        this.turnPhase = 'draw';
        this.refreshTurnDeadline();
        return;
      }
    }
    this.scoreRemaining('no-active-player');
  }

  private scoreRemaining(reason: string): void {
    for (let seat = 0; seat < this.state.players.length; seat += 1) {
      if (this.dropped[seat]) continue;
      this.scores[this.playerId(seat)] = analyzeHand(this.hands[seat], this.wildRank, this.rules).cappedScore;
    }
    this.settleDeal(reason, null);
  }

  private settleDeal(reason: string, preferredWinner: string | null): void {
    this.winReason = reason;
    this.dealWinnerId = preferredWinner ?? this.lowestScorer(this.scores);
    this.addDealToTotals();

    if (this.format === 'pool') {
      const before = this.seatsInDeal();
      this.markPoolEliminations();
      const survivors = this.activeSeatList();
      if (survivors.length === 1) {
        this.finishMatch(this.playerId(survivors[0]), []);
        return;
      }
      if (survivors.length === 0) {
        this.finishByLowest(before);
        return;
      }
      this.enterBetween();
      return;
    }

    if (this.format === 'deals') {
      const survivors = this.activeSeatList();
      if (this.dealNumber >= this.dealCount || survivors.length <= 1) {
        this.finishByLowest(survivors.length > 0 ? survivors : this.seatsInDeal());
        return;
      }
      this.enterBetween();
      return;
    }

    this.over = true;
    this.phase = 'finished';
    this.botThinkingSeat = null;
    this.turnDeadline = null;
    if (preferredWinner) {
      this.winnerId = preferredWinner;
      this.tiedIds = [];
    } else {
      const scored = this.state.players.filter((id) => typeof this.scores[id] === 'number');
      const lowest = Math.min(...scored.map((id) => this.scores[id]));
      const leaders = scored.filter((id) => this.scores[id] === lowest);
      this.winnerId = leaders.length === 1 ? leaders[0] : null;
      this.tiedIds = leaders.length === 1 ? [] : leaders;
    }
    this.sync();
  }

  private addDealToTotals(): void {
    for (let seat = 0; seat < this.state.players.length; seat += 1) {
      if (!this.inDeal[seat]) continue;
      const id = this.playerId(seat);
      const points = this.scores[id];
      if (typeof points !== 'number') continue;
      this.cumulative[id] = (this.cumulative[id] || 0) + points;
    }
  }

  private markPoolEliminations(): void {
    for (let seat = 0; seat < this.state.players.length; seat += 1) {
      if (this.eliminated[seat]) continue;
      if ((this.cumulative[this.playerId(seat)] || 0) >= this.poolLimit) this.eliminated[seat] = true;
    }
  }

  private enterBetween(): void {
    this.over = false;
    this.phase = 'between';
    this.winnerId = null;
    this.tiedIds = [];
    this.botThinkingSeat = null;
    this.currentSeat = this.focusSeat();
    this.refreshTurnDeadline();
  }

  private finishMatch(winnerId: string | null, tied: string[]): void {
    this.over = true;
    this.phase = 'finished';
    this.botThinkingSeat = null;
    this.turnDeadline = null;
    this.winnerId = winnerId;
    this.tiedIds = tied;
    this.sync();
  }

  private finishByLowest(seats: number[]): void {
    const ids = seats.map((seat) => this.playerId(seat)).filter((id) => typeof this.cumulative[id] === 'number');
    if (ids.length === 0) {
      this.finishMatch(null, []);
      return;
    }
    const lowest = Math.min(...ids.map((id) => this.cumulative[id]));
    const leaders = ids.filter((id) => this.cumulative[id] === lowest);
    this.finishMatch(leaders.length === 1 ? leaders[0] : null, leaders.length === 1 ? [] : leaders);
  }

  private lowestScorer(scores: Record<string, number>): string | null {
    const ids = Object.keys(scores).filter((id) => typeof scores[id] === 'number');
    if (ids.length === 0) return null;
    const lowest = Math.min(...ids.map((id) => scores[id]));
    const leaders = ids.filter((id) => scores[id] === lowest);
    return leaders.length === 1 ? leaders[0] : null;
  }

  private activeSeatList(): number[] {
    const seats: number[] = [];
    for (let seat = 0; seat < this.state.players.length; seat += 1) {
      if (!this.eliminated[seat]) seats.push(seat);
    }
    return seats;
  }

  private seatsInDeal(): number[] {
    const seats: number[] = [];
    for (let seat = 0; seat < this.state.players.length; seat += 1) {
      if (this.inDeal[seat]) seats.push(seat);
    }
    return seats;
  }

  private nextActive(from: number): number {
    const count = this.state.players.length;
    for (let step = 1; step <= count; step += 1) {
      const seat = (from + step) % count;
      if (!this.eliminated[seat]) return seat;
    }
    return from;
  }

  private focusSeat(): number {
    const active = this.activeSeatList();
    const human = active.find((seat) => !isBotPlayerId(this.playerId(seat)));
    return human ?? active[0] ?? 0;
  }

  private reveal(): RummyReveal[] {
    return this.state.players.map((playerId, seat) => {
      const analysis = analyzeHand(this.hands[seat], this.wildRank, this.rules);
      return {
        playerId,
        hand: this.hands[seat].map(cloneCard),
        groups: this.dropped[seat] ? [] : analysis.groups,
        ungrouped: this.dropped[seat] ? this.hands[seat].map(cloneCard) : analysis.ungrouped,
        score: this.scores[playerId] ?? analysis.cappedScore,
        total: this.cumulative[playerId] || 0,
        dropped: this.dropped[seat],
        reason: this.dropReason[seat] || (this.dealWinnerId === playerId || this.winnerId === playerId ? this.winReason || 'show' : 'count'),
      };
    });
  }

  private toPublicBoard(): RummyPublicBoard {
    const settled = this.phase !== 'playing';
    return {
      variant: 'indian-points-13',
      format: this.format,
      pointValue: this.pointValue,
      poolLimit: this.poolLimit,
      dealCount: this.dealCount,
      dealNumber: this.dealNumber,
      phase: this.over ? 'finished' : this.phase,
      turnPhase: this.turnPhase,
      seats: this.state.players.map((playerId, seat) => ({
        seat,
        playerId,
        cardCount: this.hands[seat]?.length || 0,
        isBot: isBotPlayerId(playerId),
        dropped: this.dropped[seat],
        eliminated: this.eliminated[seat],
        isDealer: seat === this.dealerSeat,
        score: settled || this.dropped[seat] ? this.scores[playerId] ?? null : null,
        total: this.cumulative[playerId] || 0,
      })),
      currentSeat: this.currentSeat,
      dealerSeat: this.dealerSeat,
      wildRank: this.wildRank,
      wildIndicator: this.indicator ? cloneCard(this.indicator) : null,
      openTop: this.openTop() ? cloneCard(this.openTop()!) : null,
      openCount: this.open.length,
      closedCount: this.closed.length,
      reshuffles: this.reshuffles,
      turnDeadline: this.turnDeadline,
      turnTimeoutMs: this.rules.turnTimeoutMs,
      lastEvent: this.lastEvent ? { ...this.lastEvent } : null,
      winnerId: this.winnerId,
      dealWinnerId: settled ? this.dealWinnerId : null,
      winReason: this.winReason,
      declarationNotes: [...this.declarationNotes],
      tiedPlayerIds: [...this.tiedIds],
      scores: settled ? { ...this.scores } : null,
      totals: { ...this.cumulative },
      revealed: settled ? this.reveal() : null,
      deckCount: this.deckCount,
      playerCount: this.state.players.length,
      botThinkingSeat: this.botThinkingSeat,
    };
  }

  private sync(): void {
    this.state.board = this.toPublicBoard();
    this.state.currentPlayer = this.playerId(this.currentSeat);
    this.state.status = this.over ? (this.winnerId ? 'finished' : 'draw') : this.state.status === 'waiting' ? 'waiting' : 'playing';
    this.state.winner = this.winnerId;
    this.state.metadata = {
      variant: 'indian-points-13',
      format: this.format,
      pointValue: this.pointValue,
      poolLimit: this.poolLimit,
      dealCount: this.dealCount,
      dealNumber: this.dealNumber,
      winReason: this.winReason,
      botDifficulty: this.difficulty,
      winningPlayerIds: this.winnerId ? [this.winnerId] : [],
      tiedPlayerIds: [...this.tiedIds],
      scores: this.over ? { ...(this.format === 'points' ? this.scores : this.cumulative) } : undefined,
      totals: { ...this.cumulative },
    };
  }

  private playerId(seat: number): string {
    return this.state.players[seat] || '';
  }

  private reject(message: string): boolean {
    this.lastRejectReason = message;
    return false;
  }
}

export const isRummyEngine = (engine: GameEngine): engine is Rummy => engine instanceof Rummy;
