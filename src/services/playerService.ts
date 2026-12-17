import { supabase } from '../lib/supabase';
import {
  AVATAR_PRESETS,
  AVAILABLE_TITLES,
  computePlayerCombatStats,
  makeGearItemFromTemplate,
  SHOP_GEAR_CATALOG,
} from '../data/gameData';
import { getRankTierFromRp } from '../game/combatMath';
import type {
  ClassType,
  DailyQuestState,
  InventoryGearItem,
  PlayerMetaState,
  PlayerProfile,
  RankTier,
  RankedLeaderboardEntry,
  RedeemCodeRecord,
} from '../types/game';

export const SESSION_STORAGE_KEY = 'aetherfall_session';

export interface StoredPlayerSession {
  username: string;
  pin: string;
  savedAt: number;
}

export function saveLocalSession(username: string, pin: string): void {
  try {
    const payload: StoredPlayerSession = {
      username: username.trim().toLowerCase(),
      pin: pin.trim(),
      savedAt: Date.now(),
    };
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadLocalSession(): StoredPlayerSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPlayerSession>;
    if (
      typeof parsed.username === 'string' &&
      parsed.username.length >= 3 &&
      typeof parsed.pin === 'string' &&
      /^\d{6}$/.test(parsed.pin)
    ) {
      return {
        username: parsed.username.trim().toLowerCase(),
        pin: parsed.pin.trim(),
        savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearLocalSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createFreshDailyQuests(dateKey = getTodayDateKey()): DailyQuestState {
  return {
    dateKey,
    kills: 0,
    bossKills: 0,
    gachaPulls: 0,
    expeditions: 0,
    claimed: {
      kills: false,
      bossKills: false,
      gachaPulls: false,
      expeditions: false,
    },
  };
}

export function normalizeDailyQuests(raw?: Partial<DailyQuestState> | null): DailyQuestState {
  const today = getTodayDateKey();
  if (!raw || raw.dateKey !== today) {
    return createFreshDailyQuests(today);
  }
  return {
    dateKey: today,
    kills: typeof raw.kills === 'number' ? Math.max(0, raw.kills) : 0,
    bossKills: typeof raw.bossKills === 'number' ? Math.max(0, raw.bossKills) : 0,
    gachaPulls: typeof raw.gachaPulls === 'number' ? Math.max(0, raw.gachaPulls) : 0,
    expeditions: typeof raw.expeditions === 'number' ? Math.max(0, raw.expeditions) : 0,
    claimed: {
      kills: Boolean(raw.claimed?.kills),
      bossKills: Boolean(raw.claimed?.bossKills),
      gachaPulls: Boolean(raw.claimed?.gachaPulls),
      expeditions: Boolean(raw.claimed?.expeditions),
    },
  };
}

const DEFAULT_META: PlayerMetaState = {
  crystals: 30,
  healthPotions: 3,
  manaElixirs: 2,
  equippedRelicUid: null,
  weaponPityEpic: 0,
  weaponPityLegendary: 0,
  armorPityEpic: 0,
  armorPityLegendary: 0,
  kills: 0,
  bossKills: 0,
  questsCleared: 0,
  rankedRp: 0,
  rankedTier: 'Bronze',
  rankedHighestStage: 0,
  dailyQuests: createFreshDailyQuests(),
};

async function sha256Hex(input: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`aetherfall_salt_v1:${input}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashSecret(secret: string): Promise<string> {
  const hex = await sha256Hex(secret.trim().toLowerCase());
  return `sha256:${hex}`;
}

export async function verifySecret(input: string, stored: string): Promise<boolean> {
  if (!stored) return false;
  if (stored.startsWith('sha256:')) {
    const hashed = await hashSecret(input);
    return hashed === stored;
  }
  return input.trim().toLowerCase() === stored.trim().toLowerCase();
}

function serializeInventory(gearItems: InventoryGearItem[], meta: PlayerMetaState): unknown[] {
  return [{ __meta__: true, ...meta }, ...gearItems];
}

function parseInventory(raw: unknown): { gearItems: InventoryGearItem[]; meta: PlayerMetaState } {
  if (!Array.isArray(raw)) {
    return { gearItems: [], meta: { ...DEFAULT_META, dailyQuests: createFreshDailyQuests() } };
  }
  let meta: PlayerMetaState = { ...DEFAULT_META, dailyQuests: createFreshDailyQuests() };
  const gearItems: InventoryGearItem[] = [];

  for (const entry of raw) {
    if (entry && typeof entry === 'object' && '__meta__' in entry) {
      const m = entry as Partial<PlayerMetaState>;
      const rankedRp = typeof m.rankedRp === 'number' ? Math.max(0, m.rankedRp) : 0;
      meta = {
        crystals: typeof m.crystals === 'number' ? m.crystals : DEFAULT_META.crystals,
        healthPotions: typeof m.healthPotions === 'number' ? m.healthPotions : DEFAULT_META.healthPotions,
        manaElixirs: typeof m.manaElixirs === 'number' ? m.manaElixirs : DEFAULT_META.manaElixirs,
        equippedRelicUid: m.equippedRelicUid ?? null,
        weaponPityEpic: typeof m.weaponPityEpic === 'number' ? m.weaponPityEpic : 0,
        weaponPityLegendary: typeof m.weaponPityLegendary === 'number' ? m.weaponPityLegendary : 0,
        armorPityEpic: typeof m.armorPityEpic === 'number' ? m.armorPityEpic : 0,
        armorPityLegendary: typeof m.armorPityLegendary === 'number' ? m.armorPityLegendary : 0,
        kills: typeof m.kills === 'number' ? m.kills : 0,
        bossKills: typeof m.bossKills === 'number' ? m.bossKills : 0,
        questsCleared: typeof m.questsCleared === 'number' ? m.questsCleared : 0,
        rankedRp,
        rankedTier: (m.rankedTier || getRankTierFromRp(rankedRp)) as RankTier,
        rankedHighestStage: typeof m.rankedHighestStage === 'number' ? Math.max(0, m.rankedHighestStage) : 0,
        dailyQuests: normalizeDailyQuests(m.dailyQuests),
      };
    } else if (entry && typeof entry === 'object' && 'uid' in entry && 'name' in entry) {
      gearItems.push(entry as InventoryGearItem);
    }
  }

  return { gearItems, meta };
}

function mapRowToProfile(row: Record<string, unknown>): PlayerProfile {
  const { gearItems, meta } = parseInventory(row.inventory);
  const unlockedMaps = Array.isArray(row.unlocked_maps)
    ? (row.unlocked_maps as number[])
    : [1];
  const unlockedTitles = Array.isArray(row.unlocked_titles)
    ? (row.unlocked_titles as string[])
    : [AVAILABLE_TITLES[0]];

  return {
    id: String(row.id || ''),
    username: String(row.username || ''),
    display_name: String(row.display_name || row.username || 'Adventurer'),
    bio: String(row.bio || ''),
    avatar_url: String(row.avatar_url || AVATAR_PRESETS[0].url),
    active_title: String(row.active_title || unlockedTitles[0] || AVAILABLE_TITLES[0]),
    unlocked_titles: unlockedTitles.length > 0 ? unlockedTitles : [AVAILABLE_TITLES[0]],
    active_class: (['Paladin', 'Shadowblade', 'Arcanist', 'Cleric'].includes(String(row.active_class))
      ? String(row.active_class)
      : 'Paladin') as ClassType,
    level: Number(row.level || 1),
    exp: Number(row.exp || 0),
    gold: Number(row.gold ?? 500),
    summon_tickets: Number(row.summon_tickets ?? 2),
    equipped_weapon: row.equipped_weapon ? String(row.equipped_weapon) : null,
    equipped_armor: row.equipped_armor ? String(row.equipped_armor) : null,
    unlocked_maps: unlockedMaps.length > 0 ? unlockedMaps : [1],
    claimed_codes: Array.isArray(row.claimed_codes) ? (row.claimed_codes as string[]) : [],
    gearItems,
    meta,
    updated_at: row.updated_at ? String(row.updated_at) : undefined,
  };
}

export function validateUsername(raw: string): string | null {
  const clean = raw.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(clean)) {
    return 'Username harus 3–20 karakter huruf kecil, angka, atau underscore tanpa spasi.';
  }
  return null;
}

export function validatePin(pin: string): string | null {
  if (!/^\d{6}$/.test(pin.trim())) {
    return 'PIN harus berupa tepat 6 digit angka.';
  }
  return null;
}

export async function registerPlayerAccount(params: {
  username: string;
  pin: string;
  securityQuestion: string;
  securityAnswer: string;
}): Promise<{ profile?: PlayerProfile; error?: string }> {
  const cleanUsername = params.username.trim().toLowerCase();
  const userErr = validateUsername(cleanUsername);
  if (userErr) return { error: userErr };

  const pinErr = validatePin(params.pin);
  if (pinErr) return { error: pinErr };

  if (params.securityAnswer.trim().length < 2) {
    return { error: 'Jawaban keamanan minimal 2 karakter.' };
  }

  const { data: existing, error: checkErr } = await supabase
    .from('aetherfall_players')
    .select('id')
    .eq('username', cleanUsername)
    .maybeSingle();

  if (checkErr) {
    return { error: `Gagal memeriksa akun: ${checkErr.message}` };
  }
  if (existing) {
    return { error: 'Username sudah terdaftar. Silakan gunakan tab Login.' };
  }

  const starterWeapon = makeGearItemFromTemplate(SHOP_GEAR_CATALOG[0], 0);
  const starterArmor = makeGearItemFromTemplate(SHOP_GEAR_CATALOG[1], 0);
  const starterMeta: PlayerMetaState = { ...DEFAULT_META };
  const pinHash = await hashSecret(params.pin);
  const answerHash = await hashSecret(params.securityAnswer);

  const newRow = {
    username: cleanUsername,
    pin: pinHash,
    security_question: params.securityQuestion,
    security_answer: answerHash,
    display_name: cleanUsername.charAt(0).toUpperCase() + cleanUsername.slice(1),
    bio: 'Ksatria baru di dunia Aetherfall.',
    avatar_url: AVATAR_PRESETS[0].url,
    active_title: 'Adventurer of Aetherfall',
    unlocked_titles: ['Adventurer of Aetherfall'],
    active_class: 'Paladin',
    level: 1,
    exp: 0,
    gold: 1200,
    summon_tickets: 3,
    inventory: serializeInventory([starterWeapon, starterArmor], starterMeta),
    equipped_weapon: starterWeapon.uid,
    equipped_armor: starterArmor.uid,
    unlocked_maps: [1],
    claimed_codes: [],
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from('aetherfall_players')
    .insert(newRow)
    .select('*')
    .single();

  if (error || !data) {
    return { error: error?.message || 'Gagal membuat akun baru.' };
  }

  return { profile: mapRowToProfile(data as Record<string, unknown>) };
}

export async function loginPlayerAccount(
  username: string,
  pin: string
): Promise<{ profile?: PlayerProfile; error?: string }> {
  const cleanUsername = username.trim().toLowerCase();
  const userErr = validateUsername(cleanUsername);
  if (userErr) return { error: userErr };

  const pinErr = validatePin(pin);
  if (pinErr) return { error: pinErr };

  const { data, error } = await supabase
    .from('aetherfall_players')
    .select('*')
    .eq('username', cleanUsername)
    .maybeSingle();

  if (error) return { error: `Gagal terhubung ke cloud: ${error.message}` };
  if (!data) return { error: 'Akun tidak ditemukan. Periksa username Anda.' };

  const valid = await verifySecret(pin, String(data.pin || ''));
  if (!valid) {
    return { error: 'PIN salah. Gunakan fitur Lupa PIN jika perlu mengatur ulang.' };
  }

  return { profile: mapRowToProfile(data as Record<string, unknown>) };
}

export async function fetchSecurityQuestion(
  username: string
): Promise<{ question?: string; error?: string }> {
  const cleanUsername = username.trim().toLowerCase();
  const { data, error } = await supabase
    .from('aetherfall_players')
    .select('security_question')
    .eq('username', cleanUsername)
    .maybeSingle();

  if (error) return { error: error.message };
  if (!data) return { error: 'Username tidak ditemukan.' };
  return { question: String(data.security_question || '') };
}

export async function resetPlayerPin(params: {
  username: string;
  securityAnswer: string;
  newPin: string;
}): Promise<{ ok?: boolean; error?: string }> {
  const cleanUsername = params.username.trim().toLowerCase();
  const pinErr = validatePin(params.newPin);
  if (pinErr) return { error: pinErr };

  const { data, error } = await supabase
    .from('aetherfall_players')
    .select('id, security_answer')
    .eq('username', cleanUsername)
    .maybeSingle();

  if (error || !data) return { error: 'Username tidak ditemukan.' };

  const valid = await verifySecret(params.securityAnswer, String(data.security_answer || ''));
  if (!valid) return { error: 'Jawaban keamanan tidak cocok.' };

  const newPinHash = await hashSecret(params.newPin);
  const { error: updErr } = await supabase
    .from('aetherfall_players')
    .update({ pin: newPinHash, updated_at: new Date().toISOString() })
    .eq('id', data.id);

  if (updErr) return { error: updErr.message };
  return { ok: true };
}

export async function updatePlayerPinAuthenticated(params: {
  playerId: string;
  currentPin: string;
  newPin: string;
}): Promise<{ ok?: boolean; error?: string }> {
  const pinErr = validatePin(params.newPin);
  if (pinErr) return { error: pinErr };

  const { data, error } = await supabase
    .from('aetherfall_players')
    .select('pin')
    .eq('id', params.playerId)
    .single();

  if (error || !data) return { error: 'Akun tidak ditemukan.' };
  const valid = await verifySecret(params.currentPin, String(data.pin || ''));
  if (!valid) return { error: 'PIN lama tidak sesuai.' };

  const newPinHash = await hashSecret(params.newPin);
  const { error: updErr } = await supabase
    .from('aetherfall_players')
    .update({ pin: newPinHash, updated_at: new Date().toISOString() })
    .eq('id', params.playerId);

  if (updErr) return { error: updErr.message };
  return { ok: true };
}

export async function savePlayerToCloud(profile: PlayerProfile): Promise<boolean> {
  const payload = {
    display_name: profile.display_name,
    bio: profile.bio,
    avatar_url: profile.avatar_url,
    active_title: profile.active_title,
    unlocked_titles: profile.unlocked_titles,
    active_class: profile.active_class,
    level: profile.level,
    exp: profile.exp,
    gold: profile.gold,
    summon_tickets: profile.summon_tickets,
    inventory: serializeInventory(profile.gearItems, profile.meta),
    equipped_weapon: profile.equipped_weapon,
    equipped_armor: profile.equipped_armor,
    unlocked_maps: profile.unlocked_maps,
    claimed_codes: profile.claimed_codes,
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('aetherfall_players')
    .update(payload)
    .eq('id', profile.id);

  return !error;
}

export async function redeemGiftCode(
  profile: PlayerProfile,
  rawCode: string
): Promise<{ updated?: PlayerProfile; reward?: RedeemCodeRecord; error?: string }> {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { error: 'Masukkan kode redeem terlebih dahulu.' };

  if (profile.claimed_codes.includes(code)) {
    return { error: `Kode "${code}" sudah pernah diklaim di akun ini.` };
  }

  const { data, error } = await supabase
    .from('aetherfall_redeem_codes')
    .select('*')
    .eq('code', code)
    .maybeSingle();

  if (error) return { error: `Gagal memeriksa kode: ${error.message}` };
  if (!data) return { error: `Kode "${code}" tidak valid atau sudah kedaluwarsa.` };

  const record = data as RedeemCodeRecord;
  const nextTitles = [...profile.unlocked_titles];
  if (record.reward_title && !nextTitles.includes(record.reward_title)) {
    nextTitles.push(record.reward_title);
  }

  const updated: PlayerProfile = {
    ...profile,
    gold: profile.gold + (record.reward_gold || 0),
    summon_tickets: profile.summon_tickets + (record.reward_tickets || 0),
    unlocked_titles: nextTitles,
    claimed_codes: [...profile.claimed_codes, code],
    meta: {
      ...profile.meta,
      crystals: (profile.meta.crystals || 0) + (record.reward_crystals || 0),
    },
  };

  const ok = await savePlayerToCloud(updated);
  if (!ok) {
    return { error: 'Gagal menyimpan hadiah ke cloud. Coba lagi.' };
  }

  return { updated, reward: record };
}

const RANKED_CURATED_HEROES: RankedLeaderboardEntry[] = [
  {
    username: 'seraphina_val',
    display_name: 'Seraphina Val',
    avatar_url: AVATAR_PRESETS[3].url,
    active_title: 'Sovereign of Light',
    active_class: 'Paladin',
    level: 28,
    gear_score: 4280,
    ranked_rp: 3680,
    ranked_tier: 'Sovereign',
    highest_stage: 10,
  },
  {
    username: 'kael_blade',
    display_name: 'Kael Shadowblade',
    avatar_url: AVATAR_PRESETS[1].url,
    active_title: 'Crown Slayer',
    active_class: 'Shadowblade',
    level: 25,
    gear_score: 3640,
    ranked_rp: 2490,
    ranked_tier: 'Diamond',
    highest_stage: 10,
  },
  {
    username: 'arkan_dps',
    display_name: 'Arkan_DPS',
    avatar_url: AVATAR_PRESETS[2].url,
    active_title: 'Astral Magus',
    active_class: 'Arcanist',
    level: 22,
    gear_score: 2950,
    ranked_rp: 1580,
    ranked_tier: 'Platinum',
    highest_stage: 8,
  },
  {
    username: 'healer_99',
    display_name: 'Healer_99',
    avatar_url: AVATAR_PRESETS[4]?.url || AVATAR_PRESETS[0].url,
    active_title: 'Keeper of Sanctum',
    active_class: 'Cleric',
    level: 19,
    gear_score: 2240,
    ranked_rp: 890,
    ranked_tier: 'Gold',
    highest_stage: 6,
  },
  {
    username: 'vanguard_01',
    display_name: 'Vanguard_01',
    avatar_url: AVATAR_PRESETS[0].url,
    active_title: 'Bastion Sentinel',
    active_class: 'Paladin',
    level: 14,
    gear_score: 1460,
    ranked_rp: 420,
    ranked_tier: 'Silver',
    highest_stage: 4,
  },
];

export async function fetchRankedLeaderboard(
  currentProfile: PlayerProfile
): Promise<RankedLeaderboardEntry[]> {
  const byUsername = new Map<string, RankedLeaderboardEntry>();

  try {
    const { data } = await supabase
      .from('aetherfall_players')
      .select('username, display_name, avatar_url, active_title, active_class, level, equipped_weapon, equipped_armor, inventory')
      .limit(50);

    if (Array.isArray(data)) {
      for (const row of data) {
        const mapped = mapRowToProfile(row as Record<string, unknown>);
        const stats = computePlayerCombatStats(mapped);
        const rp = mapped.meta.rankedRp ?? 0;
        byUsername.set(mapped.username, {
          username: mapped.username,
          display_name: mapped.display_name,
          avatar_url: mapped.avatar_url,
          active_title: mapped.active_title,
          active_class: mapped.active_class,
          level: mapped.level,
          gear_score: stats.gearScore,
          ranked_rp: rp,
          ranked_tier: mapped.meta.rankedTier || getRankTierFromRp(rp),
          highest_stage: mapped.meta.rankedHighestStage ?? 0,
        });
      }
    }
  } catch {
    // Graceful fallback if offline or blocked
  }

  // Ensure live current player stats reflect local unsaved/just-saved changes
  const myStats = computePlayerCombatStats(currentProfile);
  const myRp = currentProfile.meta.rankedRp ?? 0;
  byUsername.set(currentProfile.username, {
    username: currentProfile.username,
    display_name: currentProfile.display_name,
    avatar_url: currentProfile.avatar_url,
    active_title: currentProfile.active_title,
    active_class: currentProfile.active_class,
    level: currentProfile.level,
    gear_score: myStats.gearScore,
    ranked_rp: myRp,
    ranked_tier: currentProfile.meta.rankedTier || getRankTierFromRp(myRp),
    highest_stage: currentProfile.meta.rankedHighestStage ?? 0,
  });

  // Populate rival guardians when the player pool is small
  if (byUsername.size < 8) {
    for (const npc of RANKED_CURATED_HEROES) {
      if (!byUsername.has(npc.username)) {
        byUsername.set(npc.username, npc);
      }
    }
  }

  return Array.from(byUsername.values()).sort((a, b) => {
    if (b.ranked_rp !== a.ranked_rp) return b.ranked_rp - a.ranked_rp;
    if (b.highest_stage !== a.highest_stage) return b.highest_stage - a.highest_stage;
    return b.gear_score - a.gear_score;
  });
}
