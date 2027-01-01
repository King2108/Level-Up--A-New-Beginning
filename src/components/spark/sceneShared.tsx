import React from 'react';
import type { SparkPalette } from '../../data/dailySparkQuotes';

export interface SceneRenderProps {
  palette: SparkPalette;
  uid: string;
  vivid: boolean;
  durationSec: number;
}

/**
 * Shared atmospheric backdrop gradient & subtle vignette for every 280x156 Daily Spark stage.
 * Keeps every scene grounded with depth while preserving each quote's unique palette and metaphor.
 */
export const StageBackdrop: React.FC<{
  palette: SparkPalette;
  uid: string;
  lightX?: string;
  lightY?: string;
  lightRadius?: string;
  lightOpacity?: number;
}> = ({ palette, uid, lightX = '50%', lightY = '32%', lightRadius = '62%', lightOpacity = 0.42 }) => (
  <>
    <defs>
      <linearGradient id={`bg-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor={palette.bgTop} />
        <stop offset="100%" stopColor={palette.bgBottom} />
      </linearGradient>
      <radialGradient id={`key-${uid}`} cx={lightX} cy={lightY} r={lightRadius}>
        <stop offset="0%" stopColor={palette.primary} stopOpacity={lightOpacity} />
        <stop offset="55%" stopColor={palette.primary} stopOpacity={lightOpacity * 0.25} />
        <stop offset="100%" stopColor={palette.bgBottom} stopOpacity="0" />
      </radialGradient>
      <radialGradient id={`vig-${uid}`} cx="50%" cy="50%" r="72%">
        <stop offset="60%" stopColor="#000000" stopOpacity="0" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.48" />
      </radialGradient>
    </defs>
    <rect width="280" height="156" fill={`url(#bg-${uid})`} />
    <rect width="280" height="156" fill={`url(#key-${uid})`} />
  </>
);

export const StageVignette: React.FC<{ uid: string }> = ({ uid }) => (
  <rect width="280" height="156" fill={`url(#vig-${uid})`} pointerEvents="none" />
);

/**
 * Helper to create a clean CSS variable object that paces every scene to its storyboard duration.
 */
export function sceneTiming(durationSec: number): React.CSSProperties {
  return { '--ds-dur': `calc(${durationSec}s * var(--lu-spark-speed, 1))` } as React.CSSProperties;
}
