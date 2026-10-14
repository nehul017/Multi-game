'use client';

import { motion } from 'framer-motion';
import { Heart } from 'lucide-react';

interface HeartsBarProps {
  hearts: number;
  maxHearts: number;
  pulseKey: number;
  reducedMotion: boolean;
}

export function HeartsBar({ hearts, maxHearts, pulseKey, reducedMotion }: HeartsBarProps) {
  return (
    <div className="ape-hearts" role="status" aria-label={`${hearts} of ${maxHearts} hearts`}>
      {Array.from({ length: maxHearts }, (_, i) => {
        const filled = i < hearts;
        const lostNow = pulseKey > 0 && i === hearts;
        return (
          <motion.span
            key={i}
            className={filled ? 'ape-heart ape-heart-on' : 'ape-heart ape-heart-off'}
            animate={
              lostNow && !reducedMotion
                ? { scale: [1, 1.25, 0.85, 1], opacity: [1, 1, 0.35] }
                : { scale: 1, opacity: filled ? 1 : 0.28 }
            }
            transition={{ duration: 0.45 }}
          >
            <Heart fill={filled ? 'currentColor' : 'none'} strokeWidth={2} aria-hidden />
          </motion.span>
        );
      })}
    </div>
  );
}
