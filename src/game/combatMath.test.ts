import test from 'node:test';
import assert from 'node:assert/strict';
import type { InventoryGearItem } from '../types/game';
import {
  advanceComboStep,
  applyStunGaugeHit,
  calculateElementalHit,
  clampJoystickOrigin,
  isValidJoystickStart,
  projectToMinimapRadar,
  shouldTriggerPhase2Enrage,
  sortInventoryItems,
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
