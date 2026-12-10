import React from 'react';
import { RankId } from '../types';

interface RankBadgeProps {
  rankId: RankId;
  size?: number;
  className?: string;
}

const PALETTE: Record<
  RankId,
  { primary: string; secondary: string; core: string; glow: string }
> = {
  herald: {
    primary: '#94A3B8',
    secondary: '#475569',
    core: '#CBD5E1',
    glow: 'rgba(148,163,184,0.25)',
  },
  guardian: {
    primary: '#4ADE80',
    secondary: '#15803D',
    core: '#BBF7D0',
    glow: 'rgba(74,222,128,0.28)',
  },
  crusader: {
    primary: '#2DD4BF',
    secondary: '#0F766E',
    core: '#99F6E4',
    glow: 'rgba(45,212,191,0.3)',
  },
  archon: {
    primary: '#38BDF8',
    secondary: '#0369A1',
    core: '#BAE6FD',
    glow: 'rgba(56,189,248,0.35)',
  },
  legend: {
    primary: '#A78BFA',
    secondary: '#6D28D9',
    core: '#DDD6FE',
    glow: 'rgba(167,139,250,0.38)',
  },
  ancient: {
    primary: '#FB7185',
    secondary: '#BE123C',
    core: '#FECDD3',
    glow: 'rgba(251,113,133,0.4)',
  },
  divine: {
    primary: '#FBBF24',
    secondary: '#B45309',
    core: '#FEF08A',
    glow: 'rgba(251,191,36,0.45)',
  },
  immortal: {
    primary: '#F59E0B',
    secondary: '#78350F',
    core: '#FEF9C3',
    glow: 'rgba(245,158,11,0.65)',
  },
};

export const RankBadge: React.FC<RankBadgeProps> = ({
  rankId,
  size = 40,
  className = '',
}) => {
  const c = PALETTE[rankId];
  const isHighTier =
    rankId === 'ancient' || rankId === 'divine' || rankId === 'immortal';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      style={{ filter: `drop-shadow(0 0 8px ${c.glow})` }}
      aria-label={`${rankId} rank badge`}
    >
      {/* Outer Radiant Wings for High Tiers */}
      {isHighTier && (
        <path
          d="M8 24L18 28L14 38L22 40M56 24L46 28L50 38L42 40"
          stroke={c.primary}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
      )}

      {/* Immortal Crown Flame */}
      {rankId === 'immortal' && (
        <path
          d="M24 12L28 6L32 11L36 6L40 12"
          stroke="#FDE047"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Shield Body */}
      <path
        d="M32 10L50 18V33C50 44.5 42 52.5 32 56C22 52.5 14 44.5 14 33V18L32 10Z"
        fill="#111622"
        stroke={c.primary}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M32 14L46 20.5V32.5C46 41.5 39.8 48 32 51C24.2 48 18 41.5 18 32.5V20.5L32 14Z"
        fill={c.secondary}
        fillOpacity="0.28"
        stroke={c.primary}
        strokeOpacity="0.4"
        strokeWidth="1.2"
      />

      {/* Center Emblem */}
      {rankId === 'herald' && (
        <circle cx="32" cy="33" r="6" fill={c.primary} fillOpacity="0.85" />
      )}
      {rankId === 'guardian' && (
        <path
          d="M32 23L40 33L32 43L24 33L32 23Z"
          fill={c.primary}
          fillOpacity="0.9"
        />
      )}
      {rankId === 'crusader' && (
        <path
          d="M32 22V44M22 33H42"
          stroke={c.core}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      )}
      {rankId === 'archon' && (
        <path
          d="M32 21L41 39H23L32 21Z"
          fill={c.primary}
          stroke={c.core}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      )}
      {rankId === 'legend' && (
        <path
          d="M32 20L35.5 28L44 29L37.5 35L39.5 43.5L32 39L24.5 43.5L26.5 35L20 29L28.5 28L32 20Z"
          fill={c.primary}
          stroke={c.core}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {rankId === 'ancient' && (
        <>
          <path
            d="M32 20L41 32L32 45L23 32L32 20Z"
            fill={c.primary}
            stroke={c.core}
            strokeWidth="1.4"
          />
          <circle cx="32" cy="32" r="3.5" fill={c.core} />
        </>
      )}
      {rankId === 'divine' && (
        <>
          <path
            d="M32 19L42 32L32 45L22 32L32 19Z"
            fill={c.primary}
          />
          <path
            d="M21 25L43 39M43 25L21 39"
            stroke={c.core}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )}
      {rankId === 'immortal' && (
        <>
          <path
            d="M32 18L43 32L32 46L21 32L32 18Z"
            fill={c.primary}
            stroke={c.core}
            strokeWidth="1.6"
          />
          <path
            d="M25 27L32 22L39 27L32 42L25 27Z"
            fill={c.core}
            fillOpacity="0.85"
          />
        </>
      )}
    </svg>
  );
};
