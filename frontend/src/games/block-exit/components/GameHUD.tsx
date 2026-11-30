'use client';

import { formatTime } from './formatTime';

interface GameHUDProps {
  difficulty: string;
  levelIndex: number;
  moves: number;
  optimalMoves: number;
  elapsedMs: number;
  hintsLeft: number;
  bestMoves: number | null;
}

export function GameHUD({
  difficulty,
  levelIndex,
  moves,
  optimalMoves,
  elapsedMs,
  hintsLeft,
  bestMoves,
}: GameHUDProps) {
  return (
    <div className="bex-hud">
      <div className="bex-hud-chip">
        <span className="bex-hud-label">Level</span>
        <strong>
          {difficulty[0].toUpperCase()}
          {difficulty.slice(1)} {levelIndex}
        </strong>
      </div>
      <div className="bex-hud-chip">
        <span className="bex-hud-label">Moves</span>
        <strong>
          {moves}
          {bestMoves != null && <span className="bex-hud-sub"> · best {bestMoves}</span>}
        </strong>
      </div>
      <div className="bex-hud-chip">
        <span className="bex-hud-label">Par</span>
        <strong>{optimalMoves}</strong>
      </div>
      <div className="bex-hud-chip">
        <span className="bex-hud-label">Time</span>
        <strong>{formatTime(elapsedMs)}</strong>
      </div>
      <div className="bex-hud-chip">
        <span className="bex-hud-label">Hints</span>
        <strong>{hintsLeft}</strong>
      </div>
    </div>
  );
}