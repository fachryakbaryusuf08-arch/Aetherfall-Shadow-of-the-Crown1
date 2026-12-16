import test from 'node:test';
import assert from 'node:assert/strict';
import type { InventoryGearItem } from '../types/game';
import {
  advanceComboStep,
  applyStunGaugeHit,
  calculateElementalHit,
  calculateRankedPointsAward,
  clampJoystickOrigin,
  clampRenderPixelRatio,
  computeRankedStageParams,
  computeSoftAutoTargetYaw,
  computeUltimateChargeGain,
  getRankTierFromRp,
  isValidJoystickStart,
  projectToMinimapRadar,
  shouldTriggerPhase2Enrage,
  sortInventoryItems,
  takeStaggeredSpawnBatch,
} from './combatMath';

test('calculateElementalHit applies weakness, Light vs Dark bonus, buff, and crit multipliers', () => {
  const res = calculateElementalHit({
    atk: 100,
    baseMultiplier: 1.5,
    buffActive: true,
    element: 'Light',
    elementalBoost: 0.2,
    critRate: 0.1,
    critDamage: 2.0,
    forceCrit: true,
    targetWeakness: 'Light',
    targetIsDark: true,
    randCrit: 0.99,
    randVariance: 0.5, // variance = 1.0
  });

  // 100 * 1.5 * 1.35 * 1.2 * 1.35 * 1.25 * 2.0 * 1.0 = 820.125 -> 820
  assert.equal(res.isCrit, true);
  assert.equal(res.isWeakness, true);
  assert.equal(res.lightBonusApplied, true);
  assert.equal(res.damage, 820);
});

test('advanceComboStep cycles 1 -> 2 -> 3 -> 1 while timer active and resets when expired', () => {
  assert.equal(advanceComboStep(1, 0.8), 2);
  assert.equal(advanceComboStep(2, 0.5), 3);
  assert.equal(advanceComboStep(3, 0.4), 1);
  assert.equal(advanceComboStep(2, 0), 1);
});

test('applyStunGaugeHit accumulates and triggers stun break at threshold', () => {
  const hit1 = applyStunGaugeHit(20, 100, 35);
  assert.equal(hit1.nextGauge, 55);
  assert.equal(hit1.triggeredStunBreak, false);

  const hit2 = applyStunGaugeHit(80, 100, 30);
  assert.equal(hit2.nextGauge, 0);
  assert.equal(hit2.triggeredStunBreak, true);
});

test('shouldTriggerPhase2Enrage triggers only for Map 8 Boss at <= 40% HP once', () => {
  assert.equal(shouldTriggerPhase2Enrage(true, 8, false, 40000, 100000), true);
  assert.equal(shouldTriggerPhase2Enrage(true, 8, true, 30000, 100000), false);
  assert.equal(shouldTriggerPhase2Enrage(true, 8, false, 50000, 100000), false);
  assert.equal(shouldTriggerPhase2Enrage(true, 5, false, 20000, 100000), false);
});

test('projectToMinimapRadar normalizes and clamps coordinates inside radar circle', () => {
  const inside = projectToMinimapRadar(26, 0, 0, 0, 52);
  assert.equal(inside.nx, 0.5);
  assert.equal(inside.ny, 0);

  const clamped = projectToMinimapRadar(120, 120, 0, 0, 52);
  assert.ok(Math.hypot(clamped.nx, clamped.ny) <= 0.941);
});

test('joystick isolation rejects right-side & top-HUD touches and clamps origin away from (0, 0)', () => {
  assert.equal(isValidJoystickStart(120, 420, 1280), true);
  assert.equal(isValidJoystickStart(700, 420, 1280), false);
  assert.equal(isValidJoystickStart(120, 90, 1280), false);

  const clampedTopLeft = clampJoystickOrigin(0, 0, 1280, 720);
  assert.ok(clampedTopLeft.x >= 24);
  assert.ok(clampedTopLeft.y >= 140);

  const clampedRight = clampJoystickOrigin(900, 400, 1280, 720);
  assert.ok(clampedRight.x < 1280 * 0.45);
});

test('sortInventoryItems orders Equipped first, then Rarity, Enhance, and Power, plus power/newest modes', () => {
  const makeItem = (
    uid: string,
    rarity: InventoryGearItem['rarity'],
    enhanceLevel: number,
    baseAtk: number,
    obtainedAt: number
  ): InventoryGearItem => ({
    uid,
    templateId: 'test',
    name: uid,
    slot: 'weapon',
    rarity,
    tier: 1,
    enhanceLevel,
    baseAtk,
    baseDef: 10,
    baseHp: 100,
    obtainedAt,
  });

  const commonEq = makeItem('common_eq', 'Common', 2, 20, 100);
  const legLow = makeItem('leg_0', 'Legendary', 0, 200, 200);
  const legHigh = makeItem('leg_5', 'Legendary', 5, 200, 150);
  const epicHigh = makeItem('epic_8', 'Epic', 8, 250, 500);
  const rare = makeItem('rare_3', 'Rare', 3, 60, 400);

  const eqSet = new Set(['common_eq']);
  const byRarity = sortInventoryItems([rare, legLow, commonEq, epicHigh, legHigh], eqSet, 'rarity');
  assert.deepEqual(
    byRarity.map((i) => i.uid),
    ['common_eq', 'leg_5', 'leg_0', 'epic_8', 'rare_3']
  );

  const byPower = sortInventoryItems([rare, legLow, commonEq, epicHigh, legHigh], eqSet, 'power');
  assert.deepEqual(
    byPower.map((i) => i.uid),
    ['common_eq', 'epic_8', 'leg_5', 'leg_0', 'rare_3']
  );

  const byNewest = sortInventoryItems([rare, legLow, commonEq, epicHigh, legHigh], eqSet, 'newest');
  assert.deepEqual(
    byNewest.map((i) => i.uid),
    ['common_eq', 'epic_8', 'rare_3', 'leg_0', 'leg_5']
  );
});

test('computeUltimateChargeGain scales for skills, crits, and multi-hits with cap', () => {
  assert.equal(computeUltimateChargeGain(false, false, 1), 8);
  assert.equal(computeUltimateChargeGain(true, false, 1), 12);
  assert.equal(computeUltimateChargeGain(false, true, 1), 13);
  assert.ok(computeUltimateChargeGain(true, true, 4) <= 34);
});

test('computeRankedStageParams configures Stages 1-10 with Stage 5 Mini-Boss and Stage 10 Final Boss', () => {
  const s1 = computeRankedStageParams(1);
  assert.equal(s1.stage, 1);
  assert.equal(s1.mapId, 1);
  assert.equal(s1.isMiniBossStage, false);
  assert.equal(s1.isFinalBossStage, false);

  const s5 = computeRankedStageParams(5);
  assert.equal(s5.stage, 5);
  assert.equal(s5.isMiniBossStage, true);
  assert.equal(s5.isFinalBossStage, false);

  const s10 = computeRankedStageParams(10);
  assert.equal(s10.stage, 10);
  assert.equal(s10.mapId, 8);
  assert.equal(s10.isFinalBossStage, true);
  assert.ok(s10.hpMult > s5.hpMult);
});

test('calculateRankedPointsAward and getRankTierFromRp assign points and tiers accurately', () => {
  const rpPartial = calculateRankedPointsAward(4, false, 'Normal');
  const rpClear = calculateRankedPointsAward(10, true, 'Nightmare');
  assert.equal(rpPartial, 112);
  assert.ok(rpClear > rpPartial * 4);

  assert.equal(getRankTierFromRp(0), 'Bronze');
  assert.equal(getRankTierFromRp(300), 'Silver');
  assert.equal(getRankTierFromRp(750), 'Gold');
  assert.equal(getRankTierFromRp(1350), 'Platinum');
  assert.equal(getRankTierFromRp(2200), 'Diamond');
  assert.equal(getRankTierFromRp(3400), 'Sovereign');
});

test('computeSoftAutoTargetYaw targets nearest enemy within front cone and ignores behind/far targets', () => {
  const enemies = [
    { x: 0, z: -8, dead: false }, // behind player facing +Z (yaw = 0)
    { x: 2, z: 5, dead: false }, // in front cone
    { x: 0, z: 25, dead: false }, // out of range
  ];
  const yaw = computeSoftAutoTargetYaw(0, 0, 0, enemies, 11.5);
  assert.ok(yaw !== null);
  assert.ok(Math.abs(yaw! - Math.atan2(2, 5)) < 0.001);

  const noneBehind = computeSoftAutoTargetYaw(0, 0, 0, [{ x: 0, z: -6, dead: false }], 11.5);
  assert.equal(noneBehind, null);
});

test('clampRenderPixelRatio caps WebGLRenderer pixel ratio at <= 1.5 across quality tiers', () => {
  assert.equal(clampRenderPixelRatio(3, 'high', false), 1.5);
  assert.equal(clampRenderPixelRatio(3, 'medium', false), 1.25);
  assert.equal(clampRenderPixelRatio(3, 'low', false), 0.85);
  assert.equal(clampRenderPixelRatio(1, 'high', false), 1);
  assert.equal(clampRenderPixelRatio(3, 'high', true), 1);
});

test('takeStaggeredSpawnBatch prioritizes bosses and mini-bosses while limiting spawns per frame', () => {
  const pending = [
    { id: 'mob1', isBoss: false, isMiniBoss: false },
    { id: 'mob2', isBoss: false, isMiniBoss: false },
    { id: 'mini', isBoss: false, isMiniBoss: true },
    { id: 'boss', isBoss: true, isMiniBoss: false },
  ];
  const batch = takeStaggeredSpawnBatch(pending, 2);
  assert.deepEqual(
    batch.map((m) => m.id),
    ['boss', 'mini']
  );

  const full = takeStaggeredSpawnBatch(pending, Infinity);
  assert.equal(full.length, 4);
});
