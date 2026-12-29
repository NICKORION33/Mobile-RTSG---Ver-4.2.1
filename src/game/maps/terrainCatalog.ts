/**
 * Reusable categorized terrain tileset, rock formation, ground cover, and flora catalog.
 * Designed so both map renderers and a future standalone map builder UI can browse,
 * filter, stamp, and combine terrain elements consistently across maps.
 */

export type TerrainAssetCategory =
  | 'groundCover'
  | 'naturalRamp'
  | 'raisedPeak'
  | 'raisedMesa'
  | 'boulderPile'
  | 'grassTuft'
  | 'wildflower'
  | 'mossLedge';

export type TerrainBloomStage = 'bud' | 'halfBloom' | 'fullBloom';

export type TerrainBiomeTag = 'highland' | 'desert' | 'alpine' | 'riparian';

export type TerrainCatalogSpriteKey =
  | 'terrainPeakRidge'
  | 'terrainMesaMoss'
  | 'terrainBoulderPile'
  | 'terrainGrassTall'
  | 'terrainWildflowers'
  | 'terrainShrubMoss';

export interface TerrainCatalogEntry {
  id: string;
  label: string;
  category: TerrainAssetCategory;
  biomes: ReadonlyArray<TerrainBiomeTag>;
  spriteKey?: TerrainCatalogSpriteKey;
  /** True when the placed element blocks ground unit pathing & building placement. */
  blocksPathing: boolean;
  /** True when the placed element blocks direct ground line-of-sight. */
  blocksLineOfSight: boolean;
  /** True when buildings or flying transports can NEVER land/build on top of it. */
  unbuildable: boolean;
  /** Recommended base visual scale multiplier when stamped into world space. */
  defaultScale: number;
  /** Optional variation parameters for procedural layering / tint modulation. */
  variants: ReadonlyArray<{
    id: string;
    label: string;
    scaleRange: readonly [number, number];
    rotationRange: readonly [number, number];
    colorAccent?: string;
    bloomStage?: TerrainBloomStage;
    heightLevel?: 'low' | 'medium' | 'tall';
  }>;
}

export const TERRAIN_CATEGORY_LABELS: Record<TerrainAssetCategory, string> = {
  groundCover: 'Ground Coverings',
  naturalRamp: 'Natural Ramps',
  raisedPeak: 'Raised Peaks',
  raisedMesa: 'Stepped Rock Outcrops',
  boulderPile: 'Boulder Piles',
  grassTuft: 'Grass & Meadow Cover',
  wildflower: 'Flowering Plants',
  mossLedge: 'Moss & Ledge Plants',
};

export const TERRAIN_CATALOG: ReadonlyArray<TerrainCatalogEntry> = [
  {
    id: 'ground_highland_turf',
    label: 'Highland Mixed Turf',
    category: 'groundCover',
    biomes: ['highland', 'alpine'],
    blocksPathing: false,
    blocksLineOfSight: false,
    unbuildable: false,
    defaultScale: 1,
    variants: [
      { id: 'loam_short', label: 'Short Mossy Loam', scaleRange: [0.8, 1.3], rotationRange: [0, Math.PI * 2], colorAccent: '#56643a', heightLevel: 'low' },
      { id: 'meadow_mid', label: 'Olive Meadow Patch', scaleRange: [0.9, 1.4], rotationRange: [0, Math.PI * 2], colorAccent: '#687440', heightLevel: 'medium' },
      { id: 'highland_soil', label: 'Warm Highland Soil', scaleRange: [0.9, 1.5], rotationRange: [0, Math.PI * 2], colorAccent: '#7a684a', heightLevel: 'low' },
    ],
  },
  {
    id: 'ramp_earthen_rock',
    label: 'Natural Eroded Ramp',
    category: 'naturalRamp',
    biomes: ['highland', 'desert', 'alpine'],
    blocksPathing: false,
    blocksLineOfSight: false,
    unbuildable: true,
    defaultScale: 1,
    variants: [
      { id: 'worn_soil', label: 'Worn Soil & Shale', scaleRange: [1, 1], rotationRange: [0, Math.PI * 2], colorAccent: '#7d694c' },
      { id: 'mossy_cheek', label: 'Moss-Flanked Rock Pass', scaleRange: [1, 1], rotationRange: [0, Math.PI * 2], colorAccent: '#616748' },
    ],
  },
  {
    id: 'peak_craggy_ridge',
    label: 'Pointed Highland Peak',
    category: 'raisedPeak',
    biomes: ['highland', 'alpine'],
    spriteKey: 'terrainPeakRidge',
    blocksPathing: true,
    blocksLineOfSight: true,
    unbuildable: true,
    defaultScale: 1.08,
    variants: [
      { id: 'spire_nw', label: 'Sharp Granite Spire', scaleRange: [0.92, 1.18], rotationRange: [-0.4, 0.4], heightLevel: 'tall' },
      { id: 'twin_ridge', label: 'Mossy Twin Ridge Peak', scaleRange: [0.96, 1.24], rotationRange: [-0.6, 0.6], heightLevel: 'tall' },
      { id: 'crag_outcrop', label: 'Weathered Crag Horn', scaleRange: [0.85, 1.1], rotationRange: [-0.5, 0.5], heightLevel: 'medium' },
    ],
  },
  {
    id: 'mesa_moss_terrace',
    label: 'Stepped Mossy Outcrop',
    category: 'raisedMesa',
    biomes: ['highland', 'alpine'],
    spriteKey: 'terrainMesaMoss',
    blocksPathing: true,
    blocksLineOfSight: true,
    unbuildable: true,
    defaultScale: 1.06,
    variants: [
      { id: 'low_step', label: 'Low Stepped Terrace', scaleRange: [0.88, 1.14], rotationRange: [0, Math.PI * 2], heightLevel: 'low' },
      { id: 'mid_ledge', label: 'Moss-Draped Shelf', scaleRange: [0.96, 1.2], rotationRange: [0, Math.PI * 2], heightLevel: 'medium' },
      { id: 'split_table', label: 'Fractured Stone Table', scaleRange: [0.92, 1.16], rotationRange: [0, Math.PI * 2], heightLevel: 'medium' },
    ],
  },
  {
    id: 'boulder_pile_cluster',
    label: 'Impassable Boulder Pile',
    category: 'boulderPile',
    biomes: ['highland', 'desert', 'alpine', 'riparian'],
    spriteKey: 'terrainBoulderPile',
    blocksPathing: true,
    blocksLineOfSight: true,
    unbuildable: true,
    defaultScale: 1.04,
    variants: [
      { id: 'granite_heap', label: 'Heavy Granite Mound', scaleRange: [0.88, 1.16], rotationRange: [0, Math.PI * 2], heightLevel: 'medium' },
      { id: 'lichen_stack', label: 'Lichen-Crusted Stack', scaleRange: [0.92, 1.18], rotationRange: [0, Math.PI * 2], heightLevel: 'medium' },
      { id: 'scree_mound', label: 'Weathered Scree Cluster', scaleRange: [0.82, 1.08], rotationRange: [0, Math.PI * 2], heightLevel: 'low' },
    ],
  },
  {
    id: 'grass_mixed_highland',
    label: 'Mixed-Height Highland Grass',
    category: 'grassTuft',
    biomes: ['highland', 'riparian', 'alpine'],
    spriteKey: 'terrainGrassTall',
    blocksPathing: false,
    blocksLineOfSight: false,
    unbuildable: false,
    defaultScale: 1,
    variants: [
      { id: 'short_tuft', label: 'Short Meadow Turf', scaleRange: [0.34, 0.52], rotationRange: [0, Math.PI * 2], colorAccent: '#567238', heightLevel: 'low' },
      { id: 'mid_clump', label: 'Thick Olive Grass Clump', scaleRange: [0.54, 0.78], rotationRange: [0, Math.PI * 2], colorAccent: '#6a7c3a', heightLevel: 'medium' },
      { id: 'tall_plume', label: 'Tall Wild Seed Plumes', scaleRange: [0.76, 1.08], rotationRange: [0, Math.PI * 2], colorAccent: '#7f8944', heightLevel: 'tall' },
    ],
  },
  {
    id: 'wildflower_highland_mix',
    label: 'Highland Wildflower Cluster',
    category: 'wildflower',
    biomes: ['highland', 'riparian'],
    spriteKey: 'terrainWildflowers',
    blocksPathing: false,
    blocksLineOfSight: false,
    unbuildable: false,
    defaultScale: 1,
    variants: [
      { id: 'buttercup_bud', label: 'Golden Buttercups (Buds)', scaleRange: [0.22, 0.34], rotationRange: [0, Math.PI * 2], colorAccent: '#f5d04c', bloomStage: 'bud' },
      { id: 'forgetmenot_half', label: 'Sky Blue Forget-Me-Nots (Half)', scaleRange: [0.24, 0.38], rotationRange: [0, Math.PI * 2], colorAccent: '#68b0f8', bloomStage: 'halfBloom' },
      { id: 'lupine_full', label: 'Violet Alpine Lupine (Full)', scaleRange: [0.3, 0.46], rotationRange: [0, Math.PI * 2], colorAccent: '#a78bfa', bloomStage: 'fullBloom' },
      { id: 'poppy_full', label: 'Coral Alpine Poppies (Full)', scaleRange: [0.28, 0.44], rotationRange: [0, Math.PI * 2], colorAccent: '#fb7185', bloomStage: 'fullBloom' },
      { id: 'starflower_half', label: 'White Star Blossoms (Half)', scaleRange: [0.22, 0.36], rotationRange: [0, Math.PI * 2], colorAccent: '#f1f5f9', bloomStage: 'halfBloom' },
    ],
  },
  {
    id: 'moss_ledge_fern',
    label: 'Hardy Moss & Ledge Fern',
    category: 'mossLedge',
    biomes: ['highland', 'alpine', 'riparian'],
    spriteKey: 'terrainShrubMoss',
    blocksPathing: false,
    blocksLineOfSight: false,
    unbuildable: false,
    defaultScale: 1,
    variants: [
      { id: 'cliff_moss', label: 'Creeping Cliff Moss', scaleRange: [0.24, 0.42], rotationRange: [0, Math.PI * 2], colorAccent: '#3f5f32' },
      { id: 'ledge_fern', label: 'Ledge Fern Cushion', scaleRange: [0.28, 0.46], rotationRange: [0, Math.PI * 2], colorAccent: '#4f7339' },
    ],
  },
];

export function getTerrainCatalogByCategory(
  category: TerrainAssetCategory
): TerrainCatalogEntry[] {
  return TERRAIN_CATALOG.filter((entry) => entry.category === category);
}

export function getTerrainCatalogForBiome(
  biome: TerrainBiomeTag
): TerrainCatalogEntry[] {
  return TERRAIN_CATALOG.filter((entry) => entry.biomes.includes(biome));
}

export function getTerrainCatalogEntry(id: string): TerrainCatalogEntry | undefined {
  return TERRAIN_CATALOG.find((entry) => entry.id === id);
}

export function getObstaclePropKind(
  propKind?: 'mesa' | 'peak' | 'boulderPile'
): 'mesa' | 'peak' | 'boulderPile' {
  return propKind ?? 'mesa';
}
