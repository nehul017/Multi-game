import { GAME_ARTWORK, HERO_ARTWORK } from '@/data/artwork';
import type {
  FeaturedGame,
  GameArtTone,
  HomeCategory,
  HomeCategoryId,
  LibraryCategory,
  LibraryCategoryId,
  HomeData,
  HomeGame,
  HomeGameCategoryId,
  HomeLeaderboardEntry,
  HomeSearchFilter,
  HomeTournament,
  RecentGame,
} from '@/types/home';

export const HOME_CATEGORIES: HomeCategory[] = [
  { id: 'all', label: 'All Games', icon: '🎮', tone: 'violet' },
  { id: 'action', label: 'Action', icon: '🔥', tone: 'crimson' },
  { id: 'adventure', label: 'Adventure', icon: '🗺️', tone: 'forest' },
  { id: 'racing', label: 'Racing', icon: '🏎️', tone: 'racing' },
  { id: 'rpg', label: 'RPG', icon: '⚔️', tone: 'ember' },
  { id: 'strategy', label: 'Strategy', icon: '♟️', tone: 'frost' },
  { id: 'shooter', label: 'Shooter', icon: '🎯', tone: 'galaxy' },
  { id: 'sports', label: 'Sports', icon: '⚽', tone: 'arena' },
  { id: 'puzzle', label: 'Puzzle', icon: '🧩', tone: 'cyber' },
  { id: 'simulation', label: 'Simulation', icon: '🏗️', tone: 'shadow' },
  { id: 'arcade', label: 'Arcade', icon: '👾', tone: 'cyber' },
  { id: 'multiplayer', label: 'Multiplayer', icon: '👥', tone: 'arena' },
];

interface CatalogDraft {
  name: string;
  genres: string[];
  category: HomeGameCategoryId;
  description: string;
  rating: number;
  onlinePlayers: number;
  plays: number;
  artTone: GameArtTone;
  slug?: string;
  id?: string;
  image?: string;
  isNew?: boolean;
  isTrending?: boolean;
  isFeatured?: boolean;
  isMultiplayer?: boolean;
  minPlayers?: number;
  maxPlayers?: number;
  playable?: boolean;
}

function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function catalogGame(draft: CatalogDraft): HomeGame {
  const slug = draft.slug || toSlug(draft.name);
  const isMultiplayer = Boolean(draft.isMultiplayer || draft.genres.includes('Multiplayer'));

  return {
    id: draft.id || slug,
    slug,
    name: draft.name,
    description: draft.description,
    genre: draft.genres.join(' / '),
    genres: draft.genres,
    category: draft.category,
    rating: draft.rating,
    onlinePlayers: draft.onlinePlayers,
    plays: draft.plays,
    image: draft.image || GAME_ARTWORK[slug],
    artTone: draft.artTone,
    isNew: draft.isNew,
    isTrending: draft.isTrending,
    isFeatured: draft.isFeatured,
    isMultiplayer,
    minPlayers: draft.minPlayers,
    maxPlayers: draft.maxPlayers,
    tags: draft.genres,
    playable: Boolean(draft.playable),
  };
}

export const HOME_GAMES: HomeGame[] = [
  catalogGame({
    id: 'chess',
    slug: 'chess',
    name: 'Chess',
    description: 'The classic mind sport, rebuilt for ranked play. Outthink opponents, watch the clock, and climb the board.',
    genres: ['Strategy', 'Multiplayer'],
    category: 'strategy',
    rating: 4.9,
    onlinePlayers: 1860,
    plays: 12480,
    image: GAME_ARTWORK.chess,
    artTone: 'ember',
    isFeatured: false,
    isTrending: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 2,
    playable: true,
  }),
  catalogGame({
    id: 'snake-multiplayer',
    slug: 'snake-multiplayer',
    name: 'Coil Rush',
    description: 'Grow your coil, outsmart rivals, and survive the arena.',
    genres: ['Arcade', 'Multiplayer'],
    category: 'arcade',
    rating: 4.7,
    onlinePlayers: 2400,
    plays: 9860,
    image: GAME_ARTWORK['snake-multiplayer'],
    artTone: 'cyber',
    isTrending: true,
    isNew: true,
    isMultiplayer: true,
    minPlayers: 1,
    maxPlayers: 50,
    playable: true,
  }),
  catalogGame({
    id: 'ludo',
    slug: 'ludo',
    name: 'Ludo',
    description: 'Race your tokens home in a modern multiplayer classic for 2-4 players.',
    genres: ['Arcade', 'Multiplayer'],
    category: 'arcade',
    rating: 4.5,
    onlinePlayers: 1120,
    plays: 7420,
    image: GAME_ARTWORK.ludo,
    artTone: 'forest',
    isTrending: true,
    isNew: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 4,
    playable: true,
  }),
  catalogGame({
    id: 'quiz-battle',
    slug: 'quiz-battle',
    name: 'Quiz Battle',
    description: 'Rapid-fire trivia battles. Answer fast, climb the room, and outscore the lobby.',
    genres: ['Puzzle', 'Multiplayer'],
    category: 'puzzle',
    rating: 4.6,
    onlinePlayers: 740,
    plays: 5310,
    image: GAME_ARTWORK['quiz-battle'],
    artTone: 'violet',
    isTrending: true,
    isNew: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 8,
    playable: true,
  }),
  catalogGame({
    id: 'connect-four',
    slug: 'connect-four',
    name: 'Connect Four',
    description: 'Drop, block, and connect four under pressure in this ranked duel.',
    genres: ['Puzzle', 'Strategy'],
    category: 'puzzle',
    rating: 4.4,
    onlinePlayers: 640,
    plays: 6180,
    image: GAME_ARTWORK['connect-four'],
    artTone: 'racing',
    isTrending: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 2,
    playable: true,
  }),
  catalogGame({
    id: 'tic-tac-toe',
    slug: 'tic-tac-toe',
    name: 'Tic Tac Toe',
    description: 'A sharper, ranked take on the original grid duel. Get three in a row.',
    genres: ['Puzzle', 'Strategy'],
    category: 'puzzle',
    rating: 4.3,
    onlinePlayers: 520,
    plays: 8940,
    image: GAME_ARTWORK['tic-tac-toe'],
    artTone: 'frost',
    isNew: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 2,
    playable: true,
  }),
  catalogGame({
    id: 'block-master',
    slug: 'block-master',
    name: 'Block Master',
    description: 'Stack, rotate, and clear under rising pressure.',
    genres: ['Puzzle', 'Arcade'],
    category: 'puzzle',
    rating: 4.6,
    onlinePlayers: 0,
    plays: 7460,
    image: GAME_ARTWORK['block-master'],
    artTone: 'cyber',
    isNew: true,
    isTrending: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
  catalogGame({
    id: 'classic-fruit-slots',
    slug: 'classic-fruit-slots',
    name: 'Classic Fruit Slots',
    description: 'A classic 5-reel fruit slot machine. Spin cherries, bells, and lucky sevens for line wins.',
    genres: ['Arcade', 'Casino'],
    category: 'arcade',
    rating: 4.8,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK['classic-fruit-slots'],
    artTone: 'ember',
    isNew: true,
    isTrending: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
  catalogGame({
    id: 'poker',
    slug: 'poker',
    name: 'Poker Room',
    description: "Texas Hold'em, Omaha, Omaha Hi-Lo, and 5 Card Draw on a live casino table.",
    genres: ['Arcade', 'Casino', 'Multiplayer'],
    category: 'arcade',
    rating: 4.9,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK.poker,
    artTone: 'forest',
    isNew: true,
    isTrending: true,
    isFeatured: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 9,
    playable: true,
  }),
  catalogGame({
    id: 'mindi',
    slug: 'mindi',
    name: 'Mindi Cot',
    description: '4-player partnership card game. Capture tens with your partner across a live felt table.',
    genres: ['Strategy', 'Cards', 'Multiplayer'],
    category: 'strategy',
    rating: 4.8,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK.mindi,
    artTone: 'violet',
    isNew: true,
    isTrending: true,
    isMultiplayer: true,
    minPlayers: 4,
    maxPlayers: 4,
    playable: true,
  }),
  catalogGame({
    id: 'carrom',
    slug: 'carrom',
    name: 'Carrom Classic',
    description: 'Premium 2-player carrom. Aim, strike, cover the queen, and play to 5 points.',
    genres: ['Arcade', 'Multiplayer', 'Board'],
    category: 'arcade',
    rating: 4.8,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK.carrom,
    artTone: 'ember',
    isNew: true,
    isTrending: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 2,
    playable: true,
  }),
  catalogGame({
    id: 'rummy',
    slug: 'rummy',
    name: 'Indian Rummy',
    description: '13-card Indian Rummy. Points, Pool, and Deals, plus practice tables.',
    genres: ['Strategy', 'Cards', 'Multiplayer'],
    category: 'strategy',
    rating: 4.8,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK.rummy,
    artTone: 'forest',
    isNew: true,
    isTrending: true,
    isMultiplayer: true,
    minPlayers: 2,
    maxPlayers: 6,
    playable: true,
  }),
  catalogGame({
    id: 'jigsaw-world',
    slug: 'jigsaw-world',
    name: 'Jigsaw World',
    description: 'Relax. Challenge yourself. Complete cinematic worlds, one piece at a time.',
    genres: ['Puzzle', 'Casual'],
    category: 'puzzle',
    rating: 4.7,
    onlinePlayers: 0,
    plays: 6120,
    image: GAME_ARTWORK['jigsaw-world'],
    artTone: 'shadow',
    isNew: true,
    isTrending: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
  catalogGame({
    id: 'bottle-shooter-3d',
    slug: 'bottle-shooter-3d',
    name: 'Bottle Shooter 3D',
    description: 'Take aim, break glass, and master every shot.',
    genres: ['Shooting', 'Medium'],
    category: 'shooter',
    rating: 4.7,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK['bottle-shooter-3d'],
    artTone: 'ember',
    isNew: true,
    isTrending: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
  catalogGame({
    id: 'puzzle-world',
    slug: 'puzzle-world',
    name: 'Puzzle World',
    description: 'A growing atlas of clever rooms, riddles, and satisfying snaps.',
    genres: ['Puzzle', 'Casual'],
    category: 'puzzle',
    rating: 4.5,
    onlinePlayers: 0,
    plays: 8640,
    image: GAME_ARTWORK['puzzle-world'],
    artTone: 'violet',
    isNew: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
  catalogGame({
    id: 'arrows-puzzle-escape',
    slug: 'arrows-puzzle-escape',
    name: 'Arrows – Puzzle Escape',
    description: 'Untangle the arrows, find the escape route, and clear every board.',
    genres: ['Puzzle', 'Casual'],
    category: 'puzzle',
    rating: 4.6,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK['arrows-puzzle-escape'],
    artTone: 'cyber',
    isNew: true,
    isTrending: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
  catalogGame({
    id: 'block-exit',
    slug: 'block-exit',
    name: 'Block Exit: Unblock Puzzle',
    description: 'Slide blocks on a premium grid and guide the red escape block to the exit.',
    genres: ['Puzzle', 'Brain'],
    category: 'puzzle',
    rating: 4.7,
    onlinePlayers: 0,
    plays: 0,
    image: GAME_ARTWORK['block-exit'],
    artTone: 'violet',
    isNew: true,
    isTrending: true,
    isMultiplayer: false,
    minPlayers: 1,
    maxPlayers: 1,
    playable: true,
  }),
];

export const SHOWCASE_GAME_SLUGS = HOME_GAMES.map((game) => game.slug);

export function sortShowcaseGames(games: HomeGame[]): HomeGame[] {
  const order = new Map(
    SHOWCASE_GAME_SLUGS.flatMap((slug, index) =>
      slug === 'snake-multiplayer'
        ? [
            [slug, index] as const,
            ['coil-rush', index] as const,
          ]
        : [[slug, index] as const]
    )
  );
  return [...games].sort(
    (a, b) => (order.get(a.slug) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.slug) ?? Number.MAX_SAFE_INTEGER)
  );
}

const featuredBase = HOME_GAMES.find((game) => game.isFeatured) || HOME_GAMES[0];

export const FEATURED_GAME: FeaturedGame = {
  ...featuredBase,
  badge: 'FEATURED GAME',
  image: featuredBase.image,
};

export const FEATURED_BACKDROP = HERO_ARTWORK;

export const RECENT_GAMES: RecentGame[] = [
  {
    id: 'recent-chess',
    slug: 'chess',
    name: 'Chess',
    lastPlayed: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
    progress: 68,
    artTone: 'ember',
    image: GAME_ARTWORK.chess,
    playable: true,
  },
  {
    id: 'recent-snake',
    slug: 'snake-multiplayer',
    name: 'Coil Rush',
    lastPlayed: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    progress: 41,
    artTone: 'cyber',
    image: GAME_ARTWORK['snake-multiplayer'],
    playable: true,
  },
  {
    id: 'recent-ludo',
    slug: 'ludo',
    name: 'Ludo',
    lastPlayed: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    progress: 22,
    artTone: 'forest',
    image: GAME_ARTWORK.ludo,
    playable: true,
  },
];

export const HOME_LEADERBOARD: HomeLeaderboardEntry[] = [
  { rank: 1, userId: 'p1', username: 'NovaKnight', level: 48, xp: 128400, wins: 412 },
  { rank: 2, userId: 'p2', username: 'AetherFox', level: 44, xp: 109220, wins: 367 },
  { rank: 3, userId: 'p3', username: 'VantaPrime', level: 41, xp: 96410, wins: 339 },
];

export const HOME_TOURNAMENTS: HomeTournament[] = [
  {
    id: 'weekly-arena',
    title: 'READY TO COMPETE?',
    description: 'Join the weekly tournament and compete for exclusive rewards.',
    prizePool: '$10,000',
    players: 1842,
    maxPlayers: 2048,
    countdown: '2d 14h 32m',
  },
];

export const MOCK_HOME_DATA: HomeData = {
  featuredGame: FEATURED_GAME,
  games: HOME_GAMES,
  categories: HOME_CATEGORIES,
  recentGames: RECENT_GAMES,
  leaderboard: HOME_LEADERBOARD,
  tournaments: HOME_TOURNAMENTS,
  multiplayer: {
    onlinePlayers: 12400,
    activeRooms: 248,
  },
};

export const SEARCH_FILTERS: { id: HomeSearchFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'popular', label: 'Popular' },
  { id: 'new', label: 'New' },
  { id: 'top-rated', label: 'Top Rated' },
  { id: 'multiplayer', label: 'Multiplayer' },
];

export type LibrarySort = 'popular' | 'name' | 'rating' | 'new';

export const LIBRARY_SORT_OPTIONS: { value: LibrarySort; label: string }[] = [
  { value: 'popular', label: 'Popular' },
  { value: 'name', label: 'Name A–Z' },
  { value: 'rating', label: 'Top rated' },
  { value: 'new', label: 'Newest' },
];

const LIBRARY_FOCUS_IDS: LibraryCategoryId[] = [
  'all',
  'chess',
  'strategy',
  'puzzle',
  'arcade',
  'multiplayer',
  'casual',
];

const LIBRARY_EXTRA_CATEGORIES: LibraryCategory[] = [
  { id: 'chess', label: 'Chess', icon: '♟️', tone: 'frost' },
  { id: 'casual', label: 'Casual', icon: '🎲', tone: 'violet' },
];

const LIBRARY_CATEGORY_MAP = new Map<LibraryCategoryId, LibraryCategory>([
  ...HOME_CATEGORIES.map((category) => [category.id, category] as const),
  ...LIBRARY_EXTRA_CATEGORIES.map((category) => [category.id, category] as const),
]);

export const LIBRARY_CATEGORIES: LibraryCategory[] = [
  ...LIBRARY_FOCUS_IDS.map((id) => LIBRARY_CATEGORY_MAP.get(id)).filter(
    (category): category is LibraryCategory => Boolean(category)
  ),
  ...HOME_CATEGORIES.filter((category) => !LIBRARY_FOCUS_IDS.includes(category.id)),
];

export function getHomeCategory(id: string): HomeCategory | LibraryCategory | undefined {
  return LIBRARY_CATEGORIES.find((category) => category.id === id) || HOME_CATEGORIES.find((category) => category.id === id);
}

export function categoryHref(id: string): string {
  if (!id || id === 'all') return '/games';
  return `/games?category=${id}`;
}

export function formatPlayerCount(count: number): string {
  if (count >= 1000) {
    const value = count / 1000;
    return `${value >= 10 ? Math.round(value) : value.toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

export function gameMatchesCategory(game: HomeGame, category: string): boolean {
  if (!category || category === 'all') return true;
  if (category === 'multiplayer') return Boolean(game.isMultiplayer);
  if (category === 'casual') return !game.isMultiplayer;
  if (category === 'chess') {
    const haystack = [game.slug, game.name, ...game.tags, ...game.genres].join(' ').toLowerCase();
    return haystack.includes('chess');
  }
  return (
    game.category === category ||
    game.tags.some((tag) => tag.toLowerCase() === category) ||
    game.genres.some((genre) => genre.toLowerCase() === category)
  );
}

export function filterGamesByCategory(games: HomeGame[], category: string): HomeGame[] {
  return games.filter((game) => gameMatchesCategory(game, category));
}

export function pinHomeGame(games: HomeGame[], slug: string, limit: number): HomeGame[] {
  const pinned = games.filter((game) => game.slug === slug);
  const rest = games.filter((game) => game.slug !== slug);
  return [...pinned, ...rest].slice(0, limit);
}

export function filterHomeGames(games: HomeGame[], filter: HomeSearchFilter): HomeGame[] {
  switch (filter) {
    case 'popular':
      return [...games].sort((a, b) => b.plays + b.onlinePlayers - (a.plays + a.onlinePlayers));
    case 'new':
      return games.filter((game) => game.isNew);
    case 'top-rated':
      return [...games].sort((a, b) => b.rating - a.rating);
    case 'multiplayer':
      return games.filter((game) => game.isMultiplayer);
    default:
      return games;
  }
}

export function searchGames(games: HomeGame[], query: string): HomeGame[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return games;
  return games.filter((game) => {
    const haystack = [
      game.name,
      game.genre,
      game.description,
      game.category,
      ...game.tags,
      ...game.genres,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

export function sortLibraryGames(games: HomeGame[], sort: LibrarySort): HomeGame[] {
  const next = [...games];
  switch (sort) {
    case 'name':
      return next.sort((a, b) => a.name.localeCompare(b.name));
    case 'rating':
      return next.sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
    case 'new':
      return next.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)) || b.plays - a.plays);
    case 'popular':
    default:
      return next.sort((a, b) => b.plays + b.onlinePlayers - (a.plays + a.onlinePlayers));
  }
}

export function getLibraryFeaturedGames(games: HomeGame[], limit = 3): HomeGame[] {
  const featured = games.filter((game) => game.isFeatured);
  if (featured.length > 0) return featured.slice(0, limit);
  const playable = games.filter((game) => game.playable);
  if (playable.length > 0) return playable.slice(0, limit);
  return games.slice(0, limit);
}

export function categoryGameCounts(games: HomeGame[]): Record<string, number> {
  return HOME_CATEGORIES.reduce<Record<string, number>>((counts, category) => {
    counts[category.id] =
      category.id === 'all' ? games.length : filterGamesByCategory(games, category.id).length;
    return counts;
  }, {});
}

export function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (
    payload &&
    typeof payload === 'object' &&
    'data' in payload &&
    Array.isArray((payload as { data: unknown }).data)
  ) {
    return (payload as { data: T[] }).data;
  }
  return [];
}

export function playerCountLabel(game: HomeGame): string | undefined {
  if (!game.minPlayers && !game.maxPlayers) return undefined;
  const min = game.minPlayers || 2;
  const max = game.maxPlayers || min;
  if (min === max) return `${max} PLAYERS`;
  return `${min}-${max} PLAYERS`;
}

export function isHomeCategoryId(value: string): value is HomeCategoryId {
  return HOME_CATEGORIES.some((category) => category.id === value);
}
