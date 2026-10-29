import { Server, Socket } from 'socket.io';
import { matchService } from '../../services/match.service';
import { rewardService } from '../../services/reward.service';
import { notificationService } from '../../services/notification.service';
import { gameRedisService } from '../../services/game-redis.service';
import { env } from '../../config/env';
import {
  BOT_FILL_MS,
  FILL_BOT_GAMES,
  FILL_EMPTY_SEAT_GAMES,
  HIGH_FREQUENCY_GAMES,
  JOIN_IN_PROGRESS_GAMES,
  SOCKET_EVENTS,
  maxPlayersFor,
  minPlayersToStart,
} from '../../utils/constants';
import { createGameEngine, serializeGameState, serializeSnakeTick } from '../../games/factory';
import { GameEngine } from '../../games/engine';
import { SNAKE_TICK_MS } from '../../games/snake-multiplayer';
import { canonicalCoilGameType, isCoilRushGame } from '../../games/snake-types';
import { ensureBotDisplayName } from '../../games/bot-names';
import { gameBotId, isBotPlayerId, pickLudoBotMove } from '../../games/ludo-bot';
import { pickConnectFourBotMove } from '../../games/connect-four-bot';
import { pickTicTacToeBotMove } from '../../games/tic-tac-toe-bot';
import { carromBotDelayMs, pickCarromBotMove } from '../../games/carrom';
import {
  appendMindiReplay,
  clearBotControlled,
  emitAuthorized,
  fillMindiBots,
  hydrateMindiPlayers,
  isBotControlled,
  isMindiRoom,
  markBotControlled,
  mindiBotDelay,
  mindiEngineSettings,
  persistMindiSecrets,
  pickMindiBotMove,
  rejectReasonFromEngine,
} from '../../games/mindi/runtime';
import { isMindiEngine } from '../../games/mindi';
import { isRummyEngine } from '../../games/rummy';
import {
  appendRummyReplay,
  fillRummyBots,
  hydrateRummyPlayers,
  isRummyRoom,
  persistRummySecrets,
  pickRummyBotMove,
  refreshRummyClock,
  rummyBotDelay,
  rummyEngineSettings,
  rummyRejectReason,
  rummySeatTarget,
  sameRummyQueue,
} from '../../games/rummy/runtime';
import { GameError, GAME_ERROR_CODES } from '../../games/core/errors';
import { gameLogger } from '../../games/core/logger';
import { gameSessionStore } from '../../games/core/session-store';
import { parseIncomingAction, validateGameAction } from '../../games/core/validator';
import type { GameRoom } from '../../games/core/types';
import { bindInboundAliases, emitCanonical, emitGameError } from '../game-runtime';

const matchmakingQueue = new Map<string, Set<string>>();
const isConcealedRoom = (room: GameRoom): boolean => isMindiRoom(room) || isRummyRoom(room);
const rejectMoveReason = (room: GameRoom): string =>
  isRummyRoom(room) ? rummyRejectReason(room) : rejectReasonFromEngine(room.engine);
const hydratingRooms = new Map<string, Promise<GameRoom | null>>();
const persistRoom = (room: GameRoom): void => {
  void gameRedisService.saveSession(room);
};

const toPlayerId = (userId: unknown): string => {
  if (userId == null) return '';
  if (typeof userId === 'object' && userId !== null && '_id' in userId) {
    return String((userId as { _id: unknown })._id);
  }
  return String(userId);
};

const replayMatchMoves = (engine: GameEngine, moves: Array<{ player: unknown; action: string; data?: Record<string, unknown> }>): void => {
  for (const move of moves) {
    const playerId = toPlayerId(move.player);
    const data: Record<string, unknown> = { ...(move.data || {}) };

    // Engines that key off `action` (Ludo/Quiz) need it on the payload
    if (!data.action && ['roll', 'move', 'answer', 'direction'].includes(move.action)) {
      data.action = move.action;
    }

    // Replay Ludo rolls with the recorded dice so board state matches history
    if ((data.action === 'roll' || move.action === 'roll') && typeof data.dice === 'number') {
      data._forcedDice = data.dice;
    }

    engine.makeMove(playerId, data);
  }
};

const hydrateRoomFromDb = async (roomId: string): Promise<GameRoom | null> => {
  const existing = gameSessionStore.get(roomId);
  if (existing) return existing;

  const pending = hydratingRooms.get(roomId);
  if (pending) return pending;

  const work = (async (): Promise<GameRoom | null> => {
    const already = gameSessionStore.get(roomId);
    if (already) return already;

    const match = await matchService.getMatchByRoom(roomId);
    if (!['waiting', 'playing'].includes(match.status)) return null;

    const settings = (match.settings || {}) as Record<string, unknown>;
    const playerIds = match.players.map((p) => toPlayerId(p.userId));
    const seatOrder = Array.isArray(settings.seatOrder) ? settings.seatOrder.map(String) : playerIds;
    const canHydrateSolo = JOIN_IN_PROGRESS_GAMES.has(match.gameType);
    const enginePlayers = seatOrder.length >= minPlayersToStart(match.gameType) ? seatOrder : playerIds;
    const engineSettings =
      match.gameType === 'mindi'
        ? mindiEngineSettings(settings)
        : match.gameType === 'rummy'
          ? rummyEngineSettings(settings)
          : ((match.settings || {}) as Record<string, unknown>);
    const engine =
      match.status === 'playing' && (enginePlayers.length >= 2 || (canHydrateSolo && enginePlayers.length >= 1))
        ? createGameEngine(match.gameType, enginePlayers, engineSettings)
        : null;

    if (engine && match.gameType === 'mindi') {
      const replayMoves = (match.replayData as { mindiMoves?: Array<{ player: unknown; action: string; data?: Record<string, unknown> }> } | undefined)
        ?.mindiMoves;
      if (replayMoves?.length) {
        replayMatchMoves(engine, replayMoves);
      }
    } else if (engine && match.gameType === 'rummy') {
      const replayMoves = (match.replayData as { rummyMoves?: Array<{ player: unknown; action: string; data?: Record<string, unknown> }> } | undefined)
        ?.rummyMoves;
      if (replayMoves?.length) {
        replayMatchMoves(engine, replayMoves);
      }
    } else if (engine && match.moves?.length) {
      replayMatchMoves(engine, match.moves);
    }

    const room: GameRoom = {
      matchId: match._id.toString(),
      roomId: match.roomId,
      gameType: match.gameType,
      players: new Map(),
      gameState: engine ? serializeGameState(engine) : {},
      spectators: new Set(match.spectators?.map((id) => toPlayerId(id)) || []),
      engine,
      settings,
    };

    for (const player of match.players) {
      const playerId = toPlayerId(player.userId);
      room.players.set(playerId, {
        socketId: '',
        ready: match.status === 'playing',
        connected: false,
      });
    }
    if (match.gameType === 'mindi') {
      hydrateMindiPlayers(room, settings);
    }
    if (match.gameType === 'rummy') {
      hydrateRummyPlayers(room, settings);
    }

    gameSessionStore.set(room);
    persistRoom(room);
    return room;
  })().finally(() => {
    hydratingRooms.delete(roomId);
  });

  hydratingRooms.set(roomId, work);
  return work;
};

const buildMatchPayload = (
  room: GameRoom,
  match: Awaited<ReturnType<typeof matchService.getMatch>>
) => {
  const players = match.players.map((player) => {
    const playerId = toPlayerId(player.userId);
    const populated = player.userId as unknown as {
      _id?: unknown;
      username?: string;
      avatar?: string;
      elo?: number;
    };
    return {
      userId: playerId,
      username: populated?.username || 'Player',
      avatar: populated?.avatar,
      elo: player.elo ?? populated?.elo ?? 1000,
      isReady: room.players.get(playerId)?.ready ?? false,
    };
  });

  for (const [playerId] of room.players.entries()) {
    if (!isBotPlayerId(playerId) || players.some((p) => p.userId === playerId)) continue;
    players.push({
      userId: playerId,
      username: ensureBotDisplayName(room, playerId),
      avatar: undefined,
      elo: 1000,
      isReady: true,
    });
  }

  return {
    roomId: room.roomId,
    matchId: room.matchId,
    gameType: room.gameType,
    status: room.engine ? 'playing' : match.status,
    players,
    moves: match.moves,
    gameState: room.engine ? serializeGameState(room.engine) : room.gameState,
  };
};

const emitRoomState = (
  socket: Socket,
  room: GameRoom,
  match: Awaited<ReturnType<typeof matchService.getMatch>>,
  isRejoin: boolean
): void => {
  const payload = buildMatchPayload(room, match);
  const viewerId = socket.user?._id?.toString();
  if (room.engine && isConcealedRoom(room) && viewerId) {
    payload.gameState = serializeGameState(room.engine, viewerId);
  }
  emitCanonical(
    socket,
    isRejoin ? SOCKET_EVENTS.GAME.RECONNECTED : SOCKET_EVENTS.GAME.MATCH_FOUND,
    payload
  );
};

const clearRoomTimers = (room: GameRoom): void => {
  if (room.tickTimer) {
    clearInterval(room.tickTimer);
    room.tickTimer = undefined;
  }
  if (room.botFillTimer) {
    clearTimeout(room.botFillTimer);
    room.botFillTimer = undefined;
  }
  if (room.botPlayTimer) {
    clearTimeout(room.botPlayTimer);
    room.botPlayTimer = undefined;
  }
  if (room.botTakeoverTimers) {
    for (const timer of room.botTakeoverTimers.values()) clearTimeout(timer);
    room.botTakeoverTimers.clear();
  }
};

const finishMatch = async (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom,
  winnerId: string | null,
  reason: 'finished' | 'draw' | 'surrender'
): Promise<void> => {
  clearRoomTimers(room);
  const botWon = Boolean(winnerId && isBotPlayerId(winnerId));
  const winningPlayerIds = Array.isArray(room.engine?.getGameState().metadata?.winningPlayerIds)
    ? (room.engine!.getGameState().metadata!.winningPlayerIds as string[])
    : undefined;
  const rewards = botWon
    ? []
    : await rewardService.settleMatch(room.matchId, winnerId, reason, winningPlayerIds);

  if (isMindiRoom(room) && room.engine) {
    const meta = room.engine.getGameState().metadata || {};
    void matchService.patchReplayData(room.matchId, {
      result: {
        winner: winnerId,
        winnerTeam: meta.winnerTeam,
        winningPlayerIds: meta.winningPlayerIds,
        capturedTens: meta.capturedTens,
        tricksWon: meta.tricksWon,
        winReason: meta.winReason,
        isMendikot: meta.isMendikot,
        isWhitewash: meta.isWhitewash,
        botDifficulty: meta.botDifficulty,
        durationMs:
          typeof room.settings?.startedAt === 'number' ? Date.now() - Number(room.settings.startedAt) : null,
      },
    });
  }
  if (isRummyRoom(room) && room.engine) {
    const meta = room.engine.getGameState().metadata || {};
    void matchService.patchReplayData(room.matchId, {
      result: {
        winner: winnerId,
        scores: meta.scores,
        winReason: meta.winReason,
        tiedPlayerIds: meta.tiedPlayerIds,
        botDifficulty: meta.botDifficulty,
        durationMs:
          typeof room.settings?.startedAt === 'number' ? Date.now() - Number(room.settings.startedAt) : null,
      },
    });
  }
  if (botWon) {
    try {
      await matchService.updateMatchStatus(room.matchId, 'finished');
    } catch {
      // match may already be closed
    }
  }

  if (room.engine && isConcealedRoom(room)) {
    emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.GAME_OVER, {
      winner: winnerId,
      reason,
      rewards,
    });
  } else {
    emitCanonical(gameNs.to(room.roomId), SOCKET_EVENTS.GAME.GAME_OVER, {
      winner: winnerId,
      reason,
      rewards,
      gameState: room.engine ? serializeGameState(room.engine) : room.gameState,
    });
  }

  gameLogger.info('game_finished', {
    roomId: room.roomId,
    matchId: room.matchId,
    gameType: room.gameType,
    winner: winnerId,
    reason,
  });
  gameLogger.info('result_persisted', { matchId: room.matchId, roomId: room.roomId, botWon });
  void gameRedisService.deleteSession(room);
  gameSessionStore.delete(room.roomId);
};

const startSnakeLoop = (gameNs: ReturnType<Server['of']>, room: GameRoom): void => {
  if (!isCoilRushGame(room.gameType) || !room.engine) return;
  clearRoomTimers(room);

  const engine = room.engine as GameEngine & { tick?: () => void };
  room.tickTimer = setInterval(async () => {
    if (!room.engine || typeof engine.tick !== 'function') return;
    engine.tick();
    room.gameState = serializeSnakeTick(room.engine);
    emitCanonical(gameNs.to(room.roomId), SOCKET_EVENTS.GAME.MOVE_MADE, {
      playerId: null,
      action: 'tick',
      data: {},
      gameState: room.gameState,
      timestamp: new Date(),
    });

    if (room.engine.isGameOver()) {
      const state = room.engine.getGameState();
      await finishMatch(
        gameNs,
        room,
        state.winner,
        state.status === 'draw' ? 'draw' : 'finished'
      );
    }
  }, SNAKE_TICK_MS);
};

const startGameCountdown = (gameNs: ReturnType<Server['of']>, room: GameRoom): void => {
  const playerIds = Array.from(room.players.keys());
  const startSettings = isMindiRoom(room)
    ? mindiEngineSettings(room.settings || {})
    : isRummyRoom(room)
      ? rummyEngineSettings(room.settings || {})
      : room.settings || {};
  room.engine = createGameEngine(room.gameType, playerIds, startSettings);
  if (room.engine) {
    room.gameState = serializeGameState(room.engine);
  }
  if (isMindiRoom(room) && room.engine) {
    room.settings = { ...(room.settings || {}), startedAt: Date.now(), seatOrder: playerIds };
    void persistMindiSecrets(room, (matchId, patch) => matchService.updateSettings(matchId, patch));
  }
  if (isRummyRoom(room) && room.engine) {
    room.settings = { ...(room.settings || {}), startedAt: Date.now(), seatOrder: playerIds };
    void persistRummySecrets(room, (matchId, patch) => matchService.updateSettings(matchId, patch));
  }

  if (JOIN_IN_PROGRESS_GAMES.has(room.gameType)) {
    emitCanonical(gameNs.to(room.roomId), SOCKET_EVENTS.GAME.GAME_START, {
      matchId: room.matchId,
      players: playerIds,
      gameState: room.gameState,
    });
    gameLogger.info('game_started', { roomId: room.roomId, matchId: room.matchId, gameType: room.gameType });
    persistRoom(room);
    startSnakeLoop(gameNs, room);
    void matchService.getMatch(room.matchId).then((match) => {
      gameNs.to(room.roomId).emit(SOCKET_EVENTS.GAME.MATCH_FOUND, buildMatchPayload(room, match));
    }).catch(() => undefined);
    return;
  }

  let countdown = 3;
  const countdownInterval = setInterval(() => {
    gameNs.to(room.roomId).emit(SOCKET_EVENTS.GAME.COUNTDOWN, { count: countdown });
    countdown--;
    if (countdown < 0) {
      clearInterval(countdownInterval);
      if (room.engine) {
        room.gameState = serializeGameState(room.engine);
      }
      if (room.engine && isRummyRoom(room)) refreshRummyClock(room);
      if (room.engine && isConcealedRoom(room)) {
        emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.GAME_START, {
          matchId: room.matchId,
          players: playerIds,
        });
      } else {
        emitCanonical(gameNs.to(room.roomId), SOCKET_EVENTS.GAME.GAME_START, {
          matchId: room.matchId,
          players: playerIds,
          gameState: room.gameState,
        });
      }
      gameLogger.info('game_started', { roomId: room.roomId, matchId: room.matchId, gameType: room.gameType });
      persistRoom(room);
      startSnakeLoop(gameNs, room);
      scheduleBotTurn(gameNs, room, 1100);
    }
  }, 1000);
};

const broadcastEngineState = (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom,
  playerId: string | null,
  action: string
): void => {
  if (!room.engine) return;
  room.gameState = serializeGameState(room.engine);
  if (isConcealedRoom(room)) {
    emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.MOVE_MADE, {
      playerId,
      action,
      data: playerId ? { playerId } : {},
      timestamp: new Date(),
    });
    return;
  }
  emitCanonical(gameNs.to(room.roomId), SOCKET_EVENTS.GAME.MOVE_MADE, {
    playerId,
    action,
    data: playerId ? { playerId } : {},
    gameState: room.gameState,
    timestamp: new Date(),
  });
};

const tryStartGame = async (gameNs: ReturnType<Server['of']>, room: GameRoom): Promise<void> => {
  if (room.engine) return;
  const allReady = Array.from(room.players.values()).every((p) => p.ready);
  if (allReady && room.players.size >= minPlayersToStart(room.gameType)) {
    if (room.botFillTimer) {
      clearTimeout(room.botFillTimer);
      room.botFillTimer = undefined;
    }
    await matchService.updateMatchStatus(room.matchId, 'playing');
    startGameCountdown(gameNs, room);
  }
};

const roomHasBot = (room: GameRoom): boolean =>
  Array.from(room.players.keys()).some((id) => isBotPlayerId(id));

const humanPlayerCount = (room: GameRoom): number =>
  Array.from(room.players.keys()).filter((id) => !isBotPlayerId(id)).length;

const canFillBot = (room: GameRoom): boolean => {
  if (!FILL_BOT_GAMES.has(room.gameType) || room.engine) return false;
  if (isRummyRoom(room)) {
    return room.players.size < rummySeatTarget(room) && humanPlayerCount(room) >= 1;
  }
  if (FILL_EMPTY_SEAT_GAMES.has(room.gameType)) {
    return room.players.size < maxPlayersFor(room.gameType) && humanPlayerCount(room) >= 1;
  }
  return !roomHasBot(room) && humanPlayerCount(room) === 1;
};

const scheduleBotFill = (gameNs: ReturnType<Server['of']>, room: GameRoom): void => {
  if (!canFillBot(room)) {
    return;
  }
  if (room.botFillTimer) clearTimeout(room.botFillTimer);
  room.botFillTimer = setTimeout(() => {
    void fillBotIntoRoom(gameNs, room);
  }, BOT_FILL_MS);
};

const emitToRoomAndSocket = (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom,
  event: string,
  payload: unknown,
  notifySocket?: Socket
): void => {
  emitCanonical(gameNs.to(room.roomId), event, payload);
  if (notifySocket) emitCanonical(notifySocket, event, payload);
};

const resolveBotFillRoom = async (userId: string, roomId?: string): Promise<GameRoom | null> => {
  if (roomId) {
    try {
      const room = await hydrateRoomFromDb(roomId);
      if (room && room.players.has(userId)) return room;
    } catch {
      // fall through to in-memory search
    }
  }

  return (
    Array.from(gameSessionStore.values()).find(
      (entry) => canFillBot(entry) && entry.players.has(userId)
    ) || null
  );
};

const fillBotIntoRoom = async (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom,
  notifySocket?: Socket
): Promise<void> => {
  if (!canFillBot(room)) {
    return;
  }

  if (room.botFillTimer) {
    clearTimeout(room.botFillTimer);
    room.botFillTimer = undefined;
  }

  const addedBots = isRummyRoom(room)
    ? fillRummyBots(room)
    : FILL_EMPTY_SEAT_GAMES.has(room.gameType)
      ? fillMindiBots(room)
      : [gameBotId(room.gameType, room.roomId)];

  if (!isRummyRoom(room) && !FILL_EMPTY_SEAT_GAMES.has(room.gameType)) {
    const botId = addedBots[0];
    if (room.players.has(botId)) return;
    room.players.set(botId, { socketId: '', ready: true, connected: true });
    for (const player of room.players.values()) {
      player.ready = true;
    }
  }

  for (const botId of addedBots) {
    emitToRoomAndSocket(
      gameNs,
      room,
      SOCKET_EVENTS.GAME.PLAYER_JOINED,
      {
        userId: botId,
        username: ensureBotDisplayName(room, botId),
        elo: 1000,
        playersCount: room.players.size,
      },
      notifySocket
    );
  }

  try {
    const match = await matchService.getMatch(room.matchId);
    emitToRoomAndSocket(
      gameNs,
      room,
      SOCKET_EVENTS.GAME.MATCH_FOUND,
      buildMatchPayload(room, match),
      notifySocket
    );
  } catch (error) {
    console.error('Bot fill match payload failed:', error);
  }

  await tryStartGame(gameNs, room);
};

const applyEngineMove = async (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom,
  playerId: string,
  movePayload: Record<string, unknown>,
  username: string
): Promise<boolean> => {
  if (!room.engine) return false;
  const historyBefore = room.engine.getGameState().moveHistory.length;
  const accepted = room.engine.makeMove(playerId, movePayload);
  if (!accepted) return false;
  if (isRummyEngine(room.engine) && room.engine.takeDuplicateReplay()) return true;

  const snapshot = serializeGameState(room.engine);
  room.gameState = snapshot;
  const lastApplied = room.engine.getGameState().moveHistory.slice(-1)[0];
  const persistData: Record<string, unknown> = {
    ...movePayload,
    ...(lastApplied?.data || {}),
  };
  if (lastApplied?.action && !persistData.action) {
    persistData.action = lastApplied.action;
  }

  const historyChanged = room.engine.getGameState().moveHistory.length > historyBefore;
  if (historyChanged) {
    const action = lastApplied?.action || (movePayload.action as string) || 'move';
    if (isConcealedRoom(room)) {
      emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.MOVE_MADE, {
        playerId,
        username,
        action,
        data: persistData,
        timestamp: new Date(),
      });
      if (isMindiRoom(room)) {
        await appendMindiReplay(
          room,
          { player: playerId, action, data: persistData },
          (matchId, replayData) => matchService.patchReplayData(matchId, replayData)
        );
      }
      if (isRummyRoom(room)) {
        await appendRummyReplay(
          room,
          { player: playerId, action, data: persistData },
          (matchId, replayData) => matchService.patchReplayData(matchId, replayData)
        );
      }
    } else {
      emitCanonical(gameNs.to(room.roomId), SOCKET_EVENTS.GAME.MOVE_MADE, {
        playerId,
        username,
        action,
        data: persistData,
        gameState: snapshot,
        timestamp: new Date(),
      });
    }

    if (!isBotPlayerId(playerId) && !isConcealedRoom(room)) {
      await matchService.addMove(
        room.matchId,
        playerId,
        action,
        persistData
      );
    } else if (!isBotPlayerId(playerId) && isConcealedRoom(room)) {
      try {
        await matchService.addMove(room.matchId, playerId, action, persistData);
      } catch {
        // Bot-safe string ids and replayData already persist the authoritative log
      }
    }
  }

  if (room.engine.isGameOver()) {
    const state = room.engine.getGameState();
    await finishMatch(gameNs, room, state.winner, state.status === 'draw' ? 'draw' : 'finished');
    return true;
  }

  if (!shouldPlayAsBot(room, playerId)) {
    scheduleBotTurn(gameNs, room);
  } else if (isRummyRoom(room)) {
    armRummyClock(gameNs, room);
  }
  return true;
};

const shouldPlayAsBot = (room: GameRoom, playerId: string): boolean =>
  isBotPlayerId(playerId) || isBotControlled(room, playerId);

const armRummyClock = (gameNs: ReturnType<Server['of']>, room: GameRoom): void => {
  if (!isRummyRoom(room) || !room.engine || !isRummyEngine(room.engine) || room.engine.isGameOver()) return;
  if (!room.botTakeoverTimers) room.botTakeoverTimers = new Map();
  const key = '__rummy_clock__';
  const existing = room.botTakeoverTimers.get(key);
  if (existing) clearTimeout(existing);
  const wait = room.engine.msUntilTimeout();
  if (wait == null) return;
  room.botTakeoverTimers.set(
    key,
    setTimeout(() => {
      const live = gameSessionStore.get(room.roomId);
      if (!live?.engine || !isRummyEngine(live.engine) || live.engine.isGameOver()) return;
      const playerId = live.engine.getCurrentPlayer();
      if (!playerId) return;
      void applyEngineMove(gameNs, live, playerId, { action: 'timeout' }, 'Timer');
    }, wait + 50)
  );
};

const scheduleBotTurn = (gameNs: ReturnType<Server['of']>, room: GameRoom, delay = 850): void => {
  armRummyClock(gameNs, room);
  if (!room.engine || room.engine.isGameOver() || !FILL_BOT_GAMES.has(room.gameType)) return;
  const current = room.engine.getGameState().currentPlayer;
  if (!current || !shouldPlayAsBot(room, current)) return;
  if (room.botPlayTimer) clearTimeout(room.botPlayTimer);
  const wait =
    room.gameType === 'carrom'
      ? carromBotDelayMs(room.engine)
      : isMindiRoom(room)
        ? mindiBotDelay(room)
        : isRummyRoom(room)
          ? rummyBotDelay(room)
          : delay;
  if (isMindiRoom(room) && isMindiEngine(room.engine)) {
    room.engine.setBotThinking(current);
    emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.MOVE_MADE, {
      playerId: current,
      action: 'bot-thinking',
      data: {},
      timestamp: new Date(),
    });
  }
  if (isRummyRoom(room) && isRummyEngine(room.engine)) {
    room.engine.setBotThinking(current);
    emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.MOVE_MADE, {
      playerId: current,
      action: 'bot-thinking',
      data: {},
      timestamp: new Date(),
    });
  }
  room.botPlayTimer = setTimeout(() => {
    void runBotTurn(gameNs, room);
  }, wait);
};

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const pickBotMove = (room: GameRoom, botId: string): Record<string, unknown> | null => {
  if (!room.engine) return null;
  switch (room.gameType) {
    case 'ludo':
      return pickLudoBotMove(room.engine, botId);
    case 'connect-four':
      return pickConnectFourBotMove(room.engine, botId);
    case 'tic-tac-toe':
      return pickTicTacToeBotMove(room.engine, botId);
    case 'mindi':
      return pickMindiBotMove(room, botId);
    case 'rummy':
      return pickRummyBotMove(room, botId);
    case 'carrom':
      return pickCarromBotMove(room.engine, botId);
    default:
      return null;
  }
};

const runBotTurn = async (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom
): Promise<void> => {
  for (let step = 0; step < (isRummyRoom(room) ? 16 : 10); step++) {
    if (!room.engine || room.engine.isGameOver()) return;
    const botId = room.engine.getGameState().currentPlayer;
    if (!botId || !shouldPlayAsBot(room, botId)) return;

    if (isMindiRoom(room) && isMindiEngine(room.engine)) {
      room.engine.setBotThinking(null);
    }
    if (isRummyRoom(room) && isRummyEngine(room.engine)) {
      room.engine.setBotThinking(null);
    }

    const move = pickBotMove(room, botId);
    if (!move) return;

    const accepted = await applyEngineMove(
      gameNs,
      room,
      botId,
      move,
      isBotPlayerId(botId) ? ensureBotDisplayName(room, botId) : 'Bot'
    );
    if (!accepted || !room.engine || room.engine.isGameOver()) return;
    if (!shouldPlayAsBot(room, room.engine.getGameState().currentPlayer)) return;

    await sleep(isMindiRoom(room) ? mindiBotDelay(room) : isRummyRoom(room) ? rummyBotDelay(room) : move.action === 'roll' ? 1200 : 700);
  }
  if (room.engine && !room.engine.isGameOver()) {
    const next = room.engine.getCurrentPlayer();
    if (next && shouldPlayAsBot(room, next)) scheduleBotTurn(gameNs, room);
  }
};

const admitPlayerToLiveGame = (
  gameNs: ReturnType<Server['of']>,
  room: GameRoom,
  userId: string
): boolean => {
  if (!room.engine || room.engine.isGameOver()) return false;
  const added = room.engine.addPlayer(userId);
  if (added) {
    broadcastEngineState(gameNs, room, userId, 'playerJoined');
  }
  return added;
};

export const setupGameNamespace = (io: Server): void => {
  const gameNs = io.of('/game');

  void gameRedisService.subscribeCommands();
  gameRedisService.onRemoteCommand((command) => {
    const room = gameSessionStore.get(command.roomId);
    if (!room?.engine) return;
    void applyEngineMove(gameNs, room, command.userId, command.moveData, command.username);
  });

  gameNs.on('connection', (socket: Socket) => {
    console.log(`Game: ${socket.user?.username} connected`);
    if (socket.user) {
      const userId = socket.user._id.toString();
      void gameRedisService.mapSocket(socket.id, userId);
      void gameRedisService.setPresence(userId, true);
    }

    socket.on(SOCKET_EVENTS.GAME.MATCHMAKING, async (data: { gameSlug: string; settings?: Record<string, unknown> }) => {
      try {
        if (!socket.user) return;

        const gameType = canonicalCoilGameType(data.gameSlug);
        const userId = socket.user._id.toString();

        if (!matchmakingQueue.has(gameType)) {
          matchmakingQueue.set(gameType, new Set());
        }
        const queue = matchmakingQueue.get(gameType)!;

        for (const [roomId, room] of gameSessionStore.entries()) {
          if (room.gameType !== gameType || room.players.has(userId)) {
            continue;
          }
          if (room.settings?.mode === 'private' || room.settings?.mode === 'bots') {
            continue;
          }
          if (gameType === 'rummy' && !sameRummyQueue(room, data.settings || {})) {
            continue;
          }

          const joinInProgress = JOIN_IN_PROGRESS_GAMES.has(gameType);
          if (!joinInProgress && room.engine) {
            continue;
          }
          if (room.players.size >= maxPlayersFor(gameType)) {
            continue;
          }

          const existingMatch = await matchService.getMatch(room.matchId);
          const canJoinWaiting = existingMatch.status === 'waiting';
          const canJoinPlaying = existingMatch.status === 'playing' && joinInProgress && !!room.engine;
          if (!canJoinWaiting && !canJoinPlaying) {
            continue;
          }

          await matchService.joinMatch(room.matchId, userId);
          room.players.set(userId, { socketId: socket.id, ready: true, connected: true });
          socket.join(roomId);
          queue.delete(userId);
          void gameRedisService.dequeueMatchmaking(gameType, userId);
          persistRoom(room);
          gameLogger.info('player_joined', { roomId, userId, gameType });

          const creatorId = Array.from(room.players.keys()).find((id) => id !== userId);
          if (creatorId) {
            const creator = room.players.get(creatorId);
            if (creator) creator.ready = true;
          }

          if (canJoinPlaying) {
            admitPlayerToLiveGame(gameNs, room, userId);
          }

          gameNs.to(roomId).emit(SOCKET_EVENTS.GAME.PLAYER_JOINED, {
            userId: socket.user._id,
            username: socket.user.username,
            avatar: socket.user.avatar,
            elo: socket.user.elo,
            playersCount: room.players.size,
          });

          const updatedMatch = await matchService.getMatch(room.matchId);
          gameNs.to(roomId).emit(
            SOCKET_EVENTS.GAME.MATCH_FOUND,
            buildMatchPayload(room, updatedMatch)
          );

          if (canJoinWaiting) {
            await tryStartGame(gameNs, room);
          }
          return;
        }

        for (const [, room] of gameSessionStore.entries()) {
          if (room.gameType === gameType && room.players.size === 1 && room.players.has(userId)) {
            socket.join(room.roomId);
            queue.add(userId);
            emitCanonical(socket, SOCKET_EVENTS.GAME.ROOM_CREATED, {
              roomId: room.roomId,
              matchId: room.matchId,
              gameType,
            });
            return;
          }
        }

        queue.add(userId);
        void gameRedisService.enqueueMatchmaking(gameType, userId);

        const match = await matchService.createMatch(gameType, userId, data.settings || {});
        const roomId = match.roomId;

        const autoStart = JOIN_IN_PROGRESS_GAMES.has(gameType);
        const room: GameRoom = {
          matchId: match._id.toString(),
          roomId,
          gameType,
          players: new Map([[userId, { socketId: socket.id, ready: autoStart, connected: true }]]),
          gameState: {},
          spectators: new Set(),
          engine: null,
          settings: data.settings || {},
        };

        gameSessionStore.set(room);
        persistRoom(room);
        socket.join(roomId);
        gameLogger.info('game_created', { roomId, matchId: room.matchId, gameType, userId });

        emitCanonical(socket, SOCKET_EVENTS.GAME.ROOM_CREATED, {
          roomId,
          matchId: match._id,
          gameType,
        });

        if (autoStart) {
          await tryStartGame(gameNs, room);
        } else if (data.settings?.mode !== 'private') {
          scheduleBotFill(gameNs, room);
        }
      } catch (error) {
        console.error('Matchmaking error:', error);
        emitGameError(socket, { code: GAME_ERROR_CODES.ROOM_NOT_FOUND, message: 'Failed to find match' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME.CANCEL_MATCHMAKING, async (data?: { roomId?: string }) => {
      if (!socket.user) return;
      const userId = socket.user._id.toString();

      for (const [gameType, queue] of matchmakingQueue.entries()) {
        queue.delete(userId);
        if (queue.size === 0) matchmakingQueue.delete(gameType);
      }
      void gameRedisService.dequeueUser(userId);

      const roomId = data?.roomId;
      if (!roomId) {
        for (const [id, room] of gameSessionStore.entries()) {
          if (room.players.size === 1 && room.players.has(userId)) {
            await handleLeaveRoom(gameNs, socket, id, room);
            break;
          }
        }
        return;
      }

      const room = gameSessionStore.get(roomId);
      if (room) {
        await handleLeaveRoom(gameNs, socket, roomId, room);
      }
    });

    socket.on(SOCKET_EVENTS.GAME.CREATE_ROOM, async (data: { gameType: string; settings?: Record<string, unknown> }) => {
      try {
        if (!socket.user) return;

        const gameType = canonicalCoilGameType(data.gameType);
        const match = await matchService.createMatch(gameType, socket.user._id.toString(), data.settings);
        const roomId = match.roomId;

        const autoStart = JOIN_IN_PROGRESS_GAMES.has(gameType);
        const room: GameRoom = {
          matchId: match._id.toString(),
          roomId,
          gameType,
          players: new Map([[socket.user._id.toString(), { socketId: socket.id, ready: autoStart, connected: true }]]),
          gameState: {},
          spectators: new Set(),
          engine: null,
          settings: data.settings || {},
        };

        gameSessionStore.set(room);
        persistRoom(room);
        socket.join(roomId);
        gameLogger.info('game_created', { roomId, matchId: room.matchId, gameType: data.gameType });

        emitCanonical(socket, SOCKET_EVENTS.GAME.ROOM_CREATED, {
          roomId,
          matchId: match._id,
          gameType: data.gameType,
        });

        if (autoStart) {
          await tryStartGame(gameNs, room);
        } else if (data.settings?.mode !== 'private') {
          scheduleBotFill(gameNs, room);
        }
      } catch (error) {
        emitGameError(socket, { code: GAME_ERROR_CODES.ROOM_NOT_FOUND, message: 'Failed to create room' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME.JOIN_ROOM, async (data: { roomId: string }) => {
      try {
        if (!socket.user) return;

        const userId = socket.user._id.toString();
        const room = await hydrateRoomFromDb(data.roomId);

        if (!room) {
          emitGameError(socket, { code: GAME_ERROR_CODES.ROOM_NOT_FOUND, message: 'Room not found', roomId: data.roomId });
          return;
        }

        const match = await matchService.getMatch(room.matchId);
        const isExistingPlayer = match.players.some((player) => toPlayerId(player.userId) === userId);
        gameSessionStore.clearReconnect(room.roomId, userId);
        void gameRedisService.clearReconnectState(userId);

        if (isExistingPlayer) {
          room.players.set(userId, {
            socketId: socket.id,
            ready: room.players.get(userId)?.ready ?? match.status === 'playing',
            connected: true,
            disconnectedAt: undefined,
          });
          clearBotControlled(room, userId);
          if (room.botTakeoverTimers?.has(userId)) {
            clearTimeout(room.botTakeoverTimers.get(userId));
            room.botTakeoverTimers.delete(userId);
          }
          gameLogger.info('player_reconnected', { roomId: room.roomId, userId, gameType: room.gameType });
        } else {
          await matchService.joinMatch(room.matchId, userId);
          room.players.set(userId, {
            socketId: socket.id,
            ready: JOIN_IN_PROGRESS_GAMES.has(room.gameType) || match.status === 'playing',
            connected: true,
          });
          gameLogger.info('player_joined', { roomId: room.roomId, userId, gameType: room.gameType });
        }

        socket.join(data.roomId);
        persistRoom(room);

        if (!isExistingPlayer && room.engine && JOIN_IN_PROGRESS_GAMES.has(room.gameType)) {
          admitPlayerToLiveGame(gameNs, room, userId);
        }

        const refreshed = await matchService.getMatch(room.matchId);
        emitRoomState(socket, room, refreshed, isExistingPlayer);
        if (isExistingPlayer && isConcealedRoom(room) && room.engine && !room.engine.isGameOver()) {
          scheduleBotTurn(gameNs, room);
        }

        if (!isExistingPlayer && room.engine) {
          gameNs.to(data.roomId).emit(
            SOCKET_EVENTS.GAME.MATCH_FOUND,
            buildMatchPayload(room, refreshed)
          );
        }

        emitCanonical(gameNs.to(data.roomId), SOCKET_EVENTS.GAME.PLAYER_JOINED, {
          userId: socket.user._id,
          username: socket.user.username,
          avatar: socket.user.avatar,
          elo: socket.user.elo,
          playersCount: room.players.size,
          reconnected: isExistingPlayer,
        });

        if (!isExistingPlayer && !room.engine && JOIN_IN_PROGRESS_GAMES.has(room.gameType)) {
          for (const player of room.players.values()) {
            player.ready = true;
          }
          await tryStartGame(gameNs, room);
        } else if (canFillBot(room)) {
          if (refreshed.status === 'playing') {
            await fillBotIntoRoom(gameNs, room, socket);
          } else {
            scheduleBotFill(gameNs, room);
          }
        }
      } catch (error) {
        console.error('Join room error:', error);
        emitGameError(socket, { code: GAME_ERROR_CODES.ROOM_NOT_FOUND, message: 'Failed to join room' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME.LEAVE_ROOM, async (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data.roomId);
      if (!room) return;
      await handleLeaveRoom(gameNs, socket, data.roomId, room);
    });

    socket.on(SOCKET_EVENTS.GAME.READY, async (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data.roomId);
      if (!room) return;

      const player = room.players.get(socket.user._id.toString());
      if (player) {
        player.ready = true;
      }

      await tryStartGame(gameNs, room);
    });

    socket.on(SOCKET_EVENTS.GAME.FILL_BOT, async (data: { roomId?: string }) => {
      if (!socket.user) return;
      const userId = socket.user._id.toString();
      try {
        const room = await resolveBotFillRoom(userId, data?.roomId);
        if (!room) {
          socket.emit('error', { message: 'No waiting match to fill with a bot' });
          return;
        }
        socket.join(room.roomId);
        await fillBotIntoRoom(gameNs, room, socket);
      } catch (error) {
        console.error('Fill bot error:', error);
        socket.emit('error', { message: 'Failed to start bot match' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME.MAKE_MOVE, async (data: unknown) => {
      try {
        if (!socket.user) {
          emitGameError(socket, { code: GAME_ERROR_CODES.UNAUTHENTICATED, message: 'Authentication required' });
          return;
        }

        const parsed = parseIncomingAction(data);
        if (!parsed) {
          emitGameError(socket, { code: GAME_ERROR_CODES.INVALID_ACTION, message: 'Invalid action payload' });
          return;
        }

        const userId = socket.user._id.toString();
        let room = gameSessionStore.get(parsed.roomId);
        if (!room) {
          const remote = await gameRedisService.getSession(parsed.roomId);
          if (remote && remote.ownerInstanceId !== gameRedisService.instanceId) {
            await gameRedisService.publishCommand({
              roomId: parsed.roomId,
              userId,
              username: socket.user.username,
              action: parsed.action,
              moveData: parsed.moveData,
              actionId: parsed.actionId,
              timestamp: parsed.timestamp,
            });
            return;
          }
          room = (await hydrateRoomFromDb(parsed.roomId)) || undefined;
        }
        if (!room) {
          emitGameError(socket, {
            code: GAME_ERROR_CODES.ROOM_NOT_FOUND,
            message: 'Room not found',
            roomId: parsed.roomId,
            actionId: parsed.actionId,
          });
          return;
        }

        const allowed = await gameRedisService.rateLimit(
          userId,
          HIGH_FREQUENCY_GAMES.has(room.gameType) ? 80 : 40
        );
        if (!allowed) {
          emitGameError(socket, new GameError(GAME_ERROR_CODES.RATE_LIMITED, 'Too many actions', {
            actionId: parsed.actionId,
            gameId: room.gameType,
            roomId: room.roomId,
          }));
          return;
        }

        const seen = parsed.actionId ? await gameRedisService.wasActionSeen(room.roomId, parsed.actionId) : false;
        try {
          validateGameAction({
            userId,
            room,
            action: {
              actionId: parsed.actionId,
              type: parsed.action,
              payload: parsed.moveData,
              timestamp: parsed.timestamp ?? Date.now(),
            },
            seenAction: seen,
          });
        } catch (error) {
          if (error instanceof GameError) {
            gameLogger.warn('action_rejected', {
              code: error.code,
              roomId: room.roomId,
              userId,
              actionId: parsed.actionId,
            });
            if (error.code === GAME_ERROR_CODES.DUPLICATE_ACTION) return;
            if (isCoilRushGame(room.gameType) && error.code === GAME_ERROR_CODES.ACTION_NOT_ALLOWED) return;
            emitGameError(socket, error);
            return;
          }
          throw error;
        }

        if (parsed.actionId) {
          await gameRedisService.markActionSeen(room.roomId, parsed.actionId);
        }

        const lockToken = HIGH_FREQUENCY_GAMES.has(room.gameType)
          ? null
          : await gameRedisService.acquireActionLock(room.roomId);

        try {
          const movePayload = parsed.moveData;
          if (isRummyRoom(room) && parsed.actionId) movePayload.actionId = parsed.actionId;
          if (isRummyRoom(room) && parsed.action && !movePayload.action) movePayload.action = parsed.action;

          if (room.engine) {
            const historyBefore = room.engine.getGameState().moveHistory.length;
            const accepted = room.engine.makeMove(userId, movePayload);
            if (isRummyEngine(room.engine) && room.engine.takeDuplicateReplay()) return;
            if (!accepted) {
              gameLogger.warn('action_rejected', { roomId: room.roomId, userId, reason: 'engine_rejected' });
              if (!isCoilRushGame(room.gameType)) {
                emitGameError(socket, {
                  code: GAME_ERROR_CODES.INVALID_ACTION,
                  message: rejectMoveReason(room),
                  gameId: room.gameType,
                  roomId: room.roomId,
                  actionId: parsed.actionId,
                });
              }
              return;
            }

            const snapshot = serializeGameState(room.engine);
            room.gameState = snapshot;
            gameLogger.info('action_accepted', {
              roomId: room.roomId,
              userId,
              action: parsed.action,
              actionId: parsed.actionId,
            });

            const isSnakeSteer =
              isCoilRushGame(room.gameType) &&
              (parsed.action === 'steer' || parsed.action === 'direction');
            if (isSnakeSteer) {
              return;
            }

            const lastApplied = room.engine.getGameState().moveHistory.slice(-1)[0];
            const persistData: Record<string, unknown> = {
              ...movePayload,
              ...(lastApplied?.data || {}),
            };
            if (lastApplied?.action && !persistData.action) {
              persistData.action = lastApplied.action;
            }

            const historyChanged = room.engine.getGameState().moveHistory.length > historyBefore;

            if (historyChanged) {
              const action = parsed.action || lastApplied?.action || 'move';
              if (isConcealedRoom(room)) {
                emitAuthorized(gameNs, room, SOCKET_EVENTS.GAME.MOVE_MADE, {
                  playerId: userId,
                  username: socket.user.username,
                  action,
                  data: persistData,
                  actionId: parsed.actionId,
                  timestamp: new Date(),
                });
                if (isMindiRoom(room)) {
                  await appendMindiReplay(
                    room,
                    { player: userId, action, data: persistData },
                    (matchId, replayData) => matchService.patchReplayData(matchId, replayData)
                  );
                }
                if (isRummyRoom(room)) {
                  await appendRummyReplay(
                    room,
                    { player: userId, action, data: persistData },
                    (matchId, replayData) => matchService.patchReplayData(matchId, replayData)
                  );
                }
              } else {
                emitCanonical(gameNs.to(parsed.roomId), SOCKET_EVENTS.GAME.MOVE_MADE, {
                  playerId: userId,
                  username: socket.user.username,
                  action,
                  data: persistData,
                  gameState: snapshot,
                  actionId: parsed.actionId,
                  timestamp: new Date(),
                });
              }

              if (!isConcealedRoom(room) || !isBotPlayerId(userId)) {
                const persist = matchService.addMove(room.matchId, userId, action, persistData);
                if (HIGH_FREQUENCY_GAMES.has(room.gameType)) {
                  void persist.catch((error) => {
                    gameLogger.error('mongodb_error', { op: 'addMove', error: String(error) });
                  });
                } else {
                  try {
                    await persist;
                  } catch (error) {
                    if (!isConcealedRoom(room)) throw error;
                  }
                  void gameRedisService.saveCheckpoint(room.roomId, snapshot);
                }
              }
            }

            if (room.engine.isGameOver()) {
              const state = room.engine.getGameState();
              await finishMatch(
                gameNs,
                room,
                state.winner,
                state.status === 'draw' ? 'draw' : 'finished'
              );
            } else {
              scheduleBotTurn(gameNs, room);
            }
            return;
          }

          await matchService.addMove(room.matchId, userId, parsed.action, movePayload);
          emitCanonical(gameNs.to(parsed.roomId), SOCKET_EVENTS.GAME.MOVE_MADE, {
            playerId: userId,
            username: socket.user.username,
            action: parsed.action,
            data: movePayload,
            actionId: parsed.actionId,
            timestamp: new Date(),
          });
        } finally {
          if (lockToken) await gameRedisService.releaseActionLock(room.roomId, lockToken);
        }
      } catch (error) {
        gameLogger.error('socket_error', { op: 'makeMove', error: String(error) });
        emitGameError(socket, { code: GAME_ERROR_CODES.INVALID_ACTION, message: 'Failed to make move' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME.SURRENDER, async (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data.roomId);
      if (!room) return;

      const userId = socket.user._id.toString();
      if (isRummyRoom(room) && room.engine && isRummyEngine(room.engine)) {
        room.engine.eliminatePlayer(userId);
        if (room.engine.isGameOver()) {
          const state = room.engine.getGameState();
          await finishMatch(gameNs, room, state.winner, state.status === 'draw' ? 'draw' : 'finished');
        } else {
          broadcastEngineState(gameNs, room, userId, 'drop');
          scheduleBotTurn(gameNs, room);
        }
        return;
      }

      if (isMindiRoom(room) && room.engine && isMindiEngine(room.engine)) {
        const seats = room.engine.getGameState().players;
        const seat = seats.indexOf(userId);
        const oppositeTeam = seats.filter((_, index) => seat >= 0 && index % 2 !== seat % 2);
        const winner = oppositeTeam.find((id) => !isBotPlayerId(id)) || oppositeTeam[0] || null;
        await finishMatch(gameNs, room, winner, 'surrender');
        return;
      }

      const otherPlayers = Array.from(room.players.keys()).filter((id) => id !== userId);

      if (otherPlayers.length >= 1) {
        await finishMatch(gameNs, room, otherPlayers[0], 'surrender');
        return;
      }

      if (JOIN_IN_PROGRESS_GAMES.has(room.gameType)) {
        await finishMatch(gameNs, room, null, 'surrender');
      }
    });

    socket.on(SOCKET_EVENTS.GAME.OFFER_DRAW, (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data.roomId);
      if (!room) return;

      room.drawOfferFrom = socket.user._id.toString();
      socket.to(data.roomId).emit(SOCKET_EVENTS.GAME.DRAW_OFFERED, {
        offeredBy: socket.user._id,
        username: socket.user.username,
      });
    });

    socket.on(SOCKET_EVENTS.GAME.ACCEPT_DRAW, async (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data.roomId);
      if (!room) return;

      if (!room.drawOfferFrom || room.drawOfferFrom === socket.user._id.toString()) {
        socket.emit('error', { message: 'No draw offer to accept' });
        return;
      }

      await finishMatch(gameNs, room, null, 'draw');
    });

    socket.on(SOCKET_EVENTS.GAME.SPECTATE, async (data: { roomId: string }) => {
      if (!socket.user) return;
      let room = gameSessionStore.get(data.roomId);
      if (!room) {
        room = (await hydrateRoomFromDb(data.roomId)) || undefined;
      }
      if (!room) return;

      room.spectators.add(socket.user._id.toString());
      socket.join(data.roomId);

      try {
        const match = await matchService.getMatch(room.matchId);
        socket.emit(SOCKET_EVENTS.GAME.MATCH_FOUND, buildMatchPayload(room, match));
      } catch {
        // ignore
      }

      gameNs.to(data.roomId).emit(SOCKET_EVENTS.GAME.SPECTATOR_JOINED, {
        userId: socket.user._id,
        username: socket.user.username,
        spectatorCount: room.spectators.size,
      });
    });

    // Friend invite to private room
    socket.on('game:inviteFriend', async (data: { friendId: string; roomId: string; gameType: string }) => {
      try {
        if (!socket.user) return;
        await notificationService.create(
          data.friendId,
          'match_invite',
          'Match Invite',
          `${socket.user.username} invited you to play ${data.gameType}`,
          {
            roomId: data.roomId,
            gameType: data.gameType,
            fromUserId: socket.user._id.toString(),
            fromUsername: socket.user.username,
          }
        );

        gameNs.to(`user:${data.friendId}`).emit(SOCKET_EVENTS.NOTIFICATION.MATCH_INVITE, {
          roomId: data.roomId,
          gameType: data.gameType,
          from: {
            id: socket.user._id,
            username: socket.user.username,
            avatar: socket.user.avatar,
          },
        });

        socket.emit('game:inviteSent', { friendId: data.friendId, roomId: data.roomId });
      } catch (error) {
        socket.emit('error', { message: 'Failed to send invite' });
      }
    });

    socket.on(SOCKET_EVENTS.GAME.PAUSE, (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data?.roomId);
      if (!room?.players.has(socket.user._id.toString())) {
        emitGameError(socket, { code: GAME_ERROR_CODES.PLAYER_NOT_IN_GAME, message: 'Player is not in this game' });
        return;
      }
      emitGameError(socket, {
        code: GAME_ERROR_CODES.NOT_SUPPORTED,
        message: 'Pause is not supported for this game',
        gameId: room.gameType,
        roomId: room.roomId,
      });
    });

    socket.on(SOCKET_EVENTS.GAME.RESUME, (data: { roomId: string }) => {
      if (!socket.user) return;
      const room = gameSessionStore.get(data?.roomId);
      if (!room?.players.has(socket.user._id.toString())) {
        emitGameError(socket, { code: GAME_ERROR_CODES.PLAYER_NOT_IN_GAME, message: 'Player is not in this game' });
        return;
      }
      emitGameError(socket, {
        code: GAME_ERROR_CODES.NOT_SUPPORTED,
        message: 'Resume is not supported for this game',
        gameId: room.gameType,
        roomId: room.roomId,
      });
    });

    bindInboundAliases(socket);

    socket.on('disconnect', async () => {
      if (!socket.user) return;
      const userId = socket.user._id.toString();
      void gameRedisService.unmapSocket(socket.id);
      void gameRedisService.setPresence(userId, false);
      void gameRedisService.dequeueUser(userId);

      for (const [, queue] of matchmakingQueue.entries()) {
        queue.delete(userId);
      }

      for (const [roomId, room] of gameSessionStore.entries()) {
        if (room.players.has(userId)) {
          const player = room.players.get(userId);
          if (player) {
            player.socketId = '';
            player.connected = false;
            player.disconnectedAt = Date.now();
          }

          void gameRedisService.setReconnectState(userId, room.roomId, room.matchId, room.gameType);
          persistRoom(room);
          gameLogger.info('player_disconnected', { roomId, userId, gameType: room.gameType });

          emitCanonical(gameNs.to(roomId), SOCKET_EVENTS.GAME.PLAYER_LEFT, {
            userId,
            username: socket.user.username,
            reason: 'disconnect',
            temporary: true,
          });

          const keepPlaying = Boolean(room.engine && !room.engine.isGameOver());
          if (keepPlaying && isConcealedRoom(room)) {
            if (!room.botTakeoverTimers) room.botTakeoverTimers = new Map();
            const existingTimer = room.botTakeoverTimers.get(userId);
            if (existingTimer) clearTimeout(existingTimer);
            room.botTakeoverTimers.set(
              userId,
              setTimeout(() => {
                const current = gameSessionStore.get(roomId);
                const slot = current?.players.get(userId);
                if (!current || !slot || slot.connected || !current.engine || current.engine.isGameOver()) return;
                markBotControlled(current, userId);
                scheduleBotTurn(gameNs, current);
              }, env.gameReconnectGraceMs)
            );
          }
          if (!keepPlaying) {
            gameSessionStore.scheduleReconnect(roomId, userId, env.gameReconnectGraceMs, () => {
              const current = gameSessionStore.get(roomId);
              const slot = current?.players.get(userId);
              if (!current || !slot || slot.connected) return;
              current.players.delete(userId);
              gameLogger.info('player_left', { roomId, userId, reason: 'reconnect_expired' });
              emitCanonical(gameNs.to(roomId), SOCKET_EVENTS.GAME.PLAYER_LEFT, {
                userId,
                reason: 'timeout',
                temporary: false,
              });
              if (current.players.size === 0) {
                clearRoomTimers(current);
                void gameRedisService.deleteSession(current);
                gameSessionStore.delete(roomId);
                void matchService.updateMatchStatus(current.matchId, 'aborted').catch(() => undefined);
              } else {
                persistRoom(current);
              }
            });
          }
        }
        room.spectators.delete(userId);
      }
    });
  });
};

async function handleLeaveRoom(
  gameNs: ReturnType<Server['of']>,
  socket: Socket,
  roomId: string,
  room: GameRoom
): Promise<void> {
  if (!socket.user) return;

  const userId = socket.user._id.toString();
  if (room.engine && !room.engine.isGameOver() && isConcealedRoom(room)) {
    const slot = room.players.get(userId);
    if (slot) {
      slot.socketId = '';
      slot.connected = false;
      slot.disconnectedAt = Date.now();
    }
    markBotControlled(room, userId);
    socket.leave(roomId);
    persistRoom(room);
    emitCanonical(gameNs.to(roomId), SOCKET_EVENTS.GAME.PLAYER_LEFT, {
      userId: socket.user._id,
      username: socket.user.username,
      reason: 'replaced-by-bot',
      temporary: true,
    });
    scheduleBotTurn(gameNs, room);
    return;
  }

  if (room.engine && !room.engine.isGameOver()) {
    room.engine.eliminatePlayer(userId);
    broadcastEngineState(gameNs, room, userId, 'playerLeft');
    if (room.engine.isGameOver()) {
      const state = room.engine.getGameState();
      await finishMatch(
        gameNs,
        room,
        state.winner,
        state.status === 'draw' ? 'draw' : 'finished'
      );
      return;
    }
  }

  room.players.delete(userId);
  socket.leave(roomId);
  gameSessionStore.clearReconnect(roomId, userId);
  gameLogger.info('player_left', { roomId, userId, gameType: room.gameType });

  emitCanonical(gameNs.to(roomId), SOCKET_EVENTS.GAME.PLAYER_LEFT, {
    userId: socket.user._id,
    username: socket.user.username,
  });

  if (room.players.size === 0) {
    clearRoomTimers(room);
    void gameRedisService.deleteSession(room);
    gameSessionStore.delete(roomId);
    await matchService.updateMatchStatus(room.matchId, 'aborted');
  } else {
    persistRoom(room);
  }
}
