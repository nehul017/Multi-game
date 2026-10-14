import { Game } from '../models/game.model';

const ARROWS_CATALOG = {
  name: 'Arrows – Puzzle Escape',
  slug: 'arrows-puzzle-escape',
  description: 'Untangle the arrows, find the escape route, and clear every board.',
  minPlayers: 1,
  maxPlayers: 1,
  category: 'puzzle',
  isActive: true,
  settings: { mode: 'levels', maxLevel: 999 },
  thumbnail: '/images/games/arrows-puzzle-escape.svg',
};

export const ensureArrowsPuzzleEscapeCatalog = async (): Promise<void> => {
  const existing = await Game.findOne({ slug: 'arrows-puzzle-escape' });
  if (existing) {
    existing.isActive = true;
    existing.minPlayers = 1;
    existing.maxPlayers = 1;
    existing.name = ARROWS_CATALOG.name;
    existing.description = ARROWS_CATALOG.description;
    existing.thumbnail = ARROWS_CATALOG.thumbnail;
    await existing.save();
    return;
  }
  await Game.create(ARROWS_CATALOG);
  console.log('Catalog game created: Arrows – Puzzle Escape');
};
