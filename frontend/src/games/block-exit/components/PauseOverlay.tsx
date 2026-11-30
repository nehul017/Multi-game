'use client';

import { Button } from '@/components/ui/Button';

interface PauseOverlayProps {
  onResume: () => void;
  onRestart: () => void;
  onHowToPlay: () => void;
  onExit: () => void;
}

export function PauseOverlay({ onResume, onRestart, onHowToPlay, onExit }: PauseOverlayProps) {
  return (
    <div className="bex-overlay" role="dialog" aria-label="Paused">
      <div className="bex-overlay-card">
        <h2>Paused</h2>
        <div className="bex-overlay-actions">
          <Button variant="primary" onClick={onResume}>
            Resume
          </Button>
          <Button variant="secondary" onClick={onRestart}>
            Restart
          </Button>
          <Button variant="outline" onClick={onHowToPlay}>
            How to Play
          </Button>
          <Button variant="outline" onClick={onExit}>
            Exit
          </Button>
        </div>
      </div>
    </div>
  );
}