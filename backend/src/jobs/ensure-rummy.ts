import { Game } from '../models/game.model';

const RUMMY_CATALOG = {
  name: 'Indian Rummy',
  slug: 'rummy',
  description:
    '13-card Indian Rummy. Points, Pool 101/201, and Deals. Practice with bots or play online.',
  minPlayers: 2,
  maxPlayers: 6,
  category: 'strategy',
  isActive: true,
  settings: {
    handSize: 13,
    botDifficulty: 'medium',
    seatCount: 2,
  },
  thumbnail: '/images/games/rummy.svg',
};

export const ensureRummyCatalog = async (): Promise<void> => {
  const existing = await Game.findOne({ slug: 'rummy' });
  if (existing) {
    existing.isActive = true;
    existing.minPlayers = 2;
    existing.maxPlayers = 6;
    existing.name = RUMMY_CATALOG.name;
    existing.description = RUMMY_CATALOG.description;
    existing.category = RUMMY_CATALOG.category;
    existing.thumbnail = RUMMY_CATALOG.thumbnail;
    existing.settings = { ...(existing.settings || {}), ...RUMMY_CATALOG.settings };
    await existing.save();
    return;
  }
  await Game.create(RUMMY_CATALOG);
  console.log('Catalog game created: Indian Rummy');
};
