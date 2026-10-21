import { createHash, randomBytes, randomInt } from 'crypto';
import type { RummyCard } from './types';
import { RANKS, SUITS } from './types';

export type Rng = () => number;

export const createDeckSeed = (): string => randomBytes(16).toString('hex');

export const createSeededRng = (seed: string): Rng => {
  const digest = createHash('sha256').update(seed).digest();
  let state = digest.readUInt32LE(0) || 1;
  return () => {
    state += 0x6d2b79f5;
    let next = Math.imul(state ^ (state >>> 15), 1 | state);
    next ^= next + Math.imul(next ^ (next >>> 7), 61 | next);
    return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
  };
};

export const createSecureRng = (): Rng => () => randomInt(0, 2 ** 32) / 2 ** 32;

export const buildRummyDeck = (deckCount: number, printedJokersPerDeck: number): RummyCard[] => {
  const cards: RummyCard[] = [];
  for (let deck = 0; deck < deckCount; deck += 1) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ id: `${deck}-${suit}-${rank}`, suit, rank, deck, printedJoker: false });
      }
    }
    for (let joker = 0; joker < printedJokersPerDeck; joker += 1) {
      cards.push({
        id: `${deck}-joker-${joker}`,
        suit: 'joker',
        rank: 'JOKER',
        deck,
        printedJoker: true,
      });
    }
  }
  return cards;
};

export const shuffleDeck = (deck: RummyCard[], rng: Rng): RummyCard[] => {
  const next = deck.map((card) => ({ ...card }));
  for (let index = next.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(rng() * (index + 1));
    const current = next[index];
    next[index] = next[swap];
    next[swap] = current;
  }
  return next;
};

export const assertUniqueCards = (cards: RummyCard[], label = 'deck'): void => {
  const ids = cards.map((card) => card.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error(`${label} contains duplicate cards`);
  }
};

export const createShuffledDeck = (
  deckCount: number,
  printedJokersPerDeck: number,
  seed?: string,
  testDeck?: RummyCard[]
): { deck: RummyCard[]; seed: string } => {
  const expected = deckCount * (52 + printedJokersPerDeck);
  if (testDeck) {
    if (testDeck.length !== expected) {
      throw new Error(`Test deck must contain ${expected} cards, got ${testDeck.length}`);
    }
    assertUniqueCards(testDeck, 'Test deck');
    return { deck: testDeck.map((card) => ({ ...card })), seed: seed || 'test-deck' };
  }
  const resolved = seed || createDeckSeed();
  const rng = seed ? createSeededRng(seed) : createSecureRng();
  return { deck: shuffleDeck(buildRummyDeck(deckCount, printedJokersPerDeck), rng), seed: resolved };
};
