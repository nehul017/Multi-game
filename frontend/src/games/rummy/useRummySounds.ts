'use client';

import { useCallback, useEffect, useState } from 'react';

type SoundName = 'draw' | 'discard' | 'turn' | 'win' | 'error';

const TONES: Record<SoundName, number> = {
  draw: 520,
  discard: 340,
  turn: 680,
  win: 784,
  error: 196,
};

export function useRummySounds() {
  const [enabled, setEnabled] = useState(true);
  const [music, setMusic] = useState(true);
  const [hints, setHints] = useState(true);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setEnabled(window.localStorage.getItem('rummy-sound') !== 'off');
    setMusic(window.localStorage.getItem('rummy-music') !== 'off');
    setHints(window.localStorage.getItem('rummy-hints') !== 'off');
  }, []);

  const toggle = useCallback(() => {
    setEnabled((current) => {
      const next = !current;
      window.localStorage.setItem('rummy-sound', next ? 'on' : 'off');
      return next;
    });
  }, []);

  const toggleMusic = useCallback(() => {
    setMusic((current) => {
      const next = !current;
      window.localStorage.setItem('rummy-music', next ? 'on' : 'off');
      return next;
    });
  }, []);

  const toggleHints = useCallback(() => {
    setHints((current) => {
      const next = !current;
      window.localStorage.setItem('rummy-hints', next ? 'on' : 'off');
      return next;
    });
  }, []);

  const play = useCallback(
    (name: SoundName) => {
      if (!enabled || typeof window === 'undefined') return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;
      const audioWindow = window as Window & { webkitAudioContext?: typeof AudioContext };
      const Context = window.AudioContext || audioWindow.webkitAudioContext;
      if (!Context) return;
      const context = new Context();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = name === 'error' ? 'square' : 'sine';
      oscillator.frequency.value = TONES[name];
      gain.gain.value = 0.04;
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + (music && name === 'win' ? 0.45 : 0.18));
      oscillator.stop(context.currentTime + (music && name === 'win' ? 0.48 : 0.2));
      if (music && (name === 'win' || name === 'turn')) {
        const harmony = context.createOscillator();
        const harmonyGain = context.createGain();
        harmony.type = 'triangle';
        harmony.frequency.value = TONES[name] * 1.25;
        harmonyGain.gain.value = 0.02;
        harmony.connect(harmonyGain);
        harmonyGain.connect(context.destination);
        harmony.start();
        harmonyGain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.32);
        harmony.stop(context.currentTime + 0.34);
      }
      window.setTimeout(() => void context.close(), 300);
    },
    [enabled, music]
  );

  return { enabled, music, hints, toggle, toggleMusic, toggleHints, play };
}
