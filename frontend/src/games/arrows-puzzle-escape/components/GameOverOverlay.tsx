'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface GameOverOverlayProps {
  level: number;
  onRetry: () => void;
}

export function GameOverOverlay({ level, onRetry }: GameOverOverlayProps) {
  return (
    <motion.div className="ape-overlay ape-overlay-light" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="ape-overlay-card ape-overlay-card-light">
        <h2>Out of hearts</h2>
        <p className="ape-copy">Level {level} — try a different order of escapes.</p>
        <div className="ape-complete-actions">
          <Link href="/games">
            <Button variant="outline">Back to Games</Button>
          </Link>
          <Button variant="primary" leftIcon={<RotateCcw className="w-4 h-4" />} onClick={onRetry}>
            Retry
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
