'use client';

import { useEffect, useMemo } from 'react';
import { getHomeHash, scrollToHomeSection } from '@/lib/homeNav';
import { AppShell } from '@/components/layout/AppShell';
import { Footer } from '@/components/layout/Footer';
import { HomeHeader } from '@/components/home/HomeHeader';
import { HeroSection } from '@/components/home/HeroSection';
import { CategorySection } from '@/components/home/CategorySection';
import { AllGamesShowcase } from '@/components/home/AllGamesShowcase';
import { NewReleases } from '@/components/home/NewReleases';
import { MultiplayerSection } from '@/components/home/MultiplayerSection';
import { CommunityCTA } from '@/components/home/CommunityCTA';
import { LeaderboardPreview } from '@/components/home/LeaderboardPreview';
import { TournamentBanner } from '@/components/home/TournamentBanner';
import { RecentlyPlayed } from '@/components/home/RecentlyPlayed';
import { HomeHeroSkeleton } from '@/components/home/HomeSkeletons';
import { HomeAtmosphere } from '@/components/home/atmosphere/HomeAtmosphere';
import { PageTransition } from '@/components/motion/PageTransition';
import { useHomeData } from '@/hooks/useHomeData';
import { categoryGameCounts, pinHomeGame, sortShowcaseGames } from '@/data/home';

export function HomePage() {
  const { data, isLoading } = useHomeData();
  const showHeroSkeleton = isLoading && data.games.length === 0;

  const catalog = useMemo(
    () => sortShowcaseGames(data.games.filter((game) => game.playable)),
    [data.games]
  );

  const releases = useMemo(
    () => pinHomeGame(data.games.filter((game) => game.isNew), 'jigsaw-world', 4),
    [data.games]
  );

  const multiplayerGames = useMemo(
    () => data.games.filter((game) => game.isMultiplayer).slice(0, 5),
    [data.games]
  );

  const counts = useMemo(() => categoryGameCounts(data.games), [data.games]);
  const tournament = data.tournaments[0];

  useEffect(() => {
    const hash = getHomeHash();
    if (!hash) return;
    const timer = window.setTimeout(() => scrollToHomeSection(hash), 160);
    return () => window.clearTimeout(timer);
  }, [data.games.length]);

  return (
    <AppShell>
      <div className="min-h-screen flex flex-col overflow-x-clip relative">
        <HomeAtmosphere />
        <a
          href="#catalog"
          className="sr-only focus:not-sr-only focus:absolute focus:top-20 focus:left-4 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-theme-card focus:text-theme-primary"
        >
          Skip to games
        </a>
        <HomeHeader />
        <PageTransition>
          <main id="main" className="relative z-[1]">
            {showHeroSkeleton ? <HomeHeroSkeleton /> : <HeroSection game={data.featuredGame} />}
            <AllGamesShowcase games={catalog} isLoading={showHeroSkeleton} />
            <CategorySection categories={data.categories} counts={counts} />
            <NewReleases games={releases} isLoading={showHeroSkeleton} />
            <MultiplayerSection
              games={multiplayerGames}
              stats={data.multiplayer}
              isLoading={showHeroSkeleton}
            />
            <LeaderboardPreview players={data.leaderboard} />
            {tournament && <TournamentBanner tournament={tournament} />}
            <RecentlyPlayed games={data.recentGames} />
            <CommunityCTA />
          </main>
        </PageTransition>
        <div className="relative z-[1]">
          <Footer />
        </div>
      </div>
    </AppShell>
  );
}
