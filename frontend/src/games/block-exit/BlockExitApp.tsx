'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { AuthGuard } from '@/components/auth/AuthGuard';
import { useGameSession } from '@/games/sdk';
import { playBlockExitCue } from './audio';
import { BlockExitEngine } from './engine';
import { levelScore } from './puzzle';
import { blockExitStorage } from './storage';
import type { BlockExitSnapshot } from './types';
import { BlockBoard } from './components/BlockBoard';
import { EntryScreen } from './components/EntryScreen';
import { GameHUD } from './components/GameHUD';
import { HowToPlayModal } from './components/HowToPlayModal';
import { LevelCompleteOverlay } from './components/LevelCompleteOverlay';
import { LevelSelect } from './components/LevelSelect';
import { PauseOverlay } from './components/PauseOverlay';
import './block-exit.css';

interface BlockExitAppProps {
  variant?: 'hub' | 'play';
}

export function BlockExitApp({ variant = 'hub' }: BlockExitAppProps) {
  return (
    <AuthGuard>
      <BlockExitInner variant={variant} />
    </AuthGuard>
  );
}

function BlockExitInner({ variant = 'hub' }: BlockExitAppProps) {
  const [engine] = useState(() => new BlockExitEngine());
  const { start, complete, error: saveError, saving, lastResult } = useGameSession('block-exit');
  const [snap, setSnap] = useState<BlockExitSnapshot>(() => engine.getSnapshot());
  const snapRef = useRef(snap);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const completionSent = useRef(false);
  const [, tick] = useState(0);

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

  useEffect(() => {
    if (snap.status !== 'playing') return undefined;
    const id = window.setInterval(() => tick((n) => n + 1), 500);
    return () => window.clearInterval(id);
  }, [snap.status]);

  const beginLevel = useCallback(async () => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    completionSent.current = false;
    try {
      await start({ difficulty: snapRef.current.difficulty, level: snapRef.current.levelIndex });
      engine.startLevel();
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Could not start session');
    } finally {
      setStarting(false);
    }
  }, [engine, start, starting]);

  const prevSnap = useRef(snap);
  useEffect(() => {
    const prev = prevSnap.current;
    if (snap.feedback?.kind === 'invalid' && snap.feedback.tick !== prev.feedback?.tick) {
      playBlockExitCue('invalid', snap.soundOn);
    }
    if (snap.feedback?.kind === 'win' && snap.feedback.tick !== prev.feedback?.tick) {
      playBlockExitCue('win', snap.soundOn);
    }
    if (snap.status === 'completed' && prev.status !== 'completed' && !completionSent.current) {
      completionSent.current = true;
      const stars = snap.stars ?? 1;
      const elapsed = snap.startedAt ? Date.now() - snap.startedAt : 0;
      void complete({
        score: levelScore(snap.globalId, snap.moves, stars, snap.level.blocks.length),
        lines: snap.level.blocks.length,
        level: snap.globalId,
        moves: snap.moves,
        durationMs: elapsed,
        result: 'completed',
      }).catch(() => undefined);
    }
    prevSnap.current = snap;
  }, [snap, complete]);

  const onSlide = useCallback(
    (blockId: string, delta: number) => {
      if (snapRef.current.status !== 'playing') return;
      const ok = engine.slideBlock(blockId, delta);
      if (ok) playBlockExitCue('move', snapRef.current.soundOn);
    },
    [engine]
  );

  const onHint = () => {
    const hint = engine.hint();
    if (hint) playBlockExitCue('hint', snapRef.current.soundOn);
  };

  const progress = blockExitStorage.loadProgress();
  const levelKey = `${snap.difficulty}:${snap.levelIndex}`;
  const levelProg = progress.levels[levelKey];

  const playHref = variant === 'hub' ? '/games/block-exit/play' : undefined;

  return (
    <div className="bex-root" data-variant={variant}>
      <div className="bex-shell">
        <header className="bex-top">
          <Link href="/games" className="bex-back-link">
            ← Games
          </Link>
          {snap.status === 'playing' || snap.status === 'paused' ? (
            <span className="bex-kicker">
              {snap.difficulty} · L{snap.levelIndex}
            </span>
          ) : (
            <span className="bex-kicker">Puzzle</span>
          )}
          <div className="bex-top-actions">
            <button
              type="button"
              className="bex-icon-btn"
              onClick={() => engine.toggleSound()}
              aria-label={snap.soundOn ? 'Mute' : 'Sound on'}
            >
              {snap.soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {startError && <p className="bex-error">{startError}</p>}

        {snap.status === 'entry' && (
          <EntryScreen
            difficulty={snap.difficulty}
            levelsCompleted={snap.levelsCompleted}
            totalStars={snap.totalStars}
            bestMovesKey={null}
            onPlay={() => void beginLevel()}
            onHowToPlay={() => engine.toggleHowToPlay(true)}
            onDifficulty={(d) => engine.setDifficulty(d)}
            onLevelSelect={() => engine.openLevelSelect()}
          />
        )}

        {snap.status === 'level-select' && (
          <LevelSelect
            difficulty={snap.difficulty}
            maxUnlocked={snap.maxUnlocked}
            levels={progress.levels}
            onSelect={(d, idx) => {
              engine.setDifficulty(d);
              void (async () => {
                try {
                  await start({ difficulty: d, level: idx });
                  engine.startLevel(d, idx);
                } catch (err) {
                  setStartError(err instanceof Error ? err.message : 'Could not start');
                }
              })();
            }}
            onDifficulty={(d) => engine.setDifficulty(d)}
            onBack={() => engine.openEntry()}
          />
        )}

        {(snap.status === 'playing' || snap.status === 'paused' || snap.status === 'completed') && (
          <>
            <GameHUD
              difficulty={snap.difficulty}
              levelIndex={snap.levelIndex}
              moves={snap.moves}
              optimalMoves={snap.optimalMoves}
              elapsedMs={
                snap.status === 'completed'
                  ? snap.elapsedMs
                  : snap.startedAt
                    ? Date.now() - snap.startedAt
                    : 0
              }
              hintsLeft={snap.hintsLeft}
              bestMoves={levelProg?.bestMoves ?? null}
            />
            <section className="bex-stage">
              <BlockBoard
                level={snap.level}
                blocks={snap.blocks}
                hintHighlight={snap.hintHighlight}
                disabled={snap.status !== 'playing'}
                reducedMotion={snap.reducedMotion}
                feedbackTick={snap.feedback?.tick}
                onSlide={onSlide}
              />
            </section>
            <div className="bex-controls">
              <Button variant="outline" size="sm" leftIcon={<Undo2 className="w-4 h-4" />} onClick={() => engine.undo()}>
                Undo
              </Button>
              <Button variant="outline" size="sm" leftIcon={<RotateCcw className="w-4 h-4" />} onClick={() => engine.resetLevel()}>
                Reset
              </Button>
              <Button variant="outline" size="sm" leftIcon={<Lightbulb className="w-4 h-4" />} onClick={onHint}>
                Hint ({snap.hintsLeft})
              </Button>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<Sparkles className="w-4 h-4" />}
                onClick={() => engine.resetLevel()}
              >
                New puzzle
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
          <PauseOverlay
            onResume={() => engine.resume()}
            onRestart={() => engine.resetLevel()}
            onHowToPlay={() => engine.toggleHowToPlay(true)}
            onExit={() => engine.openEntry()}
          />
        )}

        {snap.status === 'completed' && (
          <LevelCompleteOverlay
            levelIndex={snap.levelIndex}
            difficulty={snap.difficulty}
            moves={snap.moves}
            optimalMoves={snap.optimalMoves}
            elapsedMs={snap.elapsedMs}
            stars={snap.stars ?? 1}
            onNext={() => engine.continueToNextLevel()}
            onReplay={() => engine.replayLevel()}
            onLevels={() => engine.openLevelSelect()}
            canContinue={snap.levelIndex < 20}
            saving={saving}
            saveError={saveError}
            coins={lastResult?.rewards?.coins}
            xp={lastResult?.rewards?.xp}
          />
        )}

        <HowToPlayModal open={snap.howToPlayOpen} onClose={() => engine.toggleHowToPlay(false)} />

        {variant === 'hub' && snap.status === 'entry' && playHref && (
          <p className="bex-tagline">
            <Link href={playHref} className="bex-back-link">
              Open full-screen play →
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}