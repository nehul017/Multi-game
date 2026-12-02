'use client';

import Link from 'next/link';
import { Crown, Gamepad2 } from 'lucide-react';
import { GameArtwork } from '@/components/home/GameArtwork';
import { GameCardTilt } from '@/components/motion/GameCardTilt';
import { gamePlayHref } from '@/types/home';
import type { HomeGame } from '@/types/home';

const SHOWCASE_TITLES: Record<string, string> = {
  chess: 'Chess',
  'snake-multiplayer': 'Coil Rush',
  'coil-rush': 'Coil Rush',
  ludo: 'Ludo',
  'quiz-battle': 'Quiz Battle',
  'connect-four': 'Connect Four',
  'tic-tac-toe': 'Tic Tac Toe',
  'block-master': 'Block Master',
  'classic-fruit-slots': 'Fruit Slots',
  poker: 'Poker Room',
  mindi: 'Mindi Cot',
  carrom: 'Carrom Classic',
  rummy: 'Indian Rummy',
  'jigsaw-world': 'Jigsaw World',
  'bottle-shooter-3d': 'Bottle Shooter 3D',
  'puzzle-world': 'Puzzle World',
  'arrows-puzzle-escape': 'Arrows – Puzzle Escape',
  'block-exit': 'Block Exit',
};

export function showcaseTitle(game: HomeGame): string {
  return SHOWCASE_TITLES[game.slug] || game.name;
}

interface ShowcaseGameCardProps {
  game: HomeGame;
  priority?: boolean;
}

export function ShowcaseGameCard({ game, priority = false }: ShowcaseGameCardProps) {
  const title = showcaseTitle(game);

  return (
    <GameCardTilt>
      <article className="home-showcase-card">
        <Link href={gamePlayHref(game.slug)} className="home-showcase-link" aria-label={`Play ${title}`}>
          <GameArtwork
            alt={`${title} preview`}
            tone={game.artTone}
            src={game.image}
            priority={priority}
            featured
            className="absolute inset-0"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
          />
          <div className="home-showcase-titlebar">
            <span className="home-showcase-title font-display">{title}</span>
          </div>
        </Link>
      </article>
    </GameCardTilt>
  );
}

export function PlatformPromoTile() {
  return (
    <GameCardTilt>
      <article className="home-showcase-card home-showcase-promo">
        <Link href="/games" className="home-showcase-link home-showcase-promo-link" aria-label="Browse all 17 games">
          <div className="home-showcase-promo-glow" aria-hidden="true" />
          <div className="home-showcase-promo-inner">
            <div className="home-showcase-promo-mark" aria-hidden="true">
              <Gamepad2 className="home-showcase-promo-pad" />
              <Crown className="home-showcase-promo-crown" />
            </div>
            <p className="home-showcase-promo-kicker font-display">17 GAMES</p>
            <p className="home-showcase-promo-headline font-display">ONE PLATFORM</p>
            <p className="home-showcase-promo-sub">PLAY · WIN · ENJOY</p>
          </div>
        </Link>
      </article>
    </GameCardTilt>
  );
}
