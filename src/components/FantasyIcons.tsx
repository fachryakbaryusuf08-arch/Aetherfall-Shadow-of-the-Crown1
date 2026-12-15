import type { CSSProperties } from 'react';
import type { ClassType, ElementType, RankTier } from '../types/game';

export function SwordEmblem({ className = 'h-6 w-6', style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} style={style} aria-hidden="true">
      <path
        d="M25.5 4.5L13.2 16.8L15.2 18.8L27.5 6.5L27.5 4.5H25.5Z"
        fill="url(#swordBladeGrad)"
        stroke="#fef08a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M10.2 14.8L17.2 21.8"
        stroke="#C8A96E"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M12.5 19.5L7.5 24.5"
        stroke="#78350f"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="6.5" cy="25.5" r="2.1" fill="#fbbf24" stroke="#78350f" strokeWidth="1" />
      <defs>
        <linearGradient id="swordBladeGrad" x1="13" y1="19" x2="27" y2="5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#e2e8f0" />
          <stop offset="1" stopColor="#fef9c3" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function DashRollEmblem({ className = 'h-5 w-5', style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} style={style} aria-hidden="true">
      <path d="M3 10H10M2 15H8M4 20H11" stroke="#7dd3fc" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
      <circle cx="17.5" cy="7.5" r="2.4" fill="#e0f2fe" />
      <path
        d="M16.5 10.5L12.5 16L16.5 17.5L14 23M16.5 11.5L22.5 14.5L24 19"
        stroke="#e0f2fe"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PotionVialEmblem({ className = 'h-5 w-5', style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} style={style} aria-hidden="true">
      <rect x="11.5" y="3" width="5" height="3" rx="0.8" fill="#d97706" />
      <path d="M11 6.5H17V9.5L21 14.5C22.4 16.3 22 20.8 19.5 22.8C17.2 24.4 10.8 24.4 8.5 22.8C6 20.8 5.6 16.3 7 14.5L11 9.5V6.5Z" fill="rgba(255,255,255,0.12)" stroke="#fca5a5" strokeWidth="1.4" />
      <path d="M7.8 16.2C9.8 15.2 18.2 15.2 20.2 16.2C20.8 18.4 19.8 21.4 18.2 22.2C16.2 23.2 11.8 23.2 9.8 22.2C8.2 21.4 7.2 18.4 7.8 16.2Z" fill="#ef4444" />
      <path d="M10 18.2L11.5 20.5" stroke="#fecaca" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function ClassEmblem({ classType, className = 'h-3.5 w-3.5' }: { classType: ClassType; className?: string }) {
  if (classType === 'Paladin') {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <path d="M10 2L16.5 4.8V9.8C16.5 13.8 13.7 16.9 10 18C6.3 16.9 3.5 13.8 3.5 9.8V4.8L10 2Z" fill="#78350f" stroke="#facc15" strokeWidth="1.5" />
        <path d="M10 5.5V14.5M6.8 9H13.2" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (classType === 'Shadowblade') {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <path d="M16 3L8.5 11.5L10 13L17 4.5L16 3Z" fill="#e9d5ff" />
        <path d="M4 3L11.5 11.5L10 13L3 4.5L4 3Z" fill="#c084fc" />
        <path d="M7 13L4.5 16.5M13 13L15.5 16.5" stroke="#f43f5e" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (classType === 'Arcanist') {
    return (
      <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
        <circle cx="10" cy="6.5" r="3.4" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="1.2" />
        <path d="M10 10V18" stroke="#C8A96E" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M5.5 6.5C5.5 4 7.5 2 10 2C12.5 2 14.5 4 14.5 6.5" stroke="#7dd3fc" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="7.5" r="4" stroke="#fde047" strokeWidth="1.4" fill="rgba(52,211,153,0.28)" />
      <path d="M10 3.5V17.5M7 7.5H13" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function SkillEmblem({
  slot,
  element,
  className = 'h-5 w-5',
  style,
}: {
  slot: 'Q' | 'E' | 'R';
  element: ElementType;
  className?: string;
  style?: CSSProperties;
}) {
  const stroke =
    element === 'Fire'
      ? '#fb923c'
      : element === 'Ice'
      ? '#7dd3fc'
      : element === 'Lightning'
      ? '#d8b4fe'
      : '#fde047';

  if (slot === 'Q') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} style={style} aria-hidden="true">
        <path
          d="M12 3L19 6.2V11.8C19 16.2 16 19.6 12 21C8 19.6 5 16.2 5 11.8V6.2L12 3Z"
          stroke={stroke}
          strokeWidth="1.8"
          fill="rgba(255,255,255,0.08)"
        />
        <circle cx="12" cy="11.5" r="2.6" fill={stroke} />
      </svg>
    );
  }
  if (slot === 'E') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} style={style} aria-hidden="true">
        <path
          d="M4 17C8 8 15 5 20 4C18 10 15 15 7 19"
          stroke={stroke}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path d="M5 13L11 19" stroke="#C8A96E" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} style={style} aria-hidden="true">
      <polygon
        points="12,2 14.8,8.5 22,9.3 16.5,14 18.2,21 12,17.2 5.8,21 7.5,14 2,9.3 9.2,8.5"
        stroke={stroke}
        strokeWidth="1.6"
        fill="rgba(251,191,36,0.22)"
      />
    </svg>
  );
}

export function UltimateEmblem({
  classType,
  className = 'h-6 w-6',
  style,
}: {
  classType: ClassType;
  className?: string;
  style?: CSSProperties;
}) {
  const accent =
    classType === 'Paladin'
      ? '#fde047'
      : classType === 'Shadowblade'
      ? '#e879f9'
      : classType === 'Arcanist'
      ? '#38bdf8'
      : '#6ee7b7';

  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} style={style} aria-hidden="true">
      <path
        d="M14 2L17.2 8.2L24 6.5L20.4 13L26 16.5L19.2 18.6L20.5 25L14 21.4L7.5 25L8.8 18.6L2 16.5L7.6 13L4 6.5L10.8 8.2L14 2Z"
        fill="rgba(251, 191, 36, 0.24)"
        stroke={accent}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="14" r="3.4" fill="#fef08a" stroke="#b45309" strokeWidth="1" />
    </svg>
  );
}

export function RankTierEmblem({
  tier,
  className = 'h-5 w-5',
}: {
  tier: RankTier;
  className?: string;
}) {
  const palette: Record<RankTier, { rim: string; fill: string; gem: string }> = {
    Bronze: { rim: '#d97706', fill: '#451a03', gem: '#fb923c' },
    Silver: { rim: '#e2e8f0', fill: '#1e293b', gem: '#bae6fd' },
    Gold: { rim: '#facc15', fill: '#422006', gem: '#fef08a' },
    Platinum: { rim: '#22d3ee', fill: '#083344', gem: '#a5f3fc' },
    Diamond: { rim: '#60a5fa', fill: '#172554', gem: '#dbeafe' },
    Sovereign: { rim: '#f43f5e', fill: '#4c0519', gem: '#fde047' },
  };
  const c = palette[tier] || palette.Bronze;
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 7L8.5 11L12 4L15.5 11L19 7L17.5 17.5L12 21L6.5 17.5L5 7Z"
        fill={c.fill}
        stroke={c.rim}
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <polygon points="12,11 14.5,14 12,17 9.5,14" fill={c.gem} />
    </svg>
  );
}
