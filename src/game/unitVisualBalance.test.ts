import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIT_SPECS,
  SIEGE_RANGE_MULT,
  getWeaponDamageMultiplier,
  type FxEvent,
} from './types';
import { applyCommand, createInitialState, stepSimulation } from './sim';

test('buggy twin autocannon multiplier scales down cleanly across armor classes without becoming negligible', () => {
  const s = getWeaponDamageMultiplier('buggy', 'small', 0);
  const m = getWeaponDamageMultiplier('buggy', 'medium', 0);
  const l = getWeaponDamageMultiplier('buggy', 'large', 0);
  const ms = getWeaponDamageMultiplier('buggy', 'massive', 0);
  const b = getWeaponDamageMultiplier('buggy', 'building', 0);

  assert.equal(s, 1.0);
  assert.ok(m < s && m > 0.7);
  assert.ok(l < m && l > 0.55);
  assert.ok(ms < l && ms >= 0.5);
  assert.ok(b < s && b >= 0.5);
  assert.equal(UNIT_SPECS.buggy.canTargetAir, true);
  assert.ok(UNIT_SPECS.buggy.cooldown < 0.25, 'buggy should fire rapidly');
});

test('tank AP cannon grants +15% base bonus vs heavy/massive units and scales per ATK upgrade', () => {
  assert.equal(getWeaponDamageMultiplier('tank', 'small', 0), 1.0);
  assert.equal(getWeaponDamageMultiplier('tank', 'medium', 0), 1.0);
  const heavy0 = getWeaponDamageMultiplier('tank', 'large', 0);
  const massive0 = getWeaponDamageMultiplier('tank', 'massive', 0);
  const heavy2 = getWeaponDamageMultiplier('tank', 'large', 2);
  assert.ok(Math.abs(heavy0 - 1.15) < 1e-6);
  assert.ok(Math.abs(massive0 - 1.15) < 1e-6);
  assert.ok(heavy2 > heavy0);
});

test('tank range sits between buggy and sieged siege walker and hits hard against light/medium units', () => {
  const siegedRange = UNIT_SPECS.siege.range * SIEGE_RANGE_MULT;
  assert.ok(UNIT_SPECS.tank.range > UNIT_SPECS.buggy.range);
  assert.ok(UNIT_SPECS.tank.range < siegedRange * 0.4);
  assert.ok(Math.ceil(UNIT_SPECS.worker.maxHp / UNIT_SPECS.tank.damage) <= 3);
  assert.ok(Math.ceil(UNIT_SPECS.buggy.maxHp / UNIT_SPECS.tank.damage) <= 3);
});

test('buggy alternates left/right muzzleSide when firing and destruction FX includes unit metadata', () => {
  const state = createInitialState('arena');
  const buggyId = state.nextId++;
  const enemyId = state.nextId++;
  state.units.push({
    ...state.units[0],
    id: buggyId,
    faction: 0,
    kind: 'buggy',
    x: 1500,
    y: 1500,
    vx: 0,
    vy: 0,
    angle: 0,
    turretAngle: 0,
    hp: 90,
    maxHp: 90,
    order: 'idle',
    targetId: null,
    cooldownTimer: 0,
    recoil: 0,
    muzzleToggle: 0,
  });
  state.units.push({
    ...state.units[0],
    id: enemyId,
    faction: 1,
    kind: 'worker',
    x: 1610,
    y: 1500,
    vx: 0,
    vy: 0,
    angle: Math.PI,
    turretAngle: Math.PI,
    hp: 65,
    maxHp: 65,
    order: 'hold',
    targetId: null,
    cooldownTimer: 0,
    recoil: 0,
  });

  applyCommand(state, 0, { type: 'attackTarget', unitIds: [buggyId], targetId: enemyId });

  const allEvents: FxEvent[] = [];
  for (let i = 0; i < 200; i++) {
    allEvents.push(...stepSimulation(state, 0.05));
    if (!state.units.some((u) => u.id === enemyId)) break;
  }

  const buggyMuzzles = allEvents.filter((e) => e.type === 'muzzle' && e.unitKind === 'buggy');
  assert.ok(buggyMuzzles.length >= 4, `expected rapid buggy shots, got ${buggyMuzzles.length}`);
  assert.equal(buggyMuzzles[0].muzzleSide, 1);
  assert.equal(buggyMuzzles[1].muzzleSide, -1);
  assert.equal(buggyMuzzles[2].muzzleSide, 1);

  const deathFx = allEvents.find((e) => e.type === 'explosion' && e.unitKind === 'worker');
  assert.ok(deathFx, 'expected unit destruction FxEvent with unitKind');
  assert.equal(typeof deathFx.angle, 'number');
  assert.equal(typeof deathFx.turretAngle, 'number');
});
