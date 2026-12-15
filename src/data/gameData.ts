import type {
  ClassType,
  Difficulty,
  ElementType,
  GameModeType,
  GearSlot,
  InventoryGearItem,
  PlayerProfile,
  RankTier,
  Rarity,
  SecondaryItemStats,
} from '../types/game';

export const ELEMENT_META: Record<
  ElementType,
  {
    label: string;
    shortEffect: string;
    text: string;
    border: string;
    bg: string;
    hex: number;
    cssHex: string;
  }
> = {
  Fire: {
    label: 'Fire',
    shortEffect: 'Burn DoT 3 dtk',
    text: 'text-orange-300',
    border: 'border-orange-500/50',
    bg: 'bg-orange-950/55',
    hex: 0xf97316,
    cssHex: '#f97316',
  },
  Ice: {
    label: 'Ice',
    shortEffect: 'Chill -25% Speed',
    text: 'text-sky-300',
    border: 'border-sky-400/50',
    bg: 'bg-sky-950/55',
    hex: 0x38bdf8,
    cssHex: '#38bdf8',
  },
  Lightning: {
    label: 'Lightning',
    shortEffect: 'Chain Spark AoE',
    text: 'text-purple-300',
    border: 'border-purple-400/55',
    bg: 'bg-purple-950/55',
    hex: 0xa855f7,
    cssHex: '#a855f7',
  },
  Light: {
    label: 'Light',
    shortEffect: '+25% vs Undead/Abyss',
    text: 'text-yellow-200',
    border: 'border-yellow-400/55',
    bg: 'bg-amber-950/55',
    hex: 0xfde047,
    cssHex: '#fde047',
  },
};

export interface ClassDefinition {
  id: ClassType;
  name: string;
  role: string;
  weaponLabel: string;
  description: string;
  baseHp: number;
  baseMp: number;
  baseAtk: number;
  baseDef: number;
  moveSpeed: number;
  attackRange: number;
  primaryColor: string;
  accentColor: string;
  defaultElement: ElementType;
  trailColor: string;
  skills: {
    key: 'Q' | 'E' | 'R';
    name: string;
    mpCost: number;
    cooldown: number;
    element: ElementType;
    description: string;
  }[];
}

export const DASH_COOLDOWN = 1.6;

export interface DailyQuestDefinition {
  key: 'kills' | 'bossKills' | 'gachaPulls' | 'expeditions';
  title: string;
  description: string;
  target: number;
  rewardGold: number;
  rewardTickets: number;
}

export const DAILY_QUEST_DEFINITIONS: DailyQuestDefinition[] = [
  {
    key: 'kills',
    title: 'Pemburu Monster',
    description: 'Kalahkan 15 monster di map mana pun',
    target: 15,
    rewardGold: 1500,
    rewardTickets: 0,
  },
  {
    key: 'bossKills',
    title: 'Penakluk Boss',
    description: 'Kalahkan 1 Boss Map',
    target: 1,
    rewardGold: 3000,
    rewardTickets: 1,
  },
  {
    key: 'gachaPulls',
    title: 'Pencari Relik',
    description: 'Lakukan 3x tarikan di Altar Mystic Gacha',
    target: 3,
    rewardGold: 2000,
    rewardTickets: 2,
  },
  {
    key: 'expeditions',
    title: 'Penjelajah Aetherfall',
    description: 'Selesaikan 2 ekspedisi/dungeon',
    target: 2,
    rewardGold: 2500,
    rewardTickets: 1,
  },
];

export const CLASS_DEFINITIONS: Record<ClassType, ClassDefinition> = {
  Paladin: {
    id: 'Paladin',
    name: 'Paladin',
    role: 'Tank & Pelindung',
    weaponLabel: 'Pedang & Perisai Berat',
    description: 'Penjaga garis depan dengan pertahanan baja, tameng tim, dan serangan cahaya suci.',
    baseHp: 1450,
    baseMp: 160,
    baseAtk: 105,
    baseDef: 58,
    moveSpeed: 7.4,
    attackRange: 3.1,
    primaryColor: '#d9a044',
    accentColor: '#38bdf8',
    defaultElement: 'Light',
    trailColor: '#fde047',
    skills: [
      { key: 'Q', name: 'Aegis Shield', mpCost: 28, cooldown: 10, element: 'Light', description: 'Memicu Taunt area & memberi tameng pelindung bagi seluruh tim selama 6 detik.' },
      { key: 'E', name: 'Holy Slash', mpCost: 22, cooldown: 6, element: 'Light', description: 'Tebasan cahaya suci jarak menengah yang memberi Stun 1.5 detik.' },
      { key: 'R', name: 'Judgment Bastion', mpCost: 45, cooldown: 14, element: 'Light', description: 'Hantaman perisai AoE besar yang memulihkan 15% HP diri sendiri.' },
    ],
  },
  Shadowblade: {
    id: 'Shadowblade',
    name: 'Shadowblade',
    role: 'Melee DPS Kritis',
    weaponLabel: 'Pedang Kembar Bayangan',
    description: 'Pembunuh bayangan super lincah dengan burst damage kritis dan mobilitas tinggi.',
    baseHp: 980,
    baseMp: 140,
    baseAtk: 148,
    baseDef: 32,
    moveSpeed: 8.8,
    attackRange: 2.9,
    primaryColor: '#a855f7',
    accentColor: '#e11d48',
    defaultElement: 'Lightning',
    trailColor: '#a855f7',
    skills: [
      { key: 'Q', name: 'Phantom Strike', mpCost: 20, cooldown: 5, element: 'Lightning', description: 'Menerjang ke depan menembus target dengan jaminan serangan Kritis.' },
      { key: 'E', name: 'Blade Whirlwind', mpCost: 28, cooldown: 7, element: 'Lightning', description: 'Berputar menebas 360° berkali-kali ke semua musuh di sekitar.' },
      { key: 'R', name: 'Eclipse Sever', mpCost: 48, cooldown: 13, element: 'Fire', description: 'Tebasan sabit bayangan membara dengan kerusakan burst mematikan.' },
    ],
  },
  Arcanist: {
    id: 'Arcanist',
    name: 'Arcanist',
    role: 'Burst Mage AoE',
    weaponLabel: 'Tongkat Kristal Sihir',
    description: 'Penyihir agung pengendali meteor dan sinar arcane yang menghancurkan gerombolan musuh.',
    baseHp: 860,
    baseMp: 240,
    baseAtk: 155,
    baseDef: 24,
    moveSpeed: 7.7,
    attackRange: 9.5,
    primaryColor: '#3b82f6',
    accentColor: '#22d3ee',
    defaultElement: 'Ice',
    trailColor: '#38bdf8',
    skills: [
      { key: 'Q', name: 'Meteor Shower', mpCost: 38, cooldown: 8, element: 'Fire', description: 'Memanggil hujan meteor api di area depan yang membakar musuh.' },
      { key: 'E', name: 'Arcane Beam', mpCost: 26, cooldown: 5.5, element: 'Lightning', description: 'Menembakkan sinar energi petir arcane lurus berdaya tembus tinggi.' },
      { key: 'R', name: 'Astral Nova', mpCost: 55, cooldown: 14, element: 'Ice', description: 'Ledakan es kosmik luas yang membekukan & melambatkan semua musuh selama 4 detik.' },
    ],
  },
  Cleric: {
    id: 'Cleric',
    name: 'Cleric',
    role: 'Support & Healer',
    weaponLabel: 'Staf Cahaya Suci',
    description: 'Penjaga nyawa squad dengan penyembuhan area, buff serangan, dan percepatan revive.',
    baseHp: 1120,
    baseMp: 230,
    baseAtk: 110,
    baseDef: 38,
    moveSpeed: 7.9,
    attackRange: 8.0,
    primaryColor: '#10b981',
    accentColor: '#fde047',
    defaultElement: 'Light',
    trailColor: '#f8fafc',
    skills: [
      { key: 'Q', name: 'Sanctuary Heal', mpCost: 34, cooldown: 7.5, element: 'Light', description: 'Memulihkan HP seluruh anggota tim di area suci secara instan.' },
      { key: 'E', name: 'Divine Blessing', mpCost: 30, cooldown: 11, element: 'Light', description: 'Buff serangan +35% bagi tim & percepat proses Revive 2x selama 8 detik.' },
      { key: 'R', name: 'Radiant Smite', mpCost: 42, cooldown: 12, element: 'Light', description: 'Pilar cahaya suci menghantam musuh sekaligus memulihkan Mana diri & tim.' },
    ],
  },
};

export interface GearTemplate {
  id: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  tier: number;
  priceGold?: number;
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  element?: ElementType;
  secondary?: SecondaryItemStats;
  passiveDesc?: string;
  classRestriction?: ClassType;
}

export const SHOP_GEAR_CATALOG: GearTemplate[] = [
  // Tier 1 - Starter / Recruit
  { id: 'w_t1_iron_blade', name: 'Iron Recruit Blade', slot: 'weapon', rarity: 'Common', tier: 1, priceGold: 250, baseAtk: 28, baseDef: 4, baseHp: 40, element: 'Fire', secondary: { critRate: 0.02 } },
  { id: 'a_t1_leather_mail', name: 'Squire Brigandine', slot: 'armor', rarity: 'Common', tier: 1, priceGold: 250, baseAtk: 0, baseDef: 18, baseHp: 140 },
  // Tier 2 - Vanguard
  { id: 'w_t2_steel_edge', name: 'Vanguard Steel Edge', slot: 'weapon', rarity: 'Rare', tier: 2, priceGold: 1200, baseAtk: 56, baseDef: 8, baseHp: 90, element: 'Lightning', secondary: { critRate: 0.05 } },
  { id: 'a_t2_knight_plate', name: 'Vanguard Half-Plate', slot: 'armor', rarity: 'Rare', tier: 2, priceGold: 1200, baseAtk: 5, baseDef: 36, baseHp: 280 },
  // Tier 3 - Runeforged
  { id: 'w_t3_runic_greatsword', name: 'Runeforged Broadsword', slot: 'weapon', rarity: 'Rare', tier: 3, priceGold: 3200, baseAtk: 92, baseDef: 12, baseHp: 150, element: 'Ice', secondary: { critDamage: 0.15 } },
  { id: 'a_t3_bastion_cuirass', name: 'Bastion Runic Cuirass', slot: 'armor', rarity: 'Rare', tier: 3, priceGold: 3200, baseAtk: 10, baseDef: 58, baseHp: 440 },
  // Tier 4 - Citadel
  { id: 'w_t4_aether_halberd', name: 'Aethersteel Battlearm', slot: 'weapon', rarity: 'Epic', tier: 4, priceGold: 7500, baseAtk: 142, baseDef: 18, baseHp: 240, element: 'Lightning', secondary: { critRate: 0.1, critDamage: 0.2 }, passiveDesc: '+10% Peluang Kritis & Petir' },
  { id: 'a_t4_citadel_aegis', name: 'Citadel Wardplate', slot: 'armor', rarity: 'Epic', tier: 4, priceGold: 7500, baseAtk: 16, baseDef: 88, baseHp: 680, passiveDesc: 'Mengurangi damage masuk 8%' },
  // Tier 5 - Royal Obsidian
  { id: 'w_t5_obsidian_reaver', name: 'Obsidian Royal Reaver', slot: 'weapon', rarity: 'Epic', tier: 5, priceGold: 15000, baseAtk: 205, baseDef: 24, baseHp: 350, element: 'Fire', secondary: { elementalBoost: 0.15, critDamage: 0.25 }, passiveDesc: '+15% Damage Elemental & Aura Api' },
  { id: 'a_t5_obsidian_bulwark', name: 'Obsidian Bulwark Mail', slot: 'armor', rarity: 'Epic', tier: 5, priceGold: 15000, baseAtk: 22, baseDef: 122, baseHp: 980, passiveDesc: 'Regenerasi 1.5% HP tiap 3 detik' },
];

export const GACHA_WEAPON_POOL: GearTemplate[] = [
  { id: 'gw_c1', name: 'Ashen Dirk', slot: 'weapon', rarity: 'Common', tier: 1, baseAtk: 30, baseDef: 3, baseHp: 35, element: 'Fire', classRestriction: 'Shadowblade', secondary: { critRate: 0.04 } },
  { id: 'gw_c2', name: 'Oakwood Wand', slot: 'weapon', rarity: 'Common', tier: 1, baseAtk: 32, baseDef: 2, baseHp: 45, element: 'Ice', classRestriction: 'Arcanist', secondary: { elementalBoost: 0.06 } },
  { id: 'gw_r1', name: 'Sapphire Runeblade', slot: 'weapon', rarity: 'Rare', tier: 2, baseAtk: 68, baseDef: 10, baseHp: 120, element: 'Ice', classRestriction: 'Paladin', secondary: { elementalBoost: 0.08 } },
  { id: 'gw_r2', name: 'Crimson Twinfang', slot: 'weapon', rarity: 'Rare', tier: 3, baseAtk: 88, baseDef: 8, baseHp: 110, element: 'Fire', classRestriction: 'Shadowblade', secondary: { critRate: 0.07, critDamage: 0.12 } },
  { id: 'gw_r3', name: 'Lumen Astral Rod', slot: 'weapon', rarity: 'Rare', tier: 3, baseAtk: 84, baseDef: 12, baseHp: 150, element: 'Light', classRestriction: 'Cleric', secondary: { elementalBoost: 0.1 } },
  { id: 'gw_e1', name: 'Voidreaver Twinblade', slot: 'weapon', rarity: 'Epic', tier: 4, baseAtk: 156, baseDef: 18, baseHp: 260, element: 'Lightning', classRestriction: 'Shadowblade', secondary: { critRate: 0.14, critDamage: 0.25 }, passiveDesc: '+14% Critical Rate & Aura Petir' },
  { id: 'gw_e2', name: 'Celestial Starcaller Staff', slot: 'weapon', rarity: 'Epic', tier: 4, baseAtk: 162, baseDef: 16, baseHp: 280, element: 'Ice', classRestriction: 'Arcanist', secondary: { elementalBoost: 0.18, critRate: 0.06 }, passiveDesc: '+18% Elemental Frost & Aura Astral' },
  { id: 'gw_e3', name: 'Dawnbreaker Paladin Claymore', slot: 'weapon', rarity: 'Epic', tier: 4, baseAtk: 148, baseDef: 32, baseHp: 340, element: 'Light', classRestriction: 'Paladin', secondary: { lifesteal: 0.03 }, passiveDesc: 'Lifesteal +3% & Cahaya Suci' },
  { id: 'gw_l1', name: 'Excalibur of the Fallen Crown', slot: 'weapon', rarity: 'Legendary', tier: 5, baseAtk: 265, baseDef: 40, baseHp: 520, element: 'Light', classRestriction: 'Paladin', secondary: { critRate: 0.12, elementalBoost: 0.25 }, passiveDesc: 'Aura Emas Suci: +25% Elemental Light & Gelombang Cahaya' },
  { id: 'gw_l2', name: 'Malakor’s Eclipse Soulblade', slot: 'weapon', rarity: 'Legendary', tier: 5, baseAtk: 285, baseDef: 28, baseHp: 460, element: 'Fire', classRestriction: 'Shadowblade', secondary: { critRate: 0.22, critDamage: 0.45, lifesteal: 0.03 }, passiveDesc: 'Aura Api Emas: +22% Crit & Ledakan Burn Mematikan' },
  { id: 'gw_l3', name: 'Scepter of Eternal Aether', slot: 'weapon', rarity: 'Legendary', tier: 5, baseAtk: 275, baseDef: 34, baseHp: 500, element: 'Lightning', classRestriction: 'Arcanist', secondary: { elementalBoost: 0.3, critDamage: 0.3 }, passiveDesc: 'Aura Petir Emas: +30% Elemental & Chain Spark Kuat' },
];

export const GACHA_ARMOR_RELIC_POOL: GearTemplate[] = [
  { id: 'ga_c1', name: 'Traveler Tunic', slot: 'armor', rarity: 'Common', tier: 1, baseAtk: 2, baseDef: 20, baseHp: 150 },
  { id: 'gr_c1', name: 'Copper Sigil Ring', slot: 'relic', rarity: 'Common', tier: 1, baseAtk: 10, baseDef: 8, baseHp: 80, secondary: { critRate: 0.04 }, passiveDesc: 'Crit Rate +4%' },
  { id: 'ga_r1', name: 'Silverwind Hauberk', slot: 'armor', rarity: 'Rare', tier: 2, baseAtk: 8, baseDef: 46, baseHp: 340 },
  { id: 'gr_r1', name: 'Aether Crystal Pendant', slot: 'relic', rarity: 'Rare', tier: 3, baseAtk: 26, baseDef: 22, baseHp: 210, secondary: { elementalBoost: 0.12 }, passiveDesc: 'Elemental Boost +12%' },
  { id: 'ga_r2', name: 'Knight-Captain Brigandine', slot: 'armor', rarity: 'Rare', tier: 3, baseAtk: 12, baseDef: 64, baseHp: 460 },
  { id: 'ga_e1', name: 'Shadowweave Phantom Cloak', slot: 'armor', rarity: 'Epic', tier: 4, baseAtk: 34, baseDef: 96, baseHp: 740, secondary: { critRate: 0.06 }, passiveDesc: '+6% Crit Rate & Kecepatan Gerak' },
  { id: 'gr_e1', name: 'Heart of Astral Sentinel', slot: 'relic', rarity: 'Epic', tier: 4, baseAtk: 48, baseDef: 36, baseHp: 420, secondary: { critDamage: 0.32, lifesteal: 0.03 }, passiveDesc: 'Crit DMG +32% · Lifesteal +3%' },
  { id: 'ga_e2', name: 'Seraphic Warden Plate', slot: 'armor', rarity: 'Epic', tier: 4, baseAtk: 22, baseDef: 118, baseHp: 880, passiveDesc: 'Mengurangi damage Boss 12%' },
  { id: 'ga_l1', name: 'Crownborn Imperial Aegis', slot: 'armor', rarity: 'Legendary', tier: 5, baseAtk: 45, baseDef: 168, baseHp: 1450, secondary: { critDamage: 0.2 }, passiveDesc: 'Aura Pelindung Emas: Crit DMG +20% & Regen 2% HP/dtk' },
  { id: 'gr_l1', name: 'Signet of the Sun King', slot: 'relic', rarity: 'Legendary', tier: 5, baseAtk: 95, baseDef: 65, baseHp: 720, secondary: { critRate: 0.14, critDamage: 0.45, lifesteal: 0.05, elementalBoost: 0.24 }, passiveDesc: 'Crit +14% · Crit DMG +45% · Lifesteal +5% · Elem +24%' },
];

export const RARITY_COLORS: Record<Rarity, { text: string; border: string; bg: string; hex: number; label: string }> = {
  Common: { text: 'text-stone-300', border: 'border-stone-500/50', bg: 'bg-stone-800/70', hex: 0x9ca3af, label: 'Common' },
  Rare: { text: 'text-sky-300', border: 'border-sky-400/60', bg: 'bg-sky-950/60', hex: 0x38bdf8, label: 'Rare' },
  Epic: { text: 'text-purple-300', border: 'border-purple-400/70', bg: 'bg-purple-950/60', hex: 0xa855f7, label: 'Epic' },
  Legendary: { text: 'text-amber-300', border: 'border-amber-400/80', bg: 'bg-amber-950/60', hex: 0xf59e0b, label: 'Legendary' },
};

export const DISMANTLE_CRYSTAL_YIELD: Record<Rarity, number> = {
  Common: 8,
  Rare: 22,
  Epic: 60,
  Legendary: 180,
};

export interface MapDefinition {
  id: number;
  name: string;
  subtitle: string;
  theme: 'High Fantasy' | 'Transisi Dark Fantasy' | 'Dark Fantasy & Gotik';
  description: string;
  recommendedLevel: number;
  weaknessElement: ElementType;
  monsters: {
    kind: string;
    name: string;
    hp: number;
    atk: number;
    speed: number;
    radius: number;
    isDark?: boolean;
    isRanged?: boolean;
  }[];
  miniBoss: {
    kind: string;
    name: string;
    title: string;
    hp: number;
    atk: number;
    speed: number;
    radius: number;
    isDark?: boolean;
  };
  boss: {
    kind: string;
    name: string;
    title: string;
    hp: number;
    atk: number;
    speed: number;
    radius: number;
    isDark?: boolean;
  };
  skyHex: number;
  fogHex: number;
  fogDensity: number;
  groundColor: string;
  groundAccent: string;
  ambientHex: number;
  sunHex: number;
  sunIntensity: number;
  hasPoisonHazards?: boolean;
  hasLightning?: boolean;
  hasIceFloor?: boolean;
  hasLavaHazards?: boolean;
  rewardGold: number;
  rewardExp: number;
}

export const MAP_DEFINITIONS: MapDefinition[] = [
  {
    id: 1,
    name: 'Sunlit Vale',
    subtitle: 'Lembah Matahari High Fantasy',
    theme: 'High Fantasy',
    description: 'Padang rumput cerah & hutan kuno yang dijaga kawanan Goblin agresif, Dire Wolf, dan Elder Treant.',
    recommendedLevel: 1,
    weaknessElement: 'Fire',
    monsters: [
      { kind: 'goblin', name: 'Goblin Raider', hp: 460, atk: 215, speed: 5.0, radius: 0.72 },
      { kind: 'wolf', name: 'Dire Wolf', hp: 560, atk: 245, speed: 6.2, radius: 0.82 },
    ],
    miniBoss: { kind: 'wolf', name: 'Alpha Dire Packleader', title: 'Mini-Boss Gelombang 3', hp: 1950, atk: 320, speed: 6.0, radius: 1.35 },
    boss: { kind: 'treant', name: 'Elder Treant', title: 'Guardian of the Ancient Grove', hp: 5200, atk: 410, speed: 3.9, radius: 2.0 },
    skyHex: 0x7cb9e8,
    fogHex: 0x8ec5ea,
    fogDensity: 0.009,
    groundColor: '#3a5f32',
    groundAccent: '#4f7a41',
    ambientHex: 0xdbeafe,
    sunHex: 0xfff3d1,
    sunIntensity: 1.9,
    rewardGold: 1550,
    rewardExp: 760,
  },
  {
    id: 2,
    name: 'Aetherium Citadel',
    subtitle: 'Benteng Kristal Melayang',
    theme: 'High Fantasy',
    description: 'Reruntuhan benteng angkasa penuh kristal sihir biru, golem batu & penyihir udara jarak jauh.',
    recommendedLevel: 3,
    weaknessElement: 'Lightning',
    monsters: [
      { kind: 'golem', name: 'Arcane Golem', hp: 960, atk: 310, speed: 4.1, radius: 1.05 },
      { kind: 'wyvern', name: 'Sky Wyvern', hp: 840, atk: 345, speed: 6.1, radius: 0.95, isRanged: true },
    ],
    miniBoss: { kind: 'golem', name: 'Aether Construct', title: 'Mini-Boss Gelombang 3', hp: 3900, atk: 470, speed: 4.3, radius: 1.55 },
    boss: { kind: 'sentinel', name: 'Astral Sentinel', title: 'Warden of the Floating Spire', hp: 9800, atk: 590, speed: 4.2, radius: 2.1 },
    skyHex: 0x1e2c54,
    fogHex: 0x26396b,
    fogDensity: 0.0095,
    groundColor: '#374151',
    groundAccent: '#38bdf8',
    ambientHex: 0x93c5fd,
    sunHex: 0xe0f2fe,
    sunIntensity: 1.7,
    rewardGold: 3000,
    rewardExp: 1550,
  },
  {
    id: 3,
    name: 'Frostpeak Sanctum',
    subtitle: 'Puncak Salju & Kuil Es Abadi',
    theme: 'High Fantasy',
    description: 'Puncak gunung es berbadai salju dengan lantai licin yang menuntut kelincahan menghadapi Glacial Valkyrie.',
    recommendedLevel: 6,
    weaknessElement: 'Fire',
    monsters: [
      { kind: 'wolf', name: 'Frostfang Wolf', hp: 1550, atk: 420, speed: 6.4, radius: 0.88 },
      { kind: 'wyvern', name: 'Glacial Harpy', hp: 1420, atk: 465, speed: 5.7, radius: 0.95, isRanged: true },
    ],
    miniBoss: { kind: 'golem', name: 'Permafrost Colossus', title: 'Mini-Boss Gelombang 3', hp: 6400, atk: 620, speed: 4.2, radius: 1.6 },
    boss: { kind: 'valkyrie', name: 'Glacial Valkyrie', title: 'Empress of the Frozen Spire', hp: 16500, atk: 780, speed: 4.8, radius: 2.05 },
    skyHex: 0x93c5fd,
    fogHex: 0xbfe3fb,
    fogDensity: 0.012,
    groundColor: '#47657d',
    groundAccent: '#bae6fd',
    ambientHex: 0xe0f2fe,
    sunHex: 0xf8fafc,
    sunIntensity: 1.85,
    hasIceFloor: true,
    rewardGold: 4400,
    rewardExp: 2300,
  },
  {
    id: 4,
    name: 'Whispering Catacombs',
    subtitle: 'Katakombe Bisikan Kegelapan',
    theme: 'Transisi Dark Fantasy',
    description: 'Lorong bawah tanah dingin diterangi obor dinding dengan pasukan tengkorak bangkit & Bone Sovereign.',
    recommendedLevel: 9,
    weaknessElement: 'Light',
    monsters: [
      { kind: 'skeleton', name: 'Skeleton Knight', hp: 2450, atk: 540, speed: 4.7, radius: 0.85, isDark: true },
      { kind: 'ghoul', name: 'Undead Ghoul', hp: 2200, atk: 590, speed: 6.0, radius: 0.82, isDark: true },
    ],
    miniBoss: { kind: 'skeleton', name: 'Crypt Executioner', title: 'Mini-Boss Gelombang 3', hp: 9800, atk: 790, speed: 4.8, radius: 1.45, isDark: true },
    boss: { kind: 'sovereign', name: 'Bone Sovereign', title: 'Monarch of the Crypt', hp: 26000, atk: 980, speed: 4.4, radius: 2.15, isDark: true },
    skyHex: 0x0f121a,
    fogHex: 0x151926,
    fogDensity: 0.016,
    groundColor: '#242731',
    groundAccent: '#4b5563',
    ambientHex: 0x64748b,
    sunHex: 0xfdba74,
    sunIntensity: 1.25,
    rewardGold: 6200,
    rewardExp: 3400,
  },
  {
    id: 5,
    name: 'Crimson Swamp',
    subtitle: 'Rawa Terkutuk Berkabut Darah',
    theme: 'Dark Fantasy & Gotik',
    description: 'Rawa beracun berkabut merah pekat dengan jebakan racun, penyihir darah jarak jauh & Blight Hydra.',
    recommendedLevel: 12,
    weaknessElement: 'Fire',
    monsters: [
      { kind: 'stalker', name: 'Swamp Stalker', hp: 3600, atk: 680, speed: 5.8, radius: 0.95 },
      { kind: 'witch', name: 'Blood Witch', hp: 3250, atk: 750, speed: 4.6, radius: 0.85, isDark: true, isRanged: true },
    ],
    miniBoss: { kind: 'stalker', name: 'Crimson Bloodfiend', title: 'Mini-Boss Gelombang 3', hp: 14500, atk: 980, speed: 5.4, radius: 1.55, isDark: true },
    boss: { kind: 'hydra', name: 'Blight Hydra', title: 'Venomous Scourge of Crimson Marsh', hp: 42000, atk: 1220, speed: 4.3, radius: 2.35 },
    skyHex: 0x220c12,
    fogHex: 0x38111a,
    fogDensity: 0.017,
    groundColor: '#241418',
    groundAccent: '#7f1d1d',
    ambientHex: 0x991b1b,
    sunHex: 0xfca5a5,
    sunIntensity: 1.15,
    hasPoisonHazards: true,
    rewardGold: 9200,
    rewardExp: 5100,
  },
  {
    id: 6,
    name: 'Sunken Abyssal Ruins',
    subtitle: 'Reruntuhan Kuil Dasar Laut',
    theme: 'Transisi Dark Fantasy',
    description: 'Reruntuhan kuil bawah laut purba bercahaya bioluminesensi yang dijaga Leviathan Warden.',
    recommendedLevel: 15,
    weaknessElement: 'Lightning',
    monsters: [
      { kind: 'stalker', name: 'Abyssal Stalker', hp: 5200, atk: 840, speed: 5.8, radius: 0.95, isDark: true },
      { kind: 'witch', name: 'Tide Siren', hp: 4700, atk: 930, speed: 4.8, radius: 0.88, isRanged: true },
    ],
    miniBoss: { kind: 'golem', name: 'Deepsea Guardian', title: 'Mini-Boss Gelombang 3', hp: 21000, atk: 1200, speed: 4.5, radius: 1.65 },
    boss: { kind: 'leviathan', name: 'Leviathan Warden', title: 'Terror of the Bioluminescent Trench', hp: 65000, atk: 1520, speed: 4.5, radius: 2.4, isDark: true },
    skyHex: 0x042433,
    fogHex: 0x063447,
    fogDensity: 0.014,
    groundColor: '#0e2936',
    groundAccent: '#14b8a6',
    ambientHex: 0x2dd4bf,
    sunHex: 0x99f6e4,
    sunIntensity: 1.35,
    rewardGold: 12800,
    rewardExp: 7400,
  },
  {
    id: 7,
    name: 'Ashen Forges of Volcanis',
    subtitle: 'Kawah Vulkanik & Tungku Iblis',
    theme: 'Dark Fantasy & Gotik',
    description: 'Kawah vulkanik berapi dan tungku besi iblis dengan aliran lahar panas yang dijaga Infernal Behemoth.',
    recommendedLevel: 18,
    weaknessElement: 'Ice',
    monsters: [
      { kind: 'demon', name: 'Ashen Marauder', hp: 7400, atk: 1050, speed: 5.5, radius: 1.05, isDark: true },
      { kind: 'witch', name: 'Pyre Warlock', hp: 6600, atk: 1160, speed: 4.7, radius: 0.9, isDark: true, isRanged: true },
    ],
    miniBoss: { kind: 'demon', name: 'Molten Forgemaster', title: 'Mini-Boss Gelombang 3', hp: 31000, atk: 1500, speed: 4.7, radius: 1.72, isDark: true },
    boss: { kind: 'behemoth', name: 'Infernal Behemoth', title: 'Colossus of the Burning Caldera', hp: 96000, atk: 1880, speed: 4.4, radius: 2.5, isDark: true },
    skyHex: 0x1a0806,
    fogHex: 0x2c0d07,
    fogDensity: 0.014,
    groundColor: '#1f1210',
    groundAccent: '#f97316',
    ambientHex: 0xfb923c,
    sunHex: 0xfdba74,
    sunIntensity: 1.4,
    hasLavaHazards: true,
    rewardGold: 16500,
    rewardExp: 9800,
  },
  {
    id: 8,
    name: 'Obsidian Cathedral',
    subtitle: 'Katedral Runtuh Sang Raja Jatuh',
    theme: 'Dark Fantasy & Gotik',
    description: 'Katedral gotik raksasa disambar petir abadi, tempat bersemayamnya Malakor, The Fallen King.',
    recommendedLevel: 21,
    weaknessElement: 'Light',
    monsters: [
      { kind: 'demon', name: 'Abyssal Demon', hp: 10500, atk: 1320, speed: 5.5, radius: 1.1, isDark: true },
      { kind: 'seraph', name: 'Fallen Seraph', hp: 9400, atk: 1450, speed: 6.0, radius: 1.0, isDark: true, isRanged: true },
    ],
    miniBoss: { kind: 'demon', name: 'Dread Archfiend', title: 'Mini-Boss Gelombang 3', hp: 46000, atk: 1950, speed: 5.1, radius: 1.75, isDark: true },
    boss: { kind: 'malakor', name: 'Malakor, The Fallen King', title: 'Shadow of the Crown', hp: 165000, atk: 2450, speed: 4.9, radius: 2.55, isDark: true },
    skyHex: 0x07070c,
    fogHex: 0x100c19,
    fogDensity: 0.015,
    groundColor: '#12121a',
    groundAccent: '#991b1b',
    ambientHex: 0x7c3aed,
    sunHex: 0xe2e8f0,
    sunIntensity: 1.35,
    hasLightning: true,
    rewardGold: 24000,
    rewardExp: 14500,
  },
];

export const DIFFICULTY_MULTIPLIERS: Record<Difficulty, { hp: number; atk: number; reward: number; label: string }> = {
  Normal: { hp: 1.0, atk: 1.0, reward: 1.0, label: 'Normal' },
  Hard: { hp: 1.65, atk: 1.4, reward: 1.55, label: 'Hard' },
  Nightmare: { hp: 2.6, atk: 2.0, reward: 2.35, label: 'Nightmare' },
};

export const SECURITY_QUESTIONS = [
  'Nama hewan peliharaan pertama?',
  'Makanan favorit sepanjang masa?',
  'Nama kota tempat lahir?',
  'Nama sahabat masa kecil?',
  'Judul game favorit pertama?',
];

export const AVAILABLE_TITLES = [
  'Adventurer of Aetherfall',
  'First Pioneer',
  'Squad Comrades',
  'Crown Seeker',
  'Vale Liberator',
  'Citadel Ascendant',
  'Frostpeak Conqueror',
  'Crypt Vanquisher',
  'Swamp Bane',
  'Abyssal Diver',
  'Volcanis Forgemaster',
  'Shadow of the Crown',
  'Legendary Collector',
];

export function createAvatarSvgDataUri(bg1: string, bg2: string, symbol: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bg1}"/>
        <stop offset="100%" stop-color="${bg2}"/>
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="24" fill="url(#g)"/>
    <circle cx="64" cy="64" r="46" fill="none" stroke="${accent}" stroke-width="3" opacity="0.6"/>
    <text x="64" y="76" font-family="Georgia, serif" font-size="44" font-weight="bold" fill="${accent}" text-anchor="middle">${symbol}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const AVATAR_PRESETS = [
  { id: 'paladin', label: 'Aegis Crest', url: createAvatarSvgDataUri('#1e293b', '#422006', '⚔', '#f59e0b') },
  { id: 'shadow', label: 'Eclipse Blade', url: createAvatarSvgDataUri('#18181b', '#3b0764', '🗡', '#c084fc') },
  { id: 'arcanist', label: 'Astral Sigil', url: createAvatarSvgDataUri('#0f172a', '#172554', '✦', '#38bdf8') },
  { id: 'cleric', label: 'Lumen Halo', url: createAvatarSvgDataUri('#064e3b', '#0f172a', '✚', '#34d399') },
  { id: 'crown', label: 'Fallen Crown', url: createAvatarSvgDataUri('#2e1065', '#450a0a', '♛', '#fbbf24') },
  { id: 'dragon', label: 'Wyvern Fang', url: createAvatarSvgDataUri('#450a0a', '#09090b', '❖', '#f87171') },
];

export function expForNextLevel(level: number): number {
  return Math.floor(120 * Math.pow(level, 1.45));
}

const ALL_GEAR_TEMPLATES: GearTemplate[] = [
  ...SHOP_GEAR_CATALOG,
  ...GACHA_WEAPON_POOL,
  ...GACHA_ARMOR_RELIC_POOL,
];

export function resolveItemDetails(item: InventoryGearItem): {
  element: ElementType | undefined;
  secondary: SecondaryItemStats;
  classRestriction?: ClassType;
} {
  const tmpl = ALL_GEAR_TEMPLATES.find((t) => t.id === item.templateId);
  const element = item.element || tmpl?.element;
  const secondary: SecondaryItemStats = {
    ...(tmpl?.secondary || {}),
    ...(item.secondary || {}),
  };
  const classRestriction = item.classRestriction || tmpl?.classRestriction;
  return { element, secondary, classRestriction };
}

export function getEnhancedStats(item: InventoryGearItem): { atk: number; def: number; hp: number } {
  const mult = 1 + item.enhanceLevel * 0.12;
  return {
    atk: Math.round(item.baseAtk * mult),
    def: Math.round(item.baseDef * mult),
    hp: Math.round(item.baseHp * mult),
  };
}

export function computePlayerCombatStats(player: PlayerProfile) {
  const cls = CLASS_DEFINITIONS[player.active_class];
  const levelBonus = 1 + (player.level - 1) * 0.11;

  const weapon = player.gearItems.find((i) => i.uid === player.equipped_weapon);
  const armor = player.gearItems.find((i) => i.uid === player.equipped_armor);
  const relic = player.gearItems.find((i) => i.uid === player.meta.equippedRelicUid);

  const wStats = weapon ? getEnhancedStats(weapon) : { atk: 0, def: 0, hp: 0 };
  const aStats = armor ? getEnhancedStats(armor) : { atk: 0, def: 0, hp: 0 };
  const rStats = relic ? getEnhancedStats(relic) : { atk: 0, def: 0, hp: 0 };

  const wMeta = weapon ? resolveItemDetails(weapon) : null;
  const aMeta = armor ? resolveItemDetails(armor) : null;
  const rMeta = relic ? resolveItemDetails(relic) : null;

  const critRate = Math.min(
    0.75,
    0.16 + (wMeta?.secondary.critRate || 0) + (aMeta?.secondary.critRate || 0) + (rMeta?.secondary.critRate || 0)
  );
  const critDamage =
    1.65 + (wMeta?.secondary.critDamage || 0) + (aMeta?.secondary.critDamage || 0) + (rMeta?.secondary.critDamage || 0);
  const lifesteal =
    (wMeta?.secondary.lifesteal || 0) + (aMeta?.secondary.lifesteal || 0) + (rMeta?.secondary.lifesteal || 0);
  const elementalBoost =
    (wMeta?.secondary.elementalBoost || 0) +
    (aMeta?.secondary.elementalBoost || 0) +
    (rMeta?.secondary.elementalBoost || 0);
  const weaponElement: ElementType = wMeta?.element || cls.defaultElement;

  const maxHp = Math.round(cls.baseHp * levelBonus + wStats.hp + aStats.hp + rStats.hp);
  const maxMp = Math.round(cls.baseMp + (player.level - 1) * 6 + (relic?.rarity === 'Epic' || relic?.rarity === 'Legendary' ? 30 : 0));
  const atk = Math.round(cls.baseAtk * levelBonus + wStats.atk + aStats.atk + rStats.atk);
  const def = Math.round(cls.baseDef * levelBonus + wStats.def + aStats.def + rStats.def);
  const gearScore = Math.round(
    atk * 2.4 + def * 3.1 + maxHp * 0.35 + player.level * 45 + critRate * 400 + elementalBoost * 350
  );

  return {
    maxHp,
    maxMp,
    atk,
    def,
    gearScore,
    critRate,
    critDamage,
    lifesteal,
    elementalBoost,
    weaponElement,
    weapon,
    armor,
    relic,
  };
}

export function makeGearItemFromTemplate(t: GearTemplate, enhanceLevel = 0): InventoryGearItem {
  return {
    uid: `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    templateId: t.id,
    name: t.name,
    slot: t.slot,
    rarity: t.rarity,
    tier: t.tier,
    enhanceLevel,
    baseAtk: t.baseAtk,
    baseDef: t.baseDef,
    baseHp: t.baseHp,
    element: t.element,
    secondary: t.secondary,
    passiveDesc: t.passiveDesc,
    classRestriction: t.classRestriction,
    obtainedAt: Date.now(),
  };
}

export interface UltimateSkillDefinition {
  name: string;
  shortLabel: string;
  element: ElementType;
  description: string;
  primaryColor: string;
}

export const ULTIMATE_SKILLS: Record<ClassType, UltimateSkillDefinition> = {
  Paladin: {
    name: "Heaven's Judgment",
    shortLabel: 'ULTIMATE',
    element: 'Light',
    description: 'Menurunkan hujan pedang cahaya emas raksasa di area luas, memberi perisai & memulihkan HP tim.',
    primaryColor: '#fde047',
  },
  Shadowblade: {
    name: 'Phantom Execution',
    shortLabel: 'ULTIMATE',
    element: 'Lightning',
    description: 'Rentetan tebasan bayangan kilat ungu-merah kritis beruntun dengan ledakan eksekusi.',
    primaryColor: '#c084fc',
  },
  Arcanist: {
    name: 'Astral Cataclysm',
    shortLabel: 'ULTIMATE',
    element: 'Fire',
    description: 'Menjatuhkan meteor kosmik raksasa yang memicu gelombang kejut api dan energi astral.',
    primaryColor: '#f97316',
  },
  Cleric: {
    name: 'Divine Sanctuary',
    shortLabel: 'ULTIMATE',
    element: 'Light',
    description: 'Menciptakan kubah suci bercahaya yang membakar musuh sekaligus memulihkan besar HP & MP tim.',
    primaryColor: '#34d399',
  },
};

export const RANK_TIERS: {
  tier: RankTier;
  minRp: number;
  text: string;
  border: string;
  bg: string;
  accentHex: string;
}[] = [
  { tier: 'Bronze', minRp: 0, text: 'text-amber-500', border: 'border-amber-700/60', bg: 'bg-amber-950/40', accentHex: '#b45309' },
  { tier: 'Silver', minRp: 300, text: 'text-slate-200', border: 'border-slate-400/60', bg: 'bg-slate-800/60', accentHex: '#cbd5e1' },
  { tier: 'Gold', minRp: 750, text: 'text-amber-300', border: 'border-amber-400/70', bg: 'bg-amber-950/60', accentHex: '#fbbf24' },
  { tier: 'Platinum', minRp: 1350, text: 'text-cyan-300', border: 'border-cyan-400/70', bg: 'bg-cyan-950/55', accentHex: '#22d3ee' },
  { tier: 'Diamond', minRp: 2200, text: 'text-sky-300', border: 'border-sky-400/75', bg: 'bg-sky-950/60', accentHex: '#60a5fa' },
  { tier: 'Sovereign', minRp: 3400, text: 'text-rose-300', border: 'border-rose-400/80', bg: 'bg-rose-950/60', accentHex: '#fb7185' },
];

export function getRankTierMeta(tier: RankTier) {
  return RANK_TIERS.find((t) => t.tier === tier) || RANK_TIERS[0];
}

export function getRecommendedGearScore(
  mapId: number,
  difficulty: Difficulty,
  mode: GameModeType = 'normal',
  rankedStage = 1
): number {
  const map = MAP_DEFINITIONS.find((m) => m.id === mapId) || MAP_DEFINITIONS[0];
  const diffScale = difficulty === 'Nightmare' ? 1.55 : difficulty === 'Hard' ? 1.25 : 1.0;
  if (mode === 'ranked') {
    const stageBase = 480 + (Math.max(1, rankedStage) - 1) * 290;
    return Math.round(stageBase * diffScale);
  }
  const baseGs = 380 + (map.recommendedLevel - 1) * 145;
  return Math.round(baseGs * diffScale);
}
