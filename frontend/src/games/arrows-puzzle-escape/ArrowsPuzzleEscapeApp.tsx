'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Lightbulb, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { useGameSession } from '@/games/sdk';
import { playArrowsCue } from './audio';
import { ArrowBoard } from './components/ArrowBoard';
import { GameOverOverlay } from './components/GameOverOverlay';
import { HeartsBar } from './components/HeartsBar';
import { LevelCompleteOverlay } from './components/LevelCompleteOverlay';
import { ReadyScreen } from './components/ReadyScreen';
import { SettingsPanel } from './components/SettingsPanel';
import { ArrowsEngine } from './engine';
import { levelScore } from './puzzle';
import type { ArrowsSnapshot } from './types';
import './arrows.css';

interface ArrowsPuzzleEscapeAppProps {
  variant?: 'hub' | 'play';
}

export function ArrowsPuzzleEscapeApp({ variant = 'hub' }: ArrowsPuzzleEscapeAppProps) {
  return (
    <AuthGuard>
      <ArrowsInner variant={variant} />
    </AuthGuard>
  );
}

function ArrowsInner({ variant = 'hub' }: ArrowsPuzzleEscapeAppProps) {
  const [engine] = useState(() => new ArrowsEngine());
  const { start, complete, error: saveError, saving, lastResult } = useGameSession('arrows-puzzle-escape');
  const [snap, setSnap] = useState<ArrowsSnapshot>(() => engine.getSnapshot());
  const snapRef = useRef(snap);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const completionSent = useRef(false);

  const sync = useCallback(() => {
    const next = engine.getSnapshot();
    snapRef.current = next;
    setSnap(next);
  }, [engine]);

  useEffect(() => engine.subscribe(sync), [engine, sync]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => engine.setReducedMotion(mq.matches);
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [engine]);

  const beginLevel = useCallback(async () => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    completionSent.current = false;
    try {
      await start();
      engine.startLevel(snapRef.current.level);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Could not start session');
    } finally {
      setStarting(false);
    }
  }, [engine, start, starting]);

  const prevSnap = useRef(snap);
  useEffect(() => {
    const prev = prevSnap.current;
    if (snap.feedback?.kind === 'blocked' && snap.feedback.tick !== prev.feedback?.tick) {
      playArrowsCue('blocked', snap.soundOn);
    }
    if (snap.feedback?.kind === 'escape' && snap.feedback.tick !== prev.feedback?.tick) {
      playArrowsCue('escape', snap.soundOn);
    }
    if (snap.status === 'completed' && prev.status !== 'completed' && !completionSent.current) {
      completionSent.current = true;
      playArrowsCue('complete', snap.soundOn);
      const stars = snap.stars ?? 1;
      void complete({
        score: levelScore(snap.level, snap.moves, stars, snap.hearts),
        lines: snap.initialArrows.length,
        level: snap.level,
        moves: snap.moves,
        durationMs: snap.startedAt ? Date.now() - snap.startedAt : 0,
        result: 'completed',
      }).catch(() => undefined);
    }
    prevSnap.current = snap;
  }, [snap, complete]);

  const handleEscapeDone = useCallback(
    (id: string, serial: number) => {
      engine.completeEscape(id, serial);
    },
    [engine]
  );

  const handleTap = useCallback(
    (id: string) => {
      if (snapRef.current.status !== 'playing' || snapRef.current.inputLocked) return;
      playArrowsCue('tap', snapRef.current.soundOn);
      engine.tapArrow(id);
    },
    [engine]
  );

  const handleHint = useCallback(() => {
    const ok = engine.hint();
    if (ok) playArrowsCue('hint', snapRef.current.soundOn);
  }, [engine]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const status = snapRef.current.status;
      if (status === 'ready' && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        void beginLevel();
      }
      if (status === 'playing' && !snapRef.current.inputLocked) {
        if (event.key === 'h' || event.key === 'H') {
          event.preventDefault();
          handleHint();
        }
        if (event.key === 'r' || event.key === 'R') {
          event.preventDefault();
          engine.restartLevel();
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          engine.pause();
        }
      }
      if (status === 'paused' && event.key === 'Escape') {
        event.preventDefault();
        engine.resume();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [beginLevel, engine, handleHint]);

  const blockedArrowId = snap.feedback?.kind === 'blocked' ? snap.feedback.arrowId : null;
  const playing = snap.status === 'playing' || snap.status === 'paused';

  return (
    <div className="ape-root" data-variant={variant}>
      <div className="ape-play-shell">
        <header className="ape-top-minimal">
          <Link href="/games" className="ape-back-link">
            ← Back to Games
          </Link>
          <span className="ape-level-tag">Level {snap.level}</span>
          <button
            type="button"
            className="ape-icon-btn"
            onClick={() => engine.toggleSound()}
            aria-label={snap.soundOn ? 'Mute sound' : 'Enable sound'}
          >
            {snap.soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </header>

        {playing && (
          <>
            <div className="ape-hearts-wrap">
              <HeartsBar
                hearts={snap.hearts}
                maxHearts={snap.maxHearts}
                pulseKey={snap.heartPulse}
                reducedMotion={snap.reducedMotion}
              />
            </div>
            <div className="ape-divider" aria-hidden />
            <section className="ape-stage">
              <ArrowBoard
                width={snap.width}
                height={snap.height}
                arrows={snap.arrows}
                hintArrowId={snap.hintArrowId}
                highlightBlockerIds={snap.highlightBlockerIds}
                blockedArrowId={blockedArrowId}
                blockedTick={snap.feedback?.kind === 'blocked' ? snap.feedback.tick : 0}
                escapeArrowId={snap.feedback?.kind === 'escape' ? snap.feedback.arrowId : null}
                escapeGridSteps={snap.feedback?.kind === 'escape' ? snap.feedback.steps : 0}
                escapeSerial={snap.feedback?.kind === 'escape' ? snap.feedback.serial : 0}
                boardEpoch={snap.layoutEpoch}
                paused={snap.status === 'paused'}
                reducedMotion={snap.reducedMotion}
                disabled={snap.status !== 'playing' || snap.inputLocked}
                onTap={handleTap}
                onEscapeDone={handleEscapeDone}
              />
            </section>
            <div className="ape-controls">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Lightbulb className="w-4 h-4" />}
                onClick={handleHint}
                disabled={snap.status !== 'playing' || snap.inputLocked}
              >
                Hint
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<RotateCcw className="w-4 h-4" />}
                onClick={() => engine.restartLevel()}
                disabled={snap.status !== 'playing' && snap.status !== 'paused'}
              >
                Restart
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={snap.status === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                onClick={() => (snap.status === 'paused' ? engine.resume() : engine.pause())}
              >
                {snap.status === 'paused' ? 'Resume' : 'Pause'}
              </Button>
            </div>
          </>
        )}

        {snap.status === 'paused' && (
          <div className="ape-pause-banner" role="status">
            Paused — tap Resume or press Esc
          </div>
        )}

        <SettingsPanel
          open={settingsOpen}
          soundOn={snap.soundOn}
          onClose={() => setSettingsOpen(false)}
          onToggleSound={() => engine.toggleSound()}
        />

        {snap.status === 'ready' && (
          <ReadyScreen
            level={snap.level}
            maxUnlocked={snap.maxUnlocked}
            onStart={() => void beginLevel()}
            starting={starting}
            error={startError}
          />
        )}

        {snap.status === 'completed' && (
          <LevelCompleteOverlay
            level={snap.level}
            moves={snap.moves}
            elapsedMs={snap.startedAt ? Date.now() - snap.startedAt : 0}
            stars={snap.stars ?? 1}
            optimalMoves={snap.optimalMoves}
            heartsLeft={snap.hearts}
            onContinue={() => engine.continueToNextLevel()}
            onReplay={() => engine.replayLevel()}
            canContinue={snap.level < snap.maxUnlocked}
            saving={saving}
            saveError={saveError}
            coins={lastResult?.rewards?.coins}
            xp={lastResult?.rewards?.xp}
          />
        )}

        {snap.status === 'gameover' && (
          <GameOverOverlay level={snap.level} onRetry={() => engine.retryAfterGameOver()} />
        )}
      </div>
    </div>
  );
}
