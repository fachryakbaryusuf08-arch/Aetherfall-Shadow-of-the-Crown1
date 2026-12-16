import type { ClassType, Difficulty, ElementType, InventoryGearItem, InventorySortMode, RankTier, Rarity } from '../types/game';

export interface CombatDamageInput {
  atk: number;
  baseMultiplier: number;
  buffActive: boolean;
  element: ElementType;
  elementalBoost: number;
  critRate: number;
  critDamage: number;
  forceCrit: boolean;
  targetWeakness?: ElementType;
  targetIsDark?: boolean;
  randCrit?: number;
  randVariance?: number;
}

export interface CombatDamageResult {
  damage: number;
  isCrit: boolean;
  isWeakness: boolean;
  lightBonusApplied: boolean;
}

export function calculateElementalHit(input: CombatDamageInput): CombatDamageResult {
  const buffMult = input.buffActive ? 1.35 : 1.0;
  const critRoll = input.randCrit ?? Math.random();
  const isCrit = input.forceCrit || critRoll < input.critRate;
  const isWeakness = Boolean(input.targetWeakness && input.targetWeakness === input.element);
  const weaknessMult = isWeakness ? 1.35 : 1.0;
  const lightBonusApplied = input.element === 'Light' && Boolean(input.targetIsDark);
  const lightBonus = lightBonusApplied ? 1.25 : 1.0;
  const elemMult = 1 + Math.max(0, input.elementalBoost);
  const variance = 0.92 + (input.randVariance ?? Math.random()) * 0.16;

  const damage = Math.max(
    1,
    Math.round(
      input.atk *
        input.baseMultiplier *
        buffMult *
        elemMult *
        weaknessMult *
        lightBonus *
        (isCrit ? input.critDamage : 1.0) *
        variance
    )
  );

  return {
    damage,
    isCrit,
    isWeakness,
    lightBonusApplied,
  };
}

export function advanceComboStep(currentStep: 1 | 2 | 3, comboResetTimer: number): 1 | 2 | 3 {
  if (comboResetTimer > 0) {
    return ((currentStep % 3) + 1) as 1 | 2 | 3;
  }
  return 1;
}

export function applyStunGaugeHit(
  currentGauge: number,
  maxGauge: number,
  gain: number
): { nextGauge: number; triggeredStunBreak: boolean } {
  const safeMax = Math.max(1, maxGauge);
  const next = currentGauge + Math.max(0, gain);
  if (next >= safeMax) {
    return { nextGauge: 0, triggeredStunBreak: true };
  }
  return { nextGauge: next, triggeredStunBreak: false };
}

export function shouldTriggerPhase2Enrage(
  isBoss: boolean,
  mapId: number,
  alreadyEnraged: boolean,
  hp: number,
  maxHp: number
): boolean {
  if (!isBoss || mapId !== 8 || alreadyEnraged || hp <= 0 || maxHp <= 0) {
    return false;
  }
  return hp / maxHp <= 0.4;
}

export interface MinimapBlip {
  nx: number; // -1..1 relative to radar center
  ny: number; // -1..1 relative to radar center
}

export function projectToMinimapRadar(
  worldX: number,
  worldZ: number,
  playerX: number,
  playerZ: number,
  arenaRadius: number,
  relativeToPlayer = false
): MinimapBlip {
  const r = Math.max(1, arenaRadius);
  const dx = relativeToPlayer ? worldX - playerX : worldX;
  const dz = relativeToPlayer ? worldZ - playerZ : worldZ;
  let nx = dx / r;
  let ny = dz / r;
  const len = Math.hypot(nx, ny);
  if (len > 0.94) {
    nx = (nx / len) * 0.94;
    ny = (ny / len) * 0.94;
  }
  return { nx, ny };
}

export const JOYSTICK_MIN_TOP_Y = 140;

export function isValidJoystickStart(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  minTopY = JOYSTICK_MIN_TOP_Y
): boolean {
  return clientX >= 0 && clientX < viewportWidth * 0.45 && clientY >= minTopY;
}

export function clampJoystickOrigin(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
  minTopY = JOYSTICK_MIN_TOP_Y,
  pad = 24
): { x: number; y: number } {
  const maxX = Math.max(pad, viewportWidth * 0.45 - pad);
  const minY = Math.min(minTopY, Math.max(0, viewportHeight - pad));
  const maxY = Math.max(minY, viewportHeight - pad);
  return {
    x: Math.max(pad, Math.min(maxX, clientX)),
    y: Math.max(minY, Math.min(maxY, clientY)),
  };
}

const RARITY_ORDER: Record<Rarity, number> = {
  Legendary: 4,
  Epic: 3,
  Rare: 2,
  Common: 1,
};

export function computeItemPowerScore(item: InventoryGearItem): number {
  const mult = 1 + item.enhanceLevel * 0.12;
  const atk = Math.round(item.baseAtk * mult);
  const def = Math.round(item.baseDef * mult);
  const hp = Math.round(item.baseHp * mult);
  return atk * 2.4 + def * 3.1 + hp * 0.35;
}

export function sortInventoryItems(
  items: InventoryGearItem[],
  equippedUids: Set<string>,
  sortMode: InventorySortMode = 'rarity'
): InventoryGearItem[] {
  return [...items].sort((a, b) => {
    const aEq = equippedUids.has(a.uid) ? 1 : 0;
    const bEq = equippedUids.has(b.uid) ? 1 : 0;
    if (aEq !== bEq) return bEq - aEq;

    if (sortMode === 'newest') {
      if (b.obtainedAt !== a.obtainedAt) return b.obtainedAt - a.obtainedAt;
      const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
      if (rDiff !== 0) return rDiff;
      return b.enhanceLevel - a.enhanceLevel;
    }

    if (sortMode === 'power') {
      const pDiff = computeItemPowerScore(b) - computeItemPowerScore(a);
      if (Math.abs(pDiff) > 0.01) return pDiff;
      const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
      if (rDiff !== 0) return rDiff;
      return b.enhanceLevel - a.enhanceLevel;
    }

    // Default 'rarity': Equipped -> Rarity (Legendary->Common) -> Enhance (+10->+0) -> Gear Power
    const rDiff = RARITY_ORDER[b.rarity] - RARITY_ORDER[a.rarity];
    if (rDiff !== 0) return rDiff;
    if (b.enhanceLevel !== a.enhanceLevel) return b.enhanceLevel - a.enhanceLevel;
    const pDiff = computeItemPowerScore(b) - computeItemPowerScore(a);
    if (Math.abs(pDiff) > 0.01) return pDiff;
    return b.obtainedAt - a.obtainedAt;
  });
}

export function computeUltimateChargeGain(
  isCrit: boolean,
  isSkill: boolean,
  hitsCount = 1
): number {
  const base = isSkill ? 13 : 8;
  const critBonus = isCrit ? 4 : 0;
  const multiHit = Math.min(3, Math.max(1, hitsCount));
  return Math.min(34, (base + critBonus) * (1 + (multiHit - 1) * 0.25));
}

export interface RankedStageParams {
  stage: number;
  mapId: number;
  isMiniBossStage: boolean;
  isFinalBossStage: boolean;
  hpMult: number;
  atkMult: number;
  enemyCount: number;
}

const RANKED_STAGE_MAP_SEQUENCE = [1, 2, 3, 4, 5, 6, 7, 7, 8, 8];

export function computeRankedStageParams(rawStage: number): RankedStageParams {
  const stage = Math.max(1, Math.min(10, Math.round(rawStage)));
  const mapId = RANKED_STAGE_MAP_SEQUENCE[stage - 1];
  const isMiniBossStage = stage === 5;
  const isFinalBossStage = stage === 10;
  const hpMult = Number((1 + (stage - 1) * 0.26).toFixed(2));
  const atkMult = Number((1 + (stage - 1) * 0.16).toFixed(2));
  const enemyCount = isFinalBossStage ? 3 : isMiniBossStage ? 3 : Math.min(7, 3 + Math.floor(stage / 2));
  return {
    stage,
    mapId,
    isMiniBossStage,
    isFinalBossStage,
    hpMult,
    atkMult,
    enemyCount,
  };
}

export function calculateRankedPointsAward(
  stageCleared: number,
  completedRun: boolean,
  difficulty: Difficulty
): number {
  const safeStage = Math.max(0, Math.min(10, Math.round(stageCleared)));
  if (safeStage === 0) return 10;
  const diffMult = difficulty === 'Nightmare' ? 1.5 : difficulty === 'Hard' ? 1.25 : 1.0;
  const base = safeStage * 28 + (safeStage >= 5 ? 35 : 0) + (completedRun ? 140 : 0);
  return Math.round(base * diffMult);
}

export function getRankTierFromRp(rp: number): RankTier {
  if (rp >= 3400) return 'Sovereign';
  if (rp >= 2200) return 'Diamond';
  if (rp >= 1350) return 'Platinum';
  if (rp >= 750) return 'Gold';
  if (rp >= 300) return 'Silver';
  return 'Bronze';
}

export function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function computeSoftAutoTargetYaw(
  playerX: number,
  playerZ: number,
  currentYaw: number,
  enemies: Array<{ x: number; z: number; dead?: boolean }>,
  maxRange = 11.5,
  maxAngleRad = Math.PI * 0.62
): number | null {
  let bestScore = Infinity;
  let bestYaw: number | null = null;
  for (const m of enemies) {
    if (m.dead) continue;
    const dx = m.x - playerX;
    const dz = m.z - playerZ;
    const dist = Math.hypot(dx, dz);
    if (dist > maxRange || dist < 0.05) continue;
    const targetYaw = Math.atan2(dx, dz);
    const angleDiff = Math.abs(normalizeAngleDelta(targetYaw - currentYaw));
    if (angleDiff > maxAngleRad) continue;
    const score = dist + angleDiff * 3.2;
    if (score < bestScore) {
      bestScore = score;
      bestYaw = targetYaw;
    }
  }
  return bestYaw;
}

export function getUltimateLabelForClass(cls: ClassType): string {
  switch (cls) {
    case 'Paladin':
      return "Heaven's Judgment";
    case 'Shadowblade':
      return 'Phantom Execution';
    case 'Arcanist':
      return 'Astral Cataclysm';
    case 'Cleric':
      return 'Divine Sanctuary';
  }
}

export const MAX_RENDER_PIXEL_RATIO = 1.5;

export function clampRenderPixelRatio(
  devicePixelRatio: number,
  quality: 'low' | 'medium' | 'high',
  isSoftwareGl: boolean
): number {
  if (isSoftwareGl) return 1;
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  if (quality === 'low') return Math.min(safeDpr, 0.85);
  if (quality === 'medium') return Math.min(safeDpr, 1.25);
  return Math.min(safeDpr, MAX_RENDER_PIXEL_RATIO);
}

export function takeStaggeredSpawnBatch<T extends { isBoss?: boolean; isMiniBoss?: boolean }>(
  pending: T[],
  maxPerFrame: number
): T[] {
  if (pending.length === 0 || maxPerFrame <= 0) return [];
  if (!Number.isFinite(maxPerFrame)) return [...pending];
  const sorted = [...pending].sort((a, b) => {
    const rankA = a.isBoss ? 0 : a.isMiniBoss ? 1 : 2;
    const rankB = b.isBoss ? 0 : b.isMiniBoss ? 1 : 2;
    return rankA - rankB;
  });
  return sorted.slice(0, maxPerFrame);
}
