export const GAME_ARTWORK: Record<string, string> = {
  chess: '/images/games/chess.jpg',
  'tic-tac-toe': '/images/games/tic-tac-toe.jpg',
  'connect-four': '/images/games/connect-four.jpg',
  'snake-multiplayer': '/images/games/snake.jpg',
  'coil-rush': '/images/games/snake.jpg',
  ludo: '/images/games/ludo.jpg',
  'quiz-battle': '/images/games/quiz.jpg',
  'puzzle-world': '/images/games/puzzle-world.jpg',
  'block-master': '/images/games/block-master.jpg',
  'classic-fruit-slots': '/images/games/classic-fruit-slots.jpg',
  poker: '/images/games/poker.jpg',
  mindi: '/images/games/mindi.jpg',
  'jigsaw-world': '/images/games/jigsaw-world.jpg',
  'bottle-shooter-3d': '/images/games/bottle-shooter-3d.jpg',
  carrom: '/images/games/carrom.jpg',
  rummy: '/images/games/rummy.jpg',
  'arrows-puzzle-escape': '/images/games/arrows-puzzle-escape.jpg',
  'block-exit': '/images/games/block-exit.svg',
};

export const CATEGORY_ARTWORK: Record<string, string> = {
  all: '/images/hero/featured.jpg',
  action: '/images/games/bottle-shooter-3d.jpg',
  adventure: '/images/games/jigsaw-world.jpg',
  racing: '/images/games/snake.jpg',
  rpg: '/images/games/chess.jpg',
  strategy: '/images/games/chess.jpg',
  shooter: '/images/games/bottle-shooter-3d.jpg',
  sports: '/images/games/carrom.jpg',
  puzzle: '/images/games/puzzle-world.jpg',
  simulation: '/images/games/block-master.jpg',
  arcade: '/images/games/snake.jpg',
  multiplayer: '/images/hero/multiplayer.jpg',
};

export const HERO_ARTWORK = '/images/hero/featured.jpg';
export const MULTIPLAYER_ARTWORK = '/images/hero/multiplayer.jpg';
export const FALLBACK_ARTWORK = '/images/games/fallback.svg';

export function artworkForSlug(slug: string): string {
  return GAME_ARTWORK[slug] || FALLBACK_ARTWORK;
}

export function categoryArtwork(id: string): string {
  return CATEGORY_ARTWORK[id] || FALLBACK_ARTWORK;
}

export function isUsableImageSrc(src?: string): src is string {
  if (!src) return false;
  return (
    src.startsWith('/') ||
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('data:')
  );
}

export function resolveGameImage(slug: string, thumbnail?: string): string {
  if (GAME_ARTWORK[slug]) return GAME_ARTWORK[slug];
  if (isUsableImageSrc(thumbnail) && !thumbnail.endsWith('.png')) return thumbnail;
  if (isUsableImageSrc(thumbnail) && thumbnail.startsWith('http')) return thumbnail;
  return FALLBACK_ARTWORK;
}
