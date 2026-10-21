import { serializeGameState } from '../factory';
import { gameBotId } from '../ludo-bot';
import { maxPlayersFor } from '../core/limits';
import type { GameRoom } from '../core/types';
import { getBotMove, botThinkDelay, resolveBotDifficulty } from './bot';
import { isRummyEngine } from './engine';
import { clampSeatCount } from './rules';
import { RUMMY_GAME_TYPE, RUMMY_MAX_PLAYERS, RUMMY_MIN_PLAYERS } from './types';

export const isRummyRoom = (room: GameRoom): boolean => room.gameType === RUMMY_GAME_TYPE;

export const rummySeatTarget = (room: GameRoom): number =>
  clampSeatCount(room.settings?.seatCount ?? room.settings?.seats ?? RUMMY_MIN_PLAYERS, RUMMY_MIN_PLAYERS, Math.min(RUMMY_MAX_PLAYERS, maxPlayersFor(RUMMY_GAME_TYPE)));

export const fillRummyBots = (room: GameRoom): string[] => {
  const target = rummySeatTarget(room);
  const added: string[] = [];
  let seat = 1;
  while (room.players.size < target && room.players.size < maxPlayersFor(RUMMY_GAME_TYPE)) {
    let botId = gameBotId(RUMMY_GAME_TYPE, room.roomId, seat);
    while (room.players.has(botId)) {
      seat += 1;
      botId = gameBotId(RUMMY_GAME_TYPE, room.roomId, seat);
    }
    room.players.set(botId, { socketId: '', ready: true, connected: true });
    added.push(botId);
    seat += 1;
  }
  if (added.length > 0 || room.settings?.mode === 'bots') {
    for (const player of room.players.values()) player.ready = true;
  }
  return added;
};

export const sameRummyQueue = (room: GameRoom, settings: Record<string, unknown> = {}): boolean => {
  const formatOf = (value: unknown): string => (value === 'pool' || value === 'deals' ? value : 'points');
  const format = formatOf(settings.format);
  if (formatOf(room.settings?.format) !== format) return false;
  if (format === 'pool' && Number(room.settings?.poolLimit || 101) !== Number(settings.poolLimit || 101)) return false;
  if (format === 'deals' && Number(room.settings?.dealCount || 2) !== Number(settings.dealCount || 2)) return false;
  const seats = (value: unknown) => clampSeatCount(value ?? RUMMY_MIN_PLAYERS, RUMMY_MIN_PLAYERS, RUMMY_MAX_PLAYERS);
  return seats(room.settings?.seatCount ?? room.settings?.seats) === seats(settings.seatCount ?? settings.seats);
};

export const rummyEngineSettings = (settings: Record<string, unknown> = {}): Record<string, unknown> => ({
  ...settings,
  deckSeed: typeof settings._deckSeed === 'string' ? settings._deckSeed : settings.deckSeed,
  botDifficulty: resolveBotDifficulty(settings.botDifficulty),
  seatCount: clampSeatCount(settings.seatCount ?? settings.seats, RUMMY_MIN_PLAYERS, RUMMY_MAX_PLAYERS),
});

export const persistRummySecrets = async (
  room: GameRoom,
  updateSettings: (matchId: string, patch: Record<string, unknown>) => Promise<unknown>
): Promise<void> => {
  if (!room.engine || !isRummyEngine(room.engine)) return;
  const seatOrder = Array.from(room.players.keys());
  const patch = {
    seatOrder,
    seatCount: rummySeatTarget(room),
    _deckSeed: room.engine.getDeckSeed(),
    botDifficulty: room.engine.getDifficulty(),
    mode: room.settings?.mode,
  };
  room.settings = { ...(room.settings || {}), ...patch };
  await updateSettings(room.matchId, patch);
};

export const appendRummyReplay = async (
  room: GameRoom,
  entry: Record<string, unknown>,
  patchReplay: (matchId: string, replayData: Record<string, unknown>) => Promise<unknown>
): Promise<void> => {
  const current = Array.isArray(room.settings?.rummyMoves) ? [...(room.settings.rummyMoves as unknown[])] : [];
  current.push(entry);
  room.settings = { ...(room.settings || {}), rummyMoves: current };
  await patchReplay(room.matchId, { rummyMoves: current });
};

export const hydrateRummyPlayers = (room: GameRoom, settings: Record<string, unknown>): void => {
  const seatOrder = settings.seatOrder;
  if (!Array.isArray(seatOrder)) return;
  for (const raw of seatOrder) {
    const playerId = String(raw);
    if (room.players.has(playerId)) continue;
    room.players.set(playerId, {
      socketId: '',
      ready: true,
      connected: playerId.startsWith('bot:'),
    });
  }
};

export const pickRummyBotMove = (room: GameRoom, botId: string): Record<string, unknown> | null => {
  if (!room.engine || !isRummyEngine(room.engine)) return null;
  return getBotMove(room.engine, botId);
};

export const rummyBotDelay = (room: GameRoom): number => {
  const difficulty = resolveBotDifficulty(
    room.settings?.botDifficulty || (room.engine && isRummyEngine(room.engine) ? room.engine.getDifficulty() : 'medium')
  );
  return botThinkDelay(difficulty);
};

export const rummyRejectReason = (room: GameRoom): string => {
  if (room.engine && isRummyEngine(room.engine)) return room.engine.getLastRejectReason() || 'Invalid move';
  return 'Invalid move';
};

export const refreshRummyClock = (room: GameRoom): void => {
  if (room.engine && isRummyEngine(room.engine) && !room.engine.isGameOver()) {
    room.engine.refreshTurnDeadline();
    room.gameState = serializeGameState(room.engine);
  }
};
