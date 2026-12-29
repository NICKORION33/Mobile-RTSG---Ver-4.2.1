import {
  BUILDING_SPECS,
  CC_VISION_RADIUS,
  FOG_LINGER_SECONDS,
  FactionId,
  GameState,
  HIGH_GROUND_SIGHT_BONUS,
  SIEGE_SIGHT_MULT,
  UNIT_SPECS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';
import { getElevationAt, hasLineOfSight } from './maps/elevation';

export const FOG_UNEXPLORED = 0;
export const FOG_EXPLORED = 1;
export const FOG_VISIBLE = 2;

export const FOG_COLS = 100;
export const FOG_ROWS = 100;
export const FOG_CELL_W = WORLD_WIDTH / FOG_COLS;
export const FOG_CELL_H = WORLD_HEIGHT / FOG_ROWS;

export interface FogGrid {
  cols: number;
  rows: number;
  cells: Uint8Array;
  /** Simulation time when each cell was last directly seen; powers the 1s linger before fog closes */
  lastSeenTime: Float32Array;
}

export function createFogGrid(cols = FOG_COLS, rows = FOG_ROWS): FogGrid {
  const lastSeenTime = new Float32Array(cols * rows);
  lastSeenTime.fill(-999);
  return {
    cols,
    rows,
    cells: new Uint8Array(cols * rows),
    lastSeenTime,
  };
}

export function resetFogGrid(fog: FogGrid): void {
  fog.cells.fill(FOG_UNEXPLORED);
  fog.lastSeenTime.fill(-999);
}

function revealVisibleArea(
  fog: FogGrid,
  state: GameState,
  wx: number,
  wy: number,
  baseRadius: number,
  nowTime: number,
  isFlying: boolean,
  allowHighGroundBonus: boolean,
  ignoreObstructions = false
): void {
  const cellW = WORLD_WIDTH / fog.cols;
  const cellH = WORLD_HEIGHT / fog.rows;
  const viewerElev = isFlying ? 1 : getElevationAt(state, wx, wy);
  const hasHgBonus = allowHighGroundBonus && !isFlying && viewerElev >= 1;
  const maxRadius = hasHgBonus ? baseRadius + HIGH_GROUND_SIGHT_BONUS : baseRadius;

  const minC = Math.max(0, Math.floor((wx - maxRadius) / cellW));
  const maxC = Math.min(fog.cols - 1, Math.floor((wx + maxRadius) / cellW));
  const minR = Math.max(0, Math.floor((wy - maxRadius) / cellH));
  const maxR = Math.min(fog.rows - 1, Math.floor((wy + maxRadius) / cellH));
  const baseR2 = baseRadius * baseRadius;
  const maxR2 = maxRadius * maxRadius;

  for (let r = minR; r <= maxR; r++) {
    const cy = (r + 0.5) * cellH;
    const dy = cy - wy;
    const dy2 = dy * dy;
    const rowOff = r * fog.cols;
    for (let c = minC; c <= maxC; c++) {
      const cx = (c + 0.5) * cellW;
      const dx = cx - wx;
      const d2 = dx * dx + dy2;
      if (d2 > maxR2) continue;
      if (d2 > baseR2) {
        // High-ground bonus applies strictly when looking down onto lower ground
        if (!hasHgBonus || getElevationAt(state, cx, cy) >= viewerElev) continue;
      }
      if (!ignoreObstructions && !isFlying && !hasLineOfSight(state, wx, wy, cx, cy, false)) {
        continue;
      }
      const idx = rowOff + c;
      fog.cells[idx] = FOG_VISIBLE;
      fog.lastSeenTime[idx] = nowTime;
    }
  }
}

export function updateFogGrid(
  fog: FogGrid,
  state: GameState,
  faction: FactionId,
  nowTime: number = state.time
): void {
  const cells = fog.cells;
  const seen = fog.lastSeenTime;

  // Buildings always grant a modest vision halo around themselves so owned bases stay visible
  for (const b of state.buildings) {
    if (b.faction !== faction) continue;
    const baseSight =
      b.kind === 'command'
        ? CC_VISION_RADIUS
        : b.kind === 'turret' || b.kind === 'aa'
          ? Math.max(330, BUILDING_SPECS[b.kind].range + 60)
          : b.kind === 'factory'
            ? 300
            : b.kind === 'sat'
              ? 330
              : b.kind === 'research' || b.kind === 'advResearch'
                ? 280
                : b.kind === 'heliport'
                  ? 310
                  : 230;
    const sight = b.complete ? baseSight : baseSight * 0.72;
    revealVisibleArea(fog, state, b.x, b.y, sight, nowTime, false, true, false);
    // Modest guaranteed self-halo so the structure silhouette itself is never hidden behind its own cliff edge
    revealVisibleArea(fog, state, b.x, b.y, BUILDING_SPECS[b.kind].radius + 48, nowTime, true, false, true);
  }

  for (const u of state.units) {
    if (u.faction !== faction) continue;
    const spec = UNIT_SPECS[u.kind];
    const sight = u.kind === 'siege' && u.siegeMode === 'siege' ? spec.sight * SIEGE_SIGHT_MULT : spec.sight;
    revealVisibleArea(fog, state, u.x, u.y, sight, nowTime, Boolean(spec.isFlying), true, false);
  }

  for (const scan of state.satScans) {
    if (scan.faction !== faction || scan.timer <= 0) continue;
    revealVisibleArea(fog, state, scan.x, scan.y, scan.radius, nowTime, true, false, true);
  }

  // Only return a cell to FOG_EXPLORED once FOG_LINGER_SECONDS (1.0s) has elapsed since last observation
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] === FOG_VISIBLE && nowTime - seen[i] >= FOG_LINGER_SECONDS) {
      cells[i] = FOG_EXPLORED;
    }
  }
}

export function getFogAt(fog: FogGrid, wx: number, wy: number): number {
  const c = Math.max(0, Math.min(fog.cols - 1, Math.floor((wx / WORLD_WIDTH) * fog.cols)));
  const r = Math.max(0, Math.min(fog.rows - 1, Math.floor((wy / WORLD_HEIGHT) * fog.rows)));
  return fog.cells[r * fog.cols + c];
}

export function isPointVisible(fog: FogGrid, wx: number, wy: number): boolean {
  return getFogAt(fog, wx, wy) === FOG_VISIBLE;
}

export function isPointExplored(fog: FogGrid, wx: number, wy: number): boolean {
  return getFogAt(fog, wx, wy) >= FOG_EXPLORED;
}

export interface FogMemoryEntry {
  id: number;
  entityType: 'resource' | 'building';
  kind: string;
  faction?: FactionId;
  x: number;
  y: number;
  radius: number;
  seed?: number;
  amount?: number;
  maxAmount?: number;
  hp?: number;
  maxHp?: number;
  complete?: boolean;
  buildProgress?: number;
  turretAngle?: number;
}

export type FogMemory = Map<number, FogMemoryEntry>;

export function updateFogMemory(
  memory: FogMemory,
  fog: FogGrid,
  state: GameState,
  playerFaction: FactionId
): void {
  // Snapshot every resource currently inside active vision
  for (const r of state.resources) {
    if (isPointVisible(fog, r.x, r.y)) {
      memory.set(r.id, {
        id: r.id,
        entityType: 'resource',
        kind: r.kind,
        x: r.x,
        y: r.y,
        radius: r.radius,
        seed: r.seed,
        amount: r.amount,
        maxAmount: r.maxAmount,
      });
    }
  }

  // Snapshot every enemy building currently inside active vision
  const liveEnemyBuildingIds = new Set<number>();
  for (const b of state.buildings) {
    if (b.faction === playerFaction) continue;
    liveEnemyBuildingIds.add(b.id);
    if (isPointVisible(fog, b.x, b.y)) {
      memory.set(b.id, {
        id: b.id,
        entityType: 'building',
        kind: b.kind,
        faction: b.faction,
        x: b.x,
        y: b.y,
        radius: BUILDING_SPECS[b.kind].radius,
        hp: b.hp,
        maxHp: b.maxHp,
        complete: b.complete,
        buildProgress: b.buildProgress,
        turretAngle: b.turretAngle,
      });
    }
  }

  // If a remembered enemy building location is currently visible and it's gone, clear it
  for (const [id, entry] of memory.entries()) {
    if (
      entry.entityType === 'building' &&
      !liveEnemyBuildingIds.has(id) &&
      isPointVisible(fog, entry.x, entry.y)
    ) {
      memory.delete(id);
    }
  }
}
