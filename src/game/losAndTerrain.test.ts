import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCommand,
  countActivelyMining,
  countAssignedGatherers,
  createInitialState,
  getUnitEffectiveRange,
  getUnitEffectiveRangeAgainst,
  isPointVisibleToFaction,
  spawnUnit,
  stepSimulation,
} from './sim';
import {
  GRID_SIZE,
  HIGH_GROUND_ATTACK_BONUS,
  HIGH_GROUND_SIGHT_BONUS,
  MAX_WORKERS_PER_NODE,
  UNIT_SPECS,
} from './types';
import { createFogGrid, getFogAt, updateFogGrid, FOG_UNEXPLORED, FOG_VISIBLE } from './fog';
import { getElevationAt, hasLineOfSight } from './maps/elevation';
import { HIGHLAND_BASIN_MAP } from './maps/ironBasin';
import {
  TERRAIN_CATALOG,
  getTerrainCatalogByCategory,
  getTerrainCatalogForBiome,
} from './maps/terrainCatalog';
import { createAiMemory, runAiTick } from './ai';

function advance(state: ReturnType<typeof createInitialState>, seconds: number, step = 0.05): void {
  const ticks = Math.ceil(seconds / step);
  for (let i = 0; i < ticks; i++) {
    stepSimulation(state, step);
  }
}

test('hasLineOfSight blocks cliff walls, boulder piles, and low-to-high plateau vision while air bypasses all', () => {
  const state = createInitialState('P1', 'P2', [3, 1], 'normal');

  // 1. Cliff wall blocks ground vision behind NW west cliff wall (x=160, y=860..1440)
  const cliffNear = { x: 225, y: 1120 };
  const cliffFar = { x: 75, y: 1120 };
  assert.equal(hasLineOfSight(state, cliffNear.x, cliffNear.y, cliffFar.x, cliffFar.y, false), false);
  assert.equal(hasLineOfSight(state, cliffNear.x, cliffNear.y, cliffFar.x, cliffFar.y, true), true);

  // 2. Boulder pile blocks direct ground vision through/behind it
  const boulder = state.obstacles.find((o) => o.propKind === 'boulderPile')!;
  assert.ok(boulder, 'Highland Basin must include boulderPile obstacles');
  const bLeft = { x: boulder.x - boulder.rx - 55, y: boulder.y };
  const bRight = { x: boulder.x + boulder.rx + 55, y: boulder.y };
  assert.equal(hasLineOfSight(state, bLeft.x, bLeft.y, bRight.x, bRight.y, false), false);
  assert.equal(hasLineOfSight(state, bLeft.x, bLeft.y, bRight.x, bRight.y, true), true);

  // 3. Low-ground unit cannot see deep onto high-ground plateau, but high-ground sees down cleanly
  const lowPt = { x: 540, y: 950 };
  const highPt = { x: 540, y: 680 };
  assert.equal(getElevationAt(state, lowPt.x, lowPt.y), 0);
  assert.equal(getElevationAt(state, highPt.x, highPt.y), 1);
  assert.equal(hasLineOfSight(state, lowPt.x, lowPt.y, highPt.x, highPt.y, false), false);
  assert.equal(hasLineOfSight(state, highPt.x, highPt.y, lowPt.x, lowPt.y, false), true);
  assert.equal(hasLineOfSight(state, lowPt.x, lowPt.y, highPt.x, highPt.y, true), true);

  // 4. High-ground unit sees across same-height high ground without plateau blocking
  assert.equal(hasLineOfSight(state, 420, 500, 800, 500, false), true);
});

test('high-ground units get +1 tile attack range and +2 tiles visual range onto low ground', () => {
  const state = createInitialState('P1', 'P2', [3, 1], 'normal');
  state.buildings = [];
  state.units = [];

  assert.equal(HIGH_GROUND_ATTACK_BONUS, GRID_SIZE);
  assert.equal(HIGH_GROUND_SIGHT_BONUS, GRID_SIZE * 2);

  // Put a tank near the south edge of NW high-ground plateau (y=830 -> elev 1)
  const hgTank = spawnUnit(state, 0, 'tank', 540, 830);
  assert.equal(getElevationAt(state, hgTank.x, hgTank.y), 1);

  const baseRange = getUnitEffectiveRange(hgTank);
  const lowRange = getUnitEffectiveRangeAgainst(state, hgTank, 540, 1000);
  const sameElevRange = getUnitEffectiveRangeAgainst(state, hgTank, 760, 830);
  assert.equal(lowRange, baseRange + GRID_SIZE);
  assert.equal(sameElevRange, baseRange);

  const baseSight = UNIT_SPECS.tank.sight;
  const fog = createFogGrid();
  updateFogGrid(fog, state, 0, state.time);
  const bonusPtY = hgTank.y + baseSight + GRID_SIZE * 1.4; // inside +2 tiles bonus, outside base sight
  assert.equal(getElevationAt(state, hgTank.x, bonusPtY), 0);
  assert.equal(getFogAt(fog, hgTank.x, bonusPtY), FOG_VISIBLE);
  assert.equal(isPointVisibleToFaction(state, 0, hgTank.x, bonusPtY), true);

  // Same bonus distance is NOT visible behind an impassable cliff wall
  const lowTank = spawnUnit(state, 1, 'tank', 225, 1120);
  const fog1 = createFogGrid();
  updateFogGrid(fog1, state, 1, state.time);
  assert.equal(getFogAt(fog1, 75, 1120), FOG_UNEXPLORED);
  assert.equal(isPointVisibleToFaction(state, 1, 75, 1120), false);
  assert.ok(lowTank.hp > 0);
});

test('gas vents and ore patches strictly cap at 2 miners and excess workers wait idly for their turn', () => {
  const state = createInitialState('P1', 'P2', [3, 1], 'normal');
  state.units = state.units.filter((u) => !(u.faction === 0 && u.kind === 'worker'));
  const p0Cmd = state.buildings.find((b) => b.faction === 0 && b.kind === 'command')!;
  const gas = state.resources.find(
    (r) => r.kind === 'gas' && Math.hypot(r.x - p0Cmd.x, r.y - p0Cmd.y) < 460
  )!;
  assert.ok(gas);

  // Spawn 4 workers directly around the gas vent; w0 and w1 are closest
  const w0 = spawnUnit(state, 0, 'worker', gas.x + 30, gas.y);
  const w1 = spawnUnit(state, 0, 'worker', gas.x - 30, gas.y);
  const w2 = spawnUnit(state, 0, 'worker', gas.x + 42, gas.y);
  const w3 = spawnUnit(state, 0, 'worker', gas.x - 42, gas.y);

  applyCommand(state, 0, {
    type: 'gather',
    unitIds: [w0.id, w1.id, w2.id, w3.id],
    resourceId: gas.id,
  });

  // All 4 must stay assigned to the exact gas vent (no auto-redirecting to the other vent!)
  assert.equal(countAssignedGatherers(state, gas.id, 0), 4);
  advance(state, 0.5);
  assert.equal(countActivelyMining(state, gas.id), MAX_WORKERS_PER_NODE);
  assert.equal(w0.isMining, true);
  assert.equal(w1.isMining, true);
  assert.equal(w2.isMining, false);
  assert.equal(w3.isMining, false);
  assert.equal(w2.targetId, gas.id);
  assert.equal(w3.targetId, gas.id);

  // When w0 stops mining, the closest waiting worker (w2 or w3) claims the open slot
  applyCommand(state, 0, { type: 'stop', unitIds: [w0.id] });
  advance(state, 0.25);
  assert.equal(countActivelyMining(state, gas.id), MAX_WORKERS_PER_NODE);
  assert.ok(w2.isMining || w3.isMining, 'Waiting worker must step into freed slot');
});

test('AI does not know unscouted enemy units behind cliffs or unseen expansion resources', () => {
  const state = createInitialState('P1', 'AI', [0, 2], 'normal');
  const aiCmd = state.buildings.find((b) => b.faction === 1 && b.kind === 'command')!;
  const aiTank = spawnUnit(state, 1, 'tank', aiCmd.x, aiCmd.y - 80);

  const blocker = state.obstacles[0];
  state.buildings = [aiCmd];
  state.units = [aiTank];
  aiCmd.x = blocker.x - blocker.rx - 140;
  aiCmd.y = blocker.y;
  aiTank.x = aiCmd.x;
  aiTank.y = aiCmd.y - 110;
  const enemy = spawnUnit(state, 0, 'tank', blocker.x + blocker.rx + 120, blocker.y);
  assert.ok(Math.hypot(enemy.x - aiCmd.x, enemy.y - aiCmd.y) < 540);
  assert.equal(isPointVisibleToFaction(state, 1, enemy.x, enemy.y), false);

  const memory = createAiMemory('normal');
  memory.nextDecisionTime = 0;
  runAiTick(state, 1, 'normal', memory, []);

  assert.equal(memory.lastDefensePos, null, 'AI must not react to enemy units hidden behind line-of-sight blockers');
  assert.equal(memory.knownResources.size, 0, 'AI must not know resources outside its explored vision');
});

test('terrain catalog exposes categorized reusable Highland Basin elements and varied obstacles', () => {
  const categories = [
    'groundCover',
    'naturalRamp',
    'raisedPeak',
    'raisedMesa',
    'boulderPile',
    'grassTuft',
    'wildflower',
    'mossLedge',
  ] as const;
  for (const cat of categories) {
    assert.ok(getTerrainCatalogByCategory(cat).length >= 1, `Missing catalog category ${cat}`);
  }
  const highlandItems = getTerrainCatalogForBiome('highland');
  assert.ok(highlandItems.length >= 8);
  assert.ok(TERRAIN_CATALOG.every((e) => e.variants.length >= 1));

  const flowerEntry = getTerrainCatalogByCategory('wildflower')[0];
  const stages = new Set(flowerEntry.variants.map((v) => v.bloomStage));
  assert.ok(stages.has('bud') && stages.has('halfBloom') && stages.has('fullBloom'));

  const kinds = new Set(HIGHLAND_BASIN_MAP.mesas.map((m) => m.propKind));
  assert.ok(kinds.has('peak'), 'Highland Basin must include pointed peaks');
  assert.ok(kinds.has('mesa'), 'Highland Basin must include stepped rocky outcrops');
  assert.ok(kinds.has('boulderPile'), 'Highland Basin must include impassable boulder piles');
});
