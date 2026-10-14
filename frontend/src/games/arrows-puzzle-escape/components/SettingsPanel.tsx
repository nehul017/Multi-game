'use client';

import { Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface SettingsPanelProps {
  open: boolean;
  soundOn: boolean;
  onClose: () => void;
  onToggleSound: () => void;
}

export function SettingsPanel({ open, soundOn, onClose, onToggleSound }: SettingsPanelProps) {
  if (!open) return null;
  return (
    <div className="ape-settings" role="dialog" aria-label="Game settings">
      <div className="ape-settings-card">
        <div className="ape-settings-head">
          <h3>Settings</h3>
          <button type="button" className="ape-icon-btn" onClick={onClose} aria-label="Close settings">
            <X className="w-4 h-4" />
          </button>
        </div>
        <Button
          variant="secondary"
          className="w-full"
          leftIcon={soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          onClick={onToggleSound}
        >
          Sound {soundOn ? 'on' : 'off'}
        </Button>
        <p className="ape-copy ape-muted">Haptics depend on your device and browser — not simulated here.</p>
      </div>
    </div>
  );
}
