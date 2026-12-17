export type ClassType = 'Paladin' | 'Shadowblade' | 'Arcanist' | 'Cleric';

export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export type GearSlot = 'weapon' | 'armor' | 'relic';

export type ElementType = 'Fire' | 'Ice' | 'Lightning' | 'Light';

export type Difficulty = 'Normal' | 'Hard' | 'Nightmare';

export type GameModeType = 'normal' | 'ranked';

export type RankTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Diamond' | 'Sovereign';

export interface RankedLeaderboardEntry {
  username: string;
  display_name: string;
  avatar_url: string;
  active_title: string;
  active_class: ClassType;
  level: number;
  gear_score: number;
  ranked_rp: number;
  ranked_tier: RankTier;
  highest_stage: number;
}

export interface SecondaryItemStats {
  critRate?: number;      // e.g. 0.08 = +8%
  critDamage?: number;    // e.g. 0.25 = +25%
  lifesteal?: number;     // e.g. 0.04 = 4% HP steal on hit
  elementalBoost?: number;// e.g. 0.15 = +15% elemental damage
}

export interface InventoryGearItem {
  uid: string;
  templateId: string;
  name: string;
  slot: GearSlot;
  rarity: Rarity;
  tier: number;
  enhanceLevel: number; // 0 to 10
  baseAtk: number;
  baseDef: number;
  baseHp: number;
  element?: ElementType;
  secondary?: SecondaryItemStats;
  passiveDesc?: string;
  classRestriction?: ClassType;
  obtainedAt: number;
}

export type DailyQuestKey = 'kills' | 'bossKills' | 'gachaPulls' | 'expeditions';

export interface DailyQuestState {
  dateKey: string;
  kills: number;
  bossKills: number;
  gachaPulls: number;
  expeditions: number;
  claimed: Record<DailyQuestKey, boolean>;
}

export interface PlayerMetaState {
  crystals: number;
  healthPotions: number;
  manaElixirs: number;
  equippedRelicUid: string | null;
  weaponPityEpic: number;
  weaponPityLegendary: number;
  armorPityEpic: number;
  armorPityLegendary: number;
  kills: number;
  bossKills: number;
  questsCleared: number;
  rankedRp?: number;
  rankedTier?: RankTier;
  rankedHighestStage?: number;
  dailyQuests?: DailyQuestState;
}

export interface PlayerProfile {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  active_title: string;
  unlocked_titles: string[];
  active_class: ClassType;
  level: number;
  exp: number;
  gold: number;
  summon_tickets: number;
  equipped_weapon: string | null; // item uid
  equipped_armor: string | null; // item uid
  unlocked_maps: number[];
  claimed_codes: string[];
  gearItems: InventoryGearItem[];
  meta: PlayerMetaState;
  updated_at?: string;
}

export interface RoomData {
  room_code: string;
  host_username: string;
  map_id: number;
  difficulty: Difficulty;
  status: 'lobby' | 'playing' | 'completed';
  max_players: number;
  created_at?: string;
}

export interface RoomPlayerState {
  id?: string;
  room_code: string;
  username: string;
  display_name: string;
  active_class: ClassType;
  pos_x: number;
  pos_z: number;
  rot_y: number;
  current_hp: number;
  max_hp: number;
  is_downed: boolean;
  gear_score: number;
  is_ready: boolean;
  avatar_url: string;
  active_title: string;
  last_ping?: string;
  // Runtime only (via broadcast)
  anim_state?: 'idle' | 'run' | 'attack' | 'skill1' | 'skill2' | 'skill3' | 'dash' | 'downed';
  shield_active?: boolean;
  buff_active?: boolean;
}

export type InventorySortMode = 'rarity' | 'power' | 'newest';

export interface GameSettings {
  graphicsQuality: 'low' | 'medium' | 'high';
  shadowsAndFog: boolean;
  fpsLimit: 30 | 60 | 0; // 0 = Unlimited
  masterVolume: number;
  bgmVolume: number;
  sfxVolume: number;
  muted: boolean;
  cameraSensitivity: number;
  autoLockTarget: boolean;
  showFloatingDamage: boolean;
  buttonScale?: number; // 0.8 to 1.5, default 1.2
  buttonOpacity?: number; // 0.4 to 1.0, default 0.95
  edgePadding?: number; // 8 to 40 px, default 16
}

export interface MonsterRuntime {
  id: string;
  name: string;
  kind: string;
  isBoss: boolean;
  isMiniBoss?: boolean;
  isTrainingDummy?: boolean;
  isDark?: boolean;
  isRanged?: boolean;
  flankSlot?: number;
  weaknessElement?: ElementType;
  x: number;
  z: number;
  rotY: number;
  hp: number;
  maxHp: number;
  atk: number;
  speed: number;
  radius: number;
  attackRange: number;
  attackCooldown: number;
  attackAnimTimer?: number;
  attackPattern?: 'slam' | 'combo3' | 'charge' | 'nova';
  chargeTargetX?: number;
  chargeTargetZ?: number;
  comboHitsLeft?: number;
  telegraphTimer: number;
  telegraphX: number;
  telegraphZ: number;
  telegraphRadius: number;
  enrageChainCount?: number;
  enraged?: boolean;
  hitFlash: number;
  stunTimer: number;
  stunGauge?: number;
  maxStunGauge?: number;
  slowTimer: number;
  chillTimer?: number;
  burnTimer?: number;
  burnTickTimer?: number;
  burnDps?: number;
  dead: boolean;
}

export interface DropItemRuntime {
  id: string;
  type: 'gold' | 'ticket';
  amount: number;
  x: number;
  z: number;
  createdAt: number;
}

export interface FloatingDamageText {
  id: string;
  text: string;
  screenX: number;
  screenY: number;
  kind: 'damage' | 'crit' | 'heal' | 'playerHit' | 'gold' | 'burn' | 'spark';
  isWeakness?: boolean;
  element?: ElementType;
}

export interface QuickChatMessage {
  id: string;
  sender: string;
  classType: ClassType;
  text: string;
  timestamp: number;
}

export interface RedeemCodeRecord {
  code: string;
  reward_gold: number;
  reward_crystals?: number;
  reward_tickets: number;
  reward_title: string | null;
  description: string;
}

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';
