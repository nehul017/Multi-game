import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { formatGameTitle } from '@/types/home';

const GAME_META: Record<string, Metadata> = {
  'coil-rush': {
    title: 'Coil Rush | Games',
    description: 'Grow your coil, outsmart rivals, and survive the arena.',
  },
  'snake-multiplayer': {
    title: 'Coil Rush | Games',
    description: 'Grow your coil, outsmart rivals, and survive the arena.',
  },
  'block-master': {
    title: 'Block Master | Games',
    description: 'Stack, rotate, and clear under rising pressure in Block Master.',
  },
  'classic-fruit-slots': {
    title: 'Classic Fruit Slots | Games',
    description: 'Spin a classic 5-reel fruit slot machine with server-authoritative results.',
  },
  poker: {
    title: 'Poker Room | Games',
    description: "Play Texas Hold'em, Omaha, Omaha Hi-Lo, and 5 Card Draw on a live casino table.",
  },
  'puzzle-world': {
    title: 'Puzzle World | Games',
    description: 'A growing atlas of clever rooms, riddles, and satisfying snaps.',
  },
  'jigsaw-world': {
    title: 'Jigsaw World | Games',
    description: 'Relax. Challenge yourself. Complete cinematic worlds, one piece at a time.',
  },
  'bottle-shooter-3d': {
    title: 'Bottle Shooter 3D | Games',
    description: 'Take aim, break glass, and master every shot.',
  },
  carrom: {
    title: 'Carrom Classic | Games',
    description: 'Aim, strike, cover the queen, and play first to 5 points.',
  },
  'arrows-puzzle-escape': {
    title: 'Arrows – Puzzle Escape | Games',
    description: 'Untangle the arrows, find the escape route, and clear every board.',
  },
  'block-exit': {
    title: 'Block Exit: Unblock Puzzle | Games',
    description: 'Slide blocks and guide the red escape block through the exit.',
  },
};

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const extra = GAME_META[params.slug];
  if (extra) return extra;
  const name = formatGameTitle(params.slug);
  return {
    title: `${name} | Games`,
    description: `Play ${name} on GAMEHUB.`,
  };
}

export default function GameSlugLayout({ children }: { children: ReactNode }) {
  return children;
}
