import { CliffWall, ElevationLevel, ElevationPlateau, RampDefinition } from './types';

export interface ObstacleLike {
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  propKind?: 'mesa' | 'peak' | 'boulderPile';
}

export interface ElevationStateLike {
  elevations?: ReadonlyArray<ElevationPlateau>;
  ramps?: ReadonlyArray<RampDefinition>;
  cliffWalls?: ReadonlyArray<CliffWall>;
  obstacles?: ReadonlyArray<ObstacleLike>;
}

export function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { cx: number; cy: number; dist: number } {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len2)) : 0;
  const cx = x1 + t * vx;
  const cy = y1 + t * vy;
  return { cx, cy, dist: Math.hypot(px - cx, py - cy) };
}

/**
 * Signed distance to a rounded rectangle plateau:
 * negative inside, 0 on boundary, positive outside.
 */
export function sdRoundedRect(
  px: number,
  py: number,
  rect: ElevationPlateau
): number {
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;
  const r = Math.min(rect.cornerRadius, rect.w * 0.5, rect.h * 0.5);
  const qx = Math.abs(px - cx) - (rect.w * 0.5 - r);
  const qy = Math.abs(py - cy) - (rect.h * 0.5 - r);
  const outX = Math.max(qx, 0);
  const outY = Math.max(qy, 0);
  return Math.hypot(outX, outY) + Math.min(Math.max(qx, qy), 0) - r;
}

export function isPointInPlateau(
  px: number,
  py: number,
  rect: ElevationPlateau,
  pad = 0
): boolean {
  return sdRoundedRect(px, py, rect) <= pad;
}

/** Returns 1 if point sits on any high-ground plateau, else 0. */
export function getElevationAt(
  state: ElevationStateLike,
  px: number,
  py: number
): ElevationLevel {
  const plateaus = state.elevations;
  if (!plateaus || plateaus.length === 0) return 0;
  for (let i = 0; i < plateaus.length; i++) {
    if (sdRoundedRect(px, py, plateaus[i]) <= 0) {
      return plateaus[i].elevation;
    }
  }
  return 0;
}

/** True if point sits inside a ramp's rotated driveable corridor. */
export function isPointOnRamp(
  state: ElevationStateLike,
  px: number,
  py: number,
  pad = 0
): boolean {
  const ramps = state.ramps;
  if (!ramps || ramps.length === 0) return false;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const cos = Math.cos(r.angle);
    const sin = Math.sin(r.angle);
    const dx = px - r.x;
    const dy = py - r.y;
    const along = dx * cos + dy * sin;
    const across = -dx * sin + dy * cos;
    if (
      Math.abs(along) <= r.length * 0.5 + pad &&
      Math.abs(across) <= r.width * 0.5 + pad
    ) {
      return true;
    }
  }
  return false;
}

/** Returns the ramp definition containing (px, py) within `pad`, or null. */
export function findContainingRamp(
  state: ElevationStateLike,
  px: number,
  py: number,
  pad = 0
): RampDefinition | null {
  const ramps = state.ramps;
  if (!ramps || ramps.length === 0) return null;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const cos = Math.cos(r.angle);
    const sin = Math.sin(r.angle);
    const dx = px - r.x;
    const dy = py - r.y;
    const along = dx * cos + dy * sin;
    const across = -dx * sin + dy * cos;
    if (
      Math.abs(along) <= r.length * 0.5 + pad &&
      Math.abs(across) <= r.width * 0.5 + pad
    ) {
      return r;
    }
  }
  return null;
}

/** Projects a world point onto a ramp's centerline (across = 0), clamped inside length. */
export function projectOntoRampCenterline(
  ramp: RampDefinition,
  px: number,
  py: number,
  lengthPad = -10
): { x: number; y: number; along: number; across: number } {
  const cos = Math.cos(ramp.angle);
  const sin = Math.sin(ramp.angle);
  const dx = px - ramp.x;
  const dy = py - ramp.y;
  const rawAlong = dx * cos + dy * sin;
  const across = -dx * sin + dy * cos;
  const maxAlong = Math.max(0, ramp.length * 0.5 + lengthPad);
  const along = Math.max(-maxAlong, Math.min(maxAlong, rawAlong));
  return {
    x: ramp.x + cos * along,
    y: ramp.y + sin * along,
    along,
    across,
  };
}

/** True if point sits inside a ramp's safe center corridor (away from its outer side cheeks). */
export function isPointInRampInterior(
  state: ElevationStateLike,
  px: number,
  py: number,
  sideMargin = 14
): boolean {
  const ramps = state.ramps;
  if (!ramps || ramps.length === 0) return false;
  for (let i = 0; i < ramps.length; i++) {
    const r = ramps[i];
    const cos = Math.cos(r.angle);
    const sin = Math.sin(r.angle);
    const dx = px - r.x;
    const dy = py - r.y;
    const along = dx * cos + dy * sin;
    const across = -dx * sin + dy * cos;
    const halfW = r.width * 0.5;
    const effectiveMargin = Math.min(Math.max(0, halfW - 10), sideMargin);
    const halfSafeW = Math.max(8, halfW - effectiveMargin);
    if (
      Math.abs(along) <= r.length * 0.5 + 8 &&
      Math.abs(across) <= halfSafeW
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Computes lateral pull toward a ramp's centerline when a unit is near its outer side cheeks.
 * Returns null if the unit is not on a ramp or is already well-centered.
 */
export function getRampCenteringPush(
  state: ElevationStateLike,
  px: number,
  py: number,
  unitRadius: number
): { nx: number; ny: number; strength: number } | null {
  const ramp = findContainingRamp(state, px, py, 0);
  if (!ramp) return null;
  const cos = Math.cos(ramp.angle);
  const sin = Math.sin(ramp.angle);
  const dx = px - ramp.x;
  const dy = py - ramp.y;
  const along = dx * cos + dy * sin;
  // Do not magnetize units walking across the flat apron at the top/bottom mouths of the ramp
  if (Math.abs(along) > ramp.length * 0.5 - 12) return null;
  const across = -dx * sin + dy * cos;
  const safeHalf = Math.max(10, ramp.width * 0.5 - Math.max(20, unitRadius * 1.3));
  const absAcross = Math.abs(across);
  if (absAcross <= safeHalf * 0.35) return null;
  const sign = across > 0 ? -1 : 1; // push back toward across = 0
  // Perpendicular axis (+sin, -cos) points opposite to `across` direction (-sin, +cos)
  const nx = -sin * sign;
  const ny = cos * sign;
  const strength = Math.min(1.25, (absAcross - safeHalf * 0.35) / Math.max(12, safeHalf * 0.65));
  return { nx, ny, strength };
}

/** True if point lies inside or within `pad` pixels of any impassable cliff wall. */
export function isPointInCliffWall(
  state: ElevationStateLike,
  px: number,
  py: number,
  pad = 0
): boolean {
  const walls = state.cliffWalls;
  if (!walls || walls.length === 0) return false;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const d = distToSegment(px, py, w.x1, w.y1, w.x2, w.y2).dist;
    if (d <= w.thickness * 0.5 + pad) return true;
  }
  return false;
}

/** Returns nearest cliff wall repulsion info when inside `thickness/2 + pad`. */
export function getCliffWallPush(
  state: ElevationStateLike,
  px: number,
  py: number,
  pad = 0
): { nx: number; ny: number; overlap: number } | null {
  const walls = state.cliffWalls;
  if (!walls || walls.length === 0) return null;
  let bestOverlap = 0;
  let bestNx = 0;
  let bestNy = 0;
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    const res = distToSegment(px, py, w.x1, w.y1, w.x2, w.y2);
    const minDist = w.thickness * 0.5 + pad;
    if (res.dist < minDist) {
      const overlap = minDist - res.dist;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        if (res.dist > 0.001) {
          bestNx = (px - res.cx) / res.dist;
          bestNy = (py - res.cy) / res.dist;
        } else {
          // Perpendicular normal to the wall segment
          const dx = w.x2 - w.x1;
          const dy = w.y2 - w.y1;
          const len = Math.hypot(dx, dy) || 1;
          bestNx = -dy / len;
          bestNy = dx / len;
        }
      }
    }
  }
  if (bestOverlap > 0) return { nx: bestNx, ny: bestNy, overlap: bestOverlap };
  return null;
}

/**
 * Returns whether a ground unit is allowed to step from (x1, y1) to (x2, y2).
 * Ground units may only transition between elevation 0 and 1 through a ramp.
 */
export function isElevationTransitionAllowed(
  state: ElevationStateLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rampPad = 4
): boolean {
  const plateaus = state.elevations;
  if (!plateaus || plateaus.length === 0) return true;
  const e1 = getElevationAt(state, x1, y1);
  const e2 = getElevationAt(state, x2, y2);
  if (e1 === e2) return true;
  return (
    isPointOnRamp(state, x1, y1, rampPad) ||
    isPointOnRamp(state, x2, y2, rampPad) ||
    isPointOnRamp(state, (x1 + x2) * 0.5, (y1 + y2) * 0.5, rampPad)
  );
}

/**
 * Checks whether a ground unit standing at (x, y) is near a cliff edge outside any ramp.
 * Used by pathing & steering so ground units don't clip partway into a cliff wall drop-off.
 */
export function isPointNearCliffEdge(
  state: ElevationStateLike,
  px: number,
  py: number,
  clearance: number
): boolean {
  const plateaus = state.elevations;
  if (!plateaus || plateaus.length === 0 || clearance <= 0) return false;
  if (isPointInRampInterior(state, px, py, Math.max(14, clearance * 0.65))) return false;
  for (let i = 0; i < plateaus.length; i++) {
    const sd = sdRoundedRect(px, py, plateaus[i]);
    if (Math.abs(sd) < clearance) return true;
  }
  return false;
}

/**
 * Validates that a circular building footprint lies completely on one elevation,
 * is not inside any cliff wall, and is not blocking any ramp.
 */
export function isFootprintElevationValid(
  state: ElevationStateLike,
  cx: number,
  cy: number,
  radius: number
): boolean {
  // Block cliff walls
  if (isPointInCliffWall(state, cx, cy, radius + 8)) return false;
  // Block ramps (keep ramps always clear for traffic)
  if (isPointOnRamp(state, cx, cy, radius + 8)) return false;

  const plateaus = state.elevations;
  if (!plateaus || plateaus.length === 0) return true;

  // Entire building footprint + small cliff-lip margin must lie cleanly on either
  // inside one plateau or fully outside all plateaus (never straddling a cliff edge).
  const margin = radius + 8;
  for (let i = 0; i < plateaus.length; i++) {
    const sd = sdRoundedRect(cx, cy, plateaus[i]);
    if (Math.abs(sd) < margin) {
      return false;
    }
  }
  return true;
}

/** Mirrors a point into all 4 symmetric quadrants around (w/2, h/2). */
export function mirrorQuadPoint(
  x: number,
  y: number,
  w: number,
  h: number
): Array<{ x: number; y: number; signX: 1 | -1; signY: 1 | -1 }> {
  return [
    { x, y, signX: 1, signY: 1 },
    { x: w - x, y, signX: -1, signY: 1 },
    { x: w - x, y: h - y, signX: -1, signY: -1 },
    { x, y: h - y, signX: 1, signY: -1 },
  ];
}

/**
 * Exact segment-vs-circle intersection parameter range [tEnter, tExit] on t in [0, 1].
 * Returns null if the segment misses the circle.
 */
function segmentUnitCircleHit(
  ax: number,
  ay: number,
  bx: number,
  by: number
): { tEnter: number; tExit: number } | null {
  const dx = bx - ax;
  const dy = by - ay;
  const a = dx * dx + dy * dy;
  if (a < 1e-6) {
    return ax * ax + ay * ay <= 1 ? { tEnter: 0, tExit: 0 } : null;
  }
  const b = 2 * (ax * dx + ay * dy);
  const c = ax * ax + ay * ay - 1;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const t0 = (-b - s) / (2 * a);
  const t1 = (-b + s) / (2 * a);
  if (t1 < 0 || t0 > 1) return null;
  return { tEnter: Math.max(0, t0), tExit: Math.min(1, t1) };
}

/** Returns true if a segment (x1,y1)->(x2,y2) enters an obstacle's blocking core and continues past its far side. */
function doesObstacleBlockRay(
  obs: ObstacleLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): boolean {
  const rx = obs.rx * 0.86;
  const ry = obs.ry * 0.86;
  if (rx <= 1 || ry <= 1) return false;
  const cos = Math.cos(-obs.angle);
  const sin = Math.sin(-obs.angle);

  const d1x = x1 - obs.x;
  const d1y = y1 - obs.y;
  const d2x = x2 - obs.x;
  const d2y = y2 - obs.y;

  const ax = (d1x * cos - d1y * sin) / rx;
  const ay = (d1x * sin + d1y * cos) / ry;
  const bx = (d2x * cos - d2y * sin) / rx;
  const by = (d2x * sin + d2y * cos) / ry;

  const hit = segmentUnitCircleHit(ax, ay, bx, by);
  if (!hit) return false;
  // Viewer sees the obstacle's near rock face & rim; only block points strictly behind/deep through it
  const targetInsideDeep = bx * bx + by * by < 0.42;
  if (targetInsideDeep) return true;
  if (hit.tExit < 0.99 && hit.tEnter > 0.01) return true;
  // Even if viewer stands right beside the rock, block rays traveling far across to the opposite side
  if (hit.tEnter <= 0.01 && hit.tExit < 0.94) return true;
  return false;
}

/** Returns true if a cliff wall segment blocks line of sight between viewer (x1,y1) and target (x2,y2). */
function doesCliffWallBlockRay(
  w: CliffWall,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segDist: number
): boolean {
  const coreRadius = w.thickness * 0.34;
  // Quick AABB rejection
  const pad = coreRadius + 4;
  const minWx = Math.min(w.x1, w.x2) - pad;
  const maxWx = Math.max(w.x1, w.x2) + pad;
  const minWy = Math.min(w.y1, w.y2) - pad;
  const maxWy = Math.max(w.y1, w.y2) + pad;
  if (Math.max(x1, x2) < minWx || Math.min(x1, x2) > maxWx || Math.max(y1, y2) < minWy || Math.min(y1, y2) > maxWy) {
    return false;
  }

  // Step along ray inside the wall's bbox using coarse-to-fine checks; fast and guarantees wall face stays visible
  const steps = Math.max(3, Math.ceil(segDist / 16));
  let enteredAt = -1;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    const d = distToSegment(px, py, w.x1, w.y1, w.x2, w.y2).dist;
    if (d <= coreRadius) {
      if (enteredAt < 0) enteredAt = t;
    } else if (enteredAt >= 0) {
      // Ray passed THROUGH the cliff wall core and emerged on the far side -> blocked!
      return true;
    }
  }
  // If target itself sits deep past the near face of the wall, block it so only the front lip shows
  if (enteredAt >= 0) {
    const dEnter = (1 - enteredAt) * segDist;
    if (dEnter > Math.min(w.thickness * 0.42, 24)) {
      return true;
    }
  }
  return false;
}

/**
 * Shared obstruction-aware Line-of-Sight check used by fog of war, AI perception, and combat.
 * - Flying viewers bypass all cliffs, ridges, peaks, mesas, and boulder piles.
 * - Ground viewers standing next to a cliff wall/ridge/boulder see the front face & narrow top lip, never beyond.
 * - High-ground viewers (elevation >= 1) see cleanly down onto low ground (elevation 0) and across same-height ground.
 * - Low-ground viewers (elevation === 0) cannot see deep onto or over a high-ground plateau (only ~22px lip).
 */
export function hasLineOfSight(
  state: ElevationStateLike,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  isFlying = false
): boolean {
  if (isFlying) return true;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const segDist = Math.hypot(dx, dy);
  if (segDist < 12) return true;

  // 1. Tall impassable cliff walls block ALL ground units regardless of elevation
  const walls = state.cliffWalls;
  if (walls && walls.length > 0) {
    for (let i = 0; i < walls.length; i++) {
      if (doesCliffWallBlockRay(walls[i], x1, y1, x2, y2, segDist)) {
        return false;
      }
    }
  }

  // 2. Large impassable boulder piles, pointed peaks, and stepped rocky outcrops block LoS around & through them
  const obstacles = state.obstacles;
  if (obstacles && obstacles.length > 0) {
    for (let i = 0; i < obstacles.length; i++) {
      if (doesObstacleBlockRay(obstacles[i], x1, y1, x2, y2)) {
        return false;
      }
    }
  }

  // 3. High-ground plateaus block low-ground viewers looking up onto / across the plateau
  const plateaus = state.elevations;
  if (plateaus && plateaus.length > 0) {
    const viewerElev = getElevationAt(state, x1, y1);
    if (viewerElev === 0) {
      const lipAllowance = 22;
      // Direct check on target point first (fastest rejection)
      for (let i = 0; i < plateaus.length; i++) {
        if (sdRoundedRect(x2, y2, plateaus[i]) < -lipAllowance) {
          return false;
        }
      }
      // Sample intermediate points so low-ground units cannot see across the far side of a plateau
      const steps = Math.max(2, Math.ceil(segDist / 24));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const px = x1 + dx * t;
        const py = y1 + dy * t;
        for (let i = 0; i < plateaus.length; i++) {
          if (sdRoundedRect(px, py, plateaus[i]) < -lipAllowance) {
            return false;
          }
        }
      }
    }
  }

  return true;
}

