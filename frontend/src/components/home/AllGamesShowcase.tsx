'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { PlatformPromoTile, ShowcaseGameCard } from '@/components/home/ShowcaseGameCard';
import { ShowcaseCardSkeleton } from '@/components/home/HomeSkeletons';
import { SectionHeader, SectionReveal, StaggerGrid } from '@/components/home/SectionReveal';
import { staggerItem } from '@/lib/motion';
import type { HomeGame } from '@/types/home';

interface AllGamesShowcaseProps {
  games: HomeGame[];
  isLoading?: boolean;
}

export function AllGamesShowcase({ games, isLoading }: AllGamesShowcaseProps) {
  const reduceMotion = useReducedMotion();

  return (
    <SectionReveal id="catalog" className="py-8 md:py-12">
      <div className="home-container">
        <SectionHeader title="17 Games, One Platform" href="/games" linkLabel="Play now →" />
        {isLoading ? (
          <div className="home-showcase-grid">
            {Array.from({ length: 18 }).map((_, index) => (
              <ShowcaseCardSkeleton key={`showcase-sk-${index}`} />
            ))}
          </div>
        ) : (
          <StaggerGrid className="home-showcase-grid">
            {games.map((game, index) => (
              <motion.div key={game.id} variants={reduceMotion ? undefined : staggerItem}>
                <ShowcaseGameCard game={game} priority={index < 6} />
              </motion.div>
            ))}
            <motion.div variants={reduceMotion ? undefined : staggerItem}>
              <PlatformPromoTile />
            </motion.div>
          </StaggerGrid>
        )}
      </div>
    </SectionReveal>
  );
}
