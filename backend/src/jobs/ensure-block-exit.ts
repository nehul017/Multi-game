import { Game } from '../models/game.model';

const CATALOG = {
  name: 'Block Exit: Unblock Puzzle',
  slug: 'block-exit',
  description: 'Slide blocks on a premium grid and guide the red escape block to the exit.',
  minPlayers: 1,
  maxPlayers: 1,
  category: 'puzzle',
  isActive: true,
  settings: { mode: 'levels', maxLevel: 80 },
  thumbnail: '/images/games/block-exit.svg',
};

export const ensureBlockExitCatalog = async (): Promise<void> => {
  const existing = await Game.findOne({ slug: 'block-exit' });
  if (existing) {
    existing.isActive = true;
    existing.minPlayers = 1;
    existing.maxPlayers = 1;
    existing.name = CATALOG.name;
    existing.description = CATALOG.description;
    existing.thumbnail = CATALOG.thumbnail;
    await existing.save();
    return;
  }
  await Game.create(CATALOG);
  console.log('Catalog game created: Block Exit');
};