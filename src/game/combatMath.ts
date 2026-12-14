import type { ElementType } from '../types/game';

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
  if (!isBoss || mapId !== 5 || alreadyEnraged || hp <= 0 || maxHp <= 0) {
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
