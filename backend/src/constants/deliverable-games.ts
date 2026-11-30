/** Catalog slugs with a real client + server implementation (not marketing placeholders). */
export const DELIVERABLE_GAME_SLUGS = [
  'tic-tac-toe',
  'connect-four',
  'chess',
  'snake-multiplayer',
  'ludo',
  'quiz-battle',
  'block-master',
  'classic-fruit-slots',
  'poker',
  'mindi',
  'carrom',
  'rummy',
  'jigsaw-world',
  'bottle-shooter-3d',
  'puzzle-world',
  'arrows-puzzle-escape',
  'block-exit',
] as const;

export type DeliverableGameSlug = (typeof DELIVERABLE_GAME_SLUGS)[number];

export function isDeliverableGameSlug(slug: string): slug is DeliverableGameSlug {
  return (DELIVERABLE_GAME_SLUGS as readonly string[]).includes(slug);
}
