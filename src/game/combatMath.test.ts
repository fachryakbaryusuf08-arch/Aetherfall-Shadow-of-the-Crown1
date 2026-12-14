import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceComboStep,
  applyStunGaugeHit,
  calculateElementalHit,
  projectToMinimapRadar,
  shouldTriggerPhase2Enrage,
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

test('shouldTriggerPhase2Enrage triggers only for Map 5 Boss at <= 40% HP once', () => {
  assert.equal(shouldTriggerPhase2Enrage(true, 5, false, 40000, 100000), true);
  assert.equal(shouldTriggerPhase2Enrage(true, 5, true, 30000, 100000), false);
  assert.equal(shouldTriggerPhase2Enrage(true, 5, false, 50000, 100000), false);
  assert.equal(shouldTriggerPhase2Enrage(true, 4, false, 20000, 100000), false);
});

test('projectToMinimapRadar normalizes and clamps coordinates inside radar circle', () => {
  const inside = projectToMinimapRadar(26, 0, 0, 0, 52);
  assert.equal(inside.nx, 0.5);
  assert.equal(inside.ny, 0);

  const clamped = projectToMinimapRadar(120, 120, 0, 0, 52);
  assert.ok(Math.hypot(clamped.nx, clamped.ny) <= 0.941);
});
