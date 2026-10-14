'use client';

interface GameHUDProps {
  level: number;
  remaining: number;
  moves: number;
  elapsedMs: number;
  maxUnlocked: number;
}

function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function GameHUD({ level, remaining, moves, elapsedMs, maxUnlocked }: GameHUDProps) {
  const progress = Math.min(100, Math.round((level / Math.max(maxUnlocked, level)) * 100));
  return (
    <div className="ape-hud">
      <div className="ape-hud-item">
        <span className="ape-hud-label">Level</span>
        <strong>{level}</strong>
      </div>
      <div className="ape-hud-item">
        <span className="ape-hud-label">Arrows left</span>
        <strong>{remaining}</strong>
      </div>
      <div className="ape-hud-item">
        <span className="ape-hud-label">Moves</span>
        <strong>{moves}</strong>
      </div>
      <div className="ape-hud-item">
        <span className="ape-hud-label">Time</span>
        <strong>{formatTime(elapsedMs)}</strong>
      </div>
      <div className="ape-progress" aria-hidden>
        <div className="ape-progress-fill" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
