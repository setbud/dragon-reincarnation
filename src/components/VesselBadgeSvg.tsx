import React from 'react';
import { VESSELS, VesselId } from '../data/vessels';

export type GameIconId =
  | 'potion'
  | 'dash'
  | 'ult'
  | 'boss'
  | 'lightning'
  | 'hammer'
  | 'blades'
  | 'crown'
  | 'ring';

export const VesselBadgeSvg: React.FC<{ vesselId: VesselId; size?: number }> = ({
  vesselId,
  size = 48,
}) => {
  const tint = VESSELS[vesselId].tint;
  return (
    <span
      className="vessel-portrait-frame"
      style={
        {
          width: size,
          height: size,
          '--v-tint': tint,
        } as React.CSSProperties
      }
    >
      <img
        src={`./assets/vessels/${vesselId}.jpg`}
        alt={VESSELS[vesselId].name}
        width={size}
        height={size}
        draggable={false}
      />
    </span>
  );
};

export const GameIconImg: React.FC<{
  icon: GameIconId;
  size?: number;
  rounded?: boolean;
}> = ({ icon, size = 32, rounded = true }) => (
  <img
    src={`./assets/icons/${icon}.jpg`}
    alt=""
    aria-hidden="true"
    width={size}
    height={size}
    draggable={false}
    style={{
      width: size,
      height: size,
      objectFit: 'cover',
      borderRadius: rounded ? 8 : '50%',
      border: '1px solid rgba(186, 234, 255, 0.38)',
      boxShadow: '0 3px 8px rgba(2, 10, 24, 0.65)',
      flexShrink: 0,
    }}
  />
);

export function getRelicIconForCard(cardId: string): GameIconId {
  switch (cardId) {
    case 'chain_arc':
    case 'thunder_orb':
    case 'parry_riposte':
      return 'lightning';
    case 'wall_breaker':
    case 'glacial_core':
      return 'hammer';
    case 'twin_fang':
    case 'piercing_rune':
    case 'dragon_slayer':
    case 'hunter_mark':
    case 'mastery_atk':
      return 'blades';
    case 'oil_igniter':
    case 'meteor_crown':
    case 'greed_crown':
    case 'berserk_heart':
    case 'mastery_fortune':
      return 'crown';
    case 'phantom_boots':
      return 'dash';
    case 'venom_nova':
    case 'mastery_vitality':
      return 'potion';
    case 'crimson_fang':
    case 'mana_harvester':
    case 'aegis_ward':
    default:
      return 'ring';
  }
}

export const D20DieSvg: React.FC<{ value: number | null; rolling?: boolean }> = ({
  value,
  rolling,
}) => (
  <svg
    className={rolling ? 'd20-spin' : ''}
    width="104"
    height="104"
    viewBox="0 0 100 100"
    fill="none"
    aria-hidden="true"
  >
    <polygon
      points="50,5 91,28 91,72 50,95 9,72 9,28"
      fill="url(#d20Grad)"
      stroke="#ffd447"
      strokeWidth="3.2"
    />
    <polygon
      points="50,18 78,66 22,66"
      fill="rgba(12, 26, 48, 0.55)"
      stroke="#72f5ff"
      strokeWidth="1.8"
    />
    <line x1="50" y1="5" x2="50" y2="18" stroke="#ffd447" strokeWidth="1.6" />
    <line x1="91" y1="28" x2="78" y2="66" stroke="#ffd447" strokeWidth="1.6" />
    <line x1="9" y1="28" x2="22" y2="66" stroke="#ffd447" strokeWidth="1.6" />
    <line x1="50" y1="95" x2="22" y2="66" stroke="#ffd447" strokeWidth="1.6" />
    <line x1="50" y1="95" x2="78" y2="66" stroke="#ffd447" strokeWidth="1.6" />
    <defs>
      <linearGradient id="d20Grad" x1="10" y1="5" x2="90" y2="95" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#311b59" />
        <stop offset="55%" stopColor="#13294b" />
        <stop offset="100%" stopColor="#091529" />
      </linearGradient>
    </defs>
    <text
      x="50"
      y="57"
      textAnchor="middle"
      fill="#ffe36e"
      fontFamily="Chakra Petch, sans-serif"
      fontWeight="800"
      fontSize="24"
    >
      {value ?? '20'}
    </text>
  </svg>
);
