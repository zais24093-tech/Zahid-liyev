import { MapId, SurfaceType } from './types';

export const WORLD_PLAYABLE_RADIUS = 96;
export const WORLD_TERRAIN_SIZE = 320;
export const OPEN_WORLD_PLAYABLE_RADIUS = 430;
export const OPEN_WORLD_TERRAIN_SIZE = 960;
export const OPEN_WORLD_WATER_LEVEL = -0.35;
export const LAKE_RADIUS_X = 44;
export const LAKE_RADIUS_Z = 33;
export const ICE_LEVEL = 0.0;
export const STREAM_WATER_LEVEL = -0.14;
export const OASIS_LEVEL = -0.12;
export const OASIS_RADIUS_X = 16;
export const OASIS_RADIUS_Z = 12;

export type OpenWorldBiome = 'snow' | 'desert' | 'forest' | 'volcano' | 'coast' | 'mesa';

export function getPlayableRadius(mapId: MapId): number {
  return mapId === 'open_world' ? OPEN_WORLD_PLAYABLE_RADIUS : WORLD_PLAYABLE_RADIUS;
}

/** Smoothstep helper */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic trigonometric pseudo-noise (fast, zero-alloc, pure) */
function ridgeNoise(x: number, z: number): number {
  const n1 = Math.sin(x * 0.045 + 1.2) * Math.cos(z * 0.042 - 0.7);
  const n2 = Math.sin(x * 0.092 - z * 0.068 + 2.4) * 0.5;
  const n3 = Math.cos(x * 0.16 + z * 0.13 - 0.3) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

/** Normalized distance from the center of the elliptical frozen lake */
export function lakeEllipseDist(x: number, z: number): number {
  // Subtle organic shoreline wobble
  const angle = Math.atan2(z, x);
  const wobble =
    1 +
    Math.sin(angle * 3 + 0.5) * 0.06 +
    Math.cos(angle * 2 - 1.1) * 0.05 +
    Math.sin(angle * 5 + 2.0) * 0.025;
  const nx = x / (LAKE_RADIUS_X * wobble);
  const nz = z / (LAKE_RADIUS_Z * wobble);
  return Math.sqrt(nx * nx + nz * nz);
}

/** Distance to the winding forest mud trail (north-west valley) */
export function forestTrailDist(x: number, z: number): number {
  // Trail curve defined roughly from (-36, 12) -> (-62, -12) -> (-56, -34) -> (-38, -50) -> (-16, -54) -> (4, -42)
  const pts: [number, number][] = [
    [-34, 14],
    [-50, 4],
    [-62, -12],
    [-56, -34],
    [-38, -50],
    [-16, -54],
    [4, -42],
  ];
  let minD = 999;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < minD) minD = d;
  }
  return minD;
}

/** Distance to the icy rocky stream winding beside the forest trail */
export function streamDist(x: number, z: number): number {
  const pts: [number, number][] = [
    [-46, 22],
    [-62, 8],
    [-73, -10],
    [-67, -36],
    [-48, -58],
    [-22, -64],
    [-2, -52],
  ];
  let minD = 999;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < minD) minD = d;
  }
  return minD;
}

/** Distance to the mountain ridge trail (east / north-east) */
export function mountainTrailDist(x: number, z: number): number {
  const pts: [number, number][] = [
    [40, 16],
    [56, 32],
    [70, 16],
    [74, -8],
    [64, -34],
    [44, -52],
    [24, -38],
  ];
  let minD = 999;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    const px = ax + t * dx;
    const pz = az + t * dz;
    const d = Math.hypot(x - px, z - pz);
    if (d < minD) minD = d;
  }
  return minD;
}

/** Returns terrain base height in meters (before ice plane clamp) */
export function terrainRawHeightAt(x: number, z: number): number {
  const lakeD = lakeEllipseDist(x, z);
  const r = Math.hypot(x, z);

  // Flat-ish sunken lakebed underneath ice sheet
  if (lakeD < 0.88) {
    return -0.55;
  }

  // Smooth bank rise from lake edge into snowy valley
  const bankFactor = smoothstep(0.88, 1.24, lakeD);

  // Gentle rolling snowy terrain around the lake
  const baseNoise = ridgeNoise(x, z);
  const gentleHills = (baseNoise * 0.5 + 0.5) * 4.8 + 0.9;

  // Dramatic playable mountain ridge on the east / north-east side (Screenshot 3 style)
  const ridgeDx = x - 68;
  const ridgeDz = z + 4;
  const ridgeBand = Math.exp(-(ridgeDx * ridgeDx) / (2 * 24 * 24) - (ridgeDz * ridgeDz) / (2 * 52 * 52));
  const ridgeCrest = ridgeBand * (10.5 + Math.sin(z * 0.08) * 2.2);

  // Slight north-west valley bump for scenic forest depth
  const nwBump = Math.exp(-((x + 58) ** 2 + (z + 24) ** 2) / (2 * 40 * 40)) * 2.4;

  // Towering outer alpine peak ring surrounding the valley (natural perimeter)
  const outerFactor = smoothstep(WORLD_PLAYABLE_RADIUS - 6, WORLD_PLAYABLE_RADIUS + 58, r);
  const angle = Math.atan2(z, x);
  const peakShape =
    0.55 +
    0.25 * Math.sin(angle * 7 + 0.8) +
    0.2 * Math.cos(angle * 11 - 1.4) +
    0.15 * Math.sin(angle * 5 + 2.5);
  const outerMountains = outerFactor * (22 + 34 * peakShape + (baseNoise * 0.5 + 0.5) * 14);

  let h = bankFactor * (gentleHills + ridgeCrest + nwBump) + outerMountains;

  // Carve smooth drivable forest trail roadbed
  const trailD = forestTrailDist(x, z);
  if (trailD < 8.5) {
    const roadFlatten = 1 - smoothstep(3.5, 8.5, trailD);
    const targetH = 1.6 + Math.sin(z * 0.06) * 0.65;
    h = h * (1 - roadFlatten * 0.72) + targetH * (roadFlatten * 0.72);
  }

  // Carve shallow rocky icy stream next to forest trail
  const sDist = streamDist(x, z);
  if (sDist < 6.2 && r < WORLD_PLAYABLE_RADIUS - 6) {
    const carve = 1 - smoothstep(1.8, 6.2, sDist);
    h -= carve * 1.95;
  }

  // Smooth playable mountain ridge path so players can crest it cleanly
  const mTrailD = mountainTrailDist(x, z);
  if (mTrailD < 8.5) {
    const ridgeFlatten = 1 - smoothstep(3.2, 8.5, mTrailD);
    const ridgeTarget = 1.8 + Math.max(0, (x - 42) * 0.24) + Math.sin(z * 0.07) * 1.4;
    h = h * (1 - ridgeFlatten * 0.52) + ridgeTarget * (ridgeFlatten * 0.52);
  }

  return h;
}

/** Playable surface height (including flat frozen lake sheet, desert oasis, or 6x6 open world) */
export function groundHeightAt(x: number, z: number, mapId: MapId = 'snow'): number {
  if (mapId === 'open_world') {
    const raw = openWorldRawHeightAt(x, z);
    // Keep city streets and plazas crisp and flat at y=0, off-road park sculpted, bay water slightly below
    if (z > 304) return Math.min(raw, -0.55);
    return Math.max(raw, -0.55);
  }
  if (mapId === 'desert') {
    const raw = desertRawHeightAt(x, z);
    const oD = oasisEllipseDist(x, z);
    if (oD < 0.92 && raw < OASIS_LEVEL) {
      return OASIS_LEVEL - 0.16;
    }
    return Math.max(raw, -0.45);
  }
  const lakeD = lakeEllipseDist(x, z);
  const raw = terrainRawHeightAt(x, z);
  if (lakeD <= 1.04 && raw < ICE_LEVEL) {
    return ICE_LEVEL;
  }
  return Math.max(raw, -0.38);
}

/** Normalized distance from the center of the desert oasis pool */
export function oasisEllipseDist(x: number, z: number): number {
  const angle = Math.atan2(z, x);
  const wobble = 1 + Math.sin(angle * 3 + 0.9) * 0.08 + Math.cos(angle * 2 - 0.4) * 0.06;
  const nx = (x - 4) / (OASIS_RADIUS_X * wobble);
  const nz = (z - 2) / (OASIS_RADIUS_Z * wobble);
  return Math.sqrt(nx * nx + nz * nz);
}

function polylineDist(x: number, z: number, pts: [number, number][]): number {
  let minD = 999;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
    const d = Math.hypot(x - (ax + t * dx), z - (az + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

/** Distance to main desert rally loop */
export function desertTrackDist(x: number, z: number): number {
  return polylineDist(x, z, [
    [-6, -30],
    [26, -28],
    [54, -10],
    [50, 26],
    [14, 42],
    [-26, 36],
    [-54, 12],
    [-46, -24],
    [-6, -30],
  ]);
}

/** Distance to outer red-rock canyon sprint trail */
export function canyonTrailDist(x: number, z: number): number {
  return polylineDist(x, z, [
    [-58, 24],
    [-64, -8],
    [-48, -42],
    [-12, -58],
    [32, -50],
    [62, -18],
    [60, 26],
  ]);
}

/** Sculpted golden Sahara dunes, oasis depression, jumps, and red-rock mesa canyon ring */
export function desertRawHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const oD = oasisEllipseDist(x, z);

  // Rolling sculpted sweeping sand dunes (directional wind waves + soft crests)
  const w1 = Math.sin(x * 0.055 + z * 0.032) * 2.8;
  const w2 = Math.cos(x * 0.028 - z * 0.068 + 1.4) * 2.2;
  const sharpCrest = Math.pow(0.5 + 0.5 * Math.sin(x * 0.085 - z * 0.045), 1.6) * 2.4;
  let h = 1.6 + w1 + w2 + sharpCrest;

  // Dramatic tall jump dune ridge south-east & north-west
  const jump1 = Math.exp(-((x - 36) ** 2 + (z + 2) ** 2) / (2 * 16 * 16)) * 5.2;
  const jump2 = Math.exp(-((x + 34) ** 2 + (z - 22) ** 2) / (2 * 14 * 14)) * 4.4;
  h += jump1 + jump2;

  // Central turquoise oasis basin carving
  if (oD < 1.85) {
    const basin = 1 - smoothstep(0.65, 1.85, oD);
    h = h * (1 - basin) + (-0.95) * basin;
  }

  // Smooth packed red-dirt rally track through dunes
  const tD = desertTrackDist(x, z);
  if (tD < 9.0) {
    const flat = 1 - smoothstep(3.8, 9.0, tD);
    const targetH = 1.35 + Math.sin(x * 0.06) * 0.85 + Math.cos(z * 0.05) * 0.65;
    h = h * (1 - flat * 0.68) + targetH * (flat * 0.68);
  }

  // Canyon sprint road carved between towering sandstone walls
  const cD = canyonTrailDist(x, z);
  if (cD < 8.5) {
    const cFlat = 1 - smoothstep(3.4, 8.5, cD);
    const targetC = 2.0 + Math.cos(x * 0.05) * 1.1;
    h = h * (1 - cFlat * 0.72) + targetC * (cFlat * 0.72);
  }

  // Stepped flat-topped red-rock mesas & outer canyon cliffs
  const outer = smoothstep(WORLD_PLAYABLE_RADIUS - 4, WORLD_PLAYABLE_RADIUS + 46, r);
  const angle = Math.atan2(z, x);
  const mesaShape =
    0.58 +
    0.26 * Math.sin(angle * 6 + 0.4) +
    0.22 * Math.cos(angle * 9 - 1.1) +
    0.14 * Math.sin(angle * 13 + 2.2);
  // Quantized stepped sandstone ledges
  const cliffRaw = outer * (24 + 34 * mesaShape);
  const terraced = cliffRaw > 8 ? Math.floor(cliffRaw / 6.5) * 6.5 + (cliffRaw % 6.5) * 0.35 : cliffRaw;
  h += terraced;

  return h;
}

/** Biome sector classification across the 600x600 (6x6) multi-biome open world */
export function openWorldBiomeAt(x: number, z: number): OpenWorldBiome {
  // Slight organic domain warp so biome borders weave naturally instead of straight pie wedges
  const wx = x + Math.sin(z * 0.018) * 18;
  const wz = z + Math.cos(x * 0.016) * 18;
  const r = Math.hypot(wx, wz);
  if (r < 34) return 'forest'; // central rally hub meadow

  const ang = Math.atan2(wz, wx); // -PI..PI (6 balanced sectors)
  if (ang >= 0.84 * Math.PI || ang < -0.9 * Math.PI) return 'mesa'; // W: Qırmızı Mesa
  if (ang >= -0.9 * Math.PI && ang < -0.54 * Math.PI) return 'snow'; // NW: Alpin Qar
  if (ang >= -0.54 * Math.PI && ang < -0.08 * Math.PI) return 'desert'; // NE: Qızıl Səhra
  if (ang >= -0.08 * Math.PI && ang < 0.24 * Math.PI) return 'forest'; // E: Zümrüd Meşə
  if (ang >= 0.24 * Math.PI && ang < 0.56 * Math.PI) return 'volcano'; // SE/S: Vulkan Kanyonu
  return 'coast'; // SW: Sahil & Vaha
}

export const CITY_ROAD_COORDS = [-280, -180, -80, 0, 80, 180, 280] as const;

/** Half-width of asphalt carriageways along the city grid */
export function cityRoadHalfWidth(coord: number): number {
  if (coord === 0) return 10.5;
  if (Math.abs(coord) === 80) return 8.2;
  if (Math.abs(coord) === 180) return 7.5;
  return 8.5; // wide Outer Grand Ring Expressway
}

/** True when (x, z) lies on an asphalt avenue or central roundabout/intersection */
export function isCityRoadAt(x: number, z: number): boolean {
  if (Math.abs(x) > 292 || z < -292 || z > 292) return false;
  for (const c of CITY_ROAD_COORDS) {
    const hw = cityRoadHalfWidth(c);
    if (Math.abs(x - c) <= hw && z >= -288 && z <= 288) return true;
    if (Math.abs(z - c) <= hw && x >= -288 && x <= 288) return true;
  }
  return false;
}

/** Dedicated City Race & Drift Plaza (SW quadrant near central avenue) */
export function isCityDriftPlazaAt(x: number, z: number): boolean {
  return x >= -70 && x <= -12 && z >= 12 && z <= 70;
}

/** Dedicated Off-Road Rally Park tucked inside the SE city block */
export function isCityOffRoadParkAt(x: number, z: number): boolean {
  return x >= 89 && x <= 152 && z >= 89 && z <= 152;
}

/** Distance to the dirt rally track loop inside the City Off-Road Park */
export function cityOffRoadLoopDist(x: number, z: number): number {
  return polylineDist(x, z, [
    [98, 96],
    [142, 96],
    [146, 138],
    [120, 146],
    [95, 130],
    [110, 108],
    [98, 96],
  ]);
}

/** Distance to the nearest city avenue center (kept exported for legacy imports) */
export function openWorldRoadDist(x: number, z: number): number {
  let minD = 999;
  for (const c of CITY_ROAD_COORDS) {
    minD = Math.min(minD, Math.abs(x - c), Math.abs(z - c));
  }
  return minD;
}

/** Flat urban metropolis ground height with sculpted SE off-road rally park & coastal bay */
export function openWorldRawHeightAt(x: number, z: number): number {
  // Coastal bay water basin beyond south seawall promenade
  if (z > 296) {
    const seaT = smoothstep(296, 314, z);
    return -0.85 * seaT;
  }

  // City Off-Road Rally Park: sculpted dirt mounds, jumps, and banked curves inside SE block
  if (isCityOffRoadParkAt(x, z)) {
    const edgeX = Math.min(x - 89, 152 - x);
    const edgeZ = Math.min(z - 89, 152 - z);
    const edgeFade = smoothstep(0, 7, Math.min(edgeX, edgeZ));
    const bump1 = Math.exp(-((x - 122) ** 2 + (z - 97) ** 2) / (2 * 6.5 * 6.5)) * 1.65;
    const bump2 = Math.exp(-((x - 144) ** 2 + (z - 120) ** 2) / (2 * 7.2 * 7.2)) * 1.8;
    const bump3 = Math.exp(-((x - 118) ** 2 + (z - 142) ** 2) / (2 * 6.8 * 6.8)) * 1.5;
    const centerHill = Math.exp(-((x - 126) ** 2 + (z - 121) ** 2) / (2 * 10 * 10)) * 2.4;
    const ripple = (Math.sin(x * 0.22) * Math.cos(z * 0.2) * 0.28 + 0.15) * edgeFade;
    const mudDip = Math.exp(-((x - 99) ** 2 + (z - 128) ** 2) / (2 * 7.5 * 7.5)) * -0.45;
    return edgeFade * (bump1 + bump2 + bump3 + centerHill + ripple + mudDip);
  }

  // Gentle scenic green coastal hills outside the playable city ring
  const cityBox = Math.max(Math.abs(x), Math.abs(z));
  const outer = smoothstep(316, 445, cityBox);
  if (outer > 0.001) {
    const ang = Math.atan2(z, x);
    const hillShape = 0.55 + 0.28 * Math.sin(ang * 7 + 0.4) + 0.22 * Math.cos(ang * 11 - 0.8);
    return outer * (22 + 38 * hillShape);
  }

  return 0;
}

/** Classifies surface traction/visuals at world position */
export function getSurfaceTypeAt(x: number, z: number, mapId: MapId = 'snow'): SurfaceType {
  if (mapId === 'open_world') {
    if (z > 304) return 'stream';
    if (isCityOffRoadParkAt(x, z)) {
      if (Math.hypot(x - 99, z - 128) < 7.2) return 'mud';
      if (cityOffRoadLoopDist(x, z) < 6.2) return 'sand';
      return 'mud';
    }
    if (isCityRoadAt(x, z) || isCityDriftPlazaAt(x, z)) return 'asphalt';
    // Sidewalks / urban plazas are firm paved stone
    if (Math.abs(x) <= 296 && Math.abs(z) <= 296) return 'asphalt';
    return 'mud';
  }
  if (mapId === 'desert') {
    const oD = oasisEllipseDist(x, z);
    const raw = desertRawHeightAt(x, z);
    if (oD < 0.94 && raw < OASIS_LEVEL + 0.14) {
      return 'stream';
    }
    if (oD < 1.28) {
      return 'mud'; // wet oasis shoreline sand
    }
    const tD = desertTrackDist(x, z);
    const cD = canyonTrailDist(x, z);
    if (tD < 4.8 || cD < 4.6) {
      return 'sand';
    }
    const slope = estimateSlopeAt(x, z, 'desert');
    if (slope > 0.56 || raw > 14) {
      return 'rock';
    }
    return 'sand';
  }

  const lakeD = lakeEllipseDist(x, z);
  const raw = terrainRawHeightAt(x, z);
  if (lakeD <= 1.02 && raw < 0.08) {
    return 'ice';
  }
  const sDist = streamDist(x, z);
  if (sDist < 3.6 && raw < 0.35) {
    return 'stream';
  }
  const tDist = forestTrailDist(x, z);
  if (tDist < 4.4 && Math.hypot(x, z) < WORLD_PLAYABLE_RADIUS - 6) {
    return 'mud';
  }
  // Steep slopes or high rocky ridges
  const slope = estimateSlopeAt(x, z);
  if (slope > 0.44 || raw > 16) {
    return 'rock';
  }
  return 'snow';
}

/** Finite-difference surface normal (pure, returns plain tuple to avoid allocations) */
export function getGroundNormalAt(
  x: number,
  z: number,
  mapId: MapId = 'snow',
): [number, number, number] {
  const e = 0.6;
  const hL = groundHeightAt(x - e, z, mapId);
  const hR = groundHeightAt(x + e, z, mapId);
  const hD = groundHeightAt(x, z - e, mapId);
  const hU = groundHeightAt(x, z + e, mapId);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

export function estimateSlopeAt(x: number, z: number, mapId: MapId = 'snow'): number {
  const [, ny] = getGroundNormalAt(x, z, mapId);
  return Math.sqrt(Math.max(0, 1 - ny * ny));
}

/** True if coordinates are safely clear of lake center & deep outer peaks for placing trees/rocks */
export function isGoodTreeSpot(x: number, z: number): boolean {
  const lakeD = lakeEllipseDist(x, z);
  if (lakeD < 1.16) return false;
  if (forestTrailDist(x, z) < 6.4) return false;
  if (mountainTrailDist(x, z) < 7.2) return false;
  if (streamDist(x, z) < 5.0) return false;
  const r = Math.hypot(x, z);
  if (r > WORLD_PLAYABLE_RADIUS + 42) return false;
  if (estimateSlopeAt(x, z) > 0.56) return false;
  return true;
}

/** True if desert spot is clear of main tracks for placing cacti, desert boulders, or ruins */
export function isGoodDesertPropSpot(x: number, z: number): boolean {
  if (oasisEllipseDist(x, z) < 1.15) return false;
  if (desertTrackDist(x, z) < 7.2) return false;
  if (canyonTrailDist(x, z) < 7.0) return false;
  const r = Math.hypot(x, z);
  if (r > WORLD_PLAYABLE_RADIUS + 34) return false;
  if (estimateSlopeAt(x, z, 'desert') > 0.55) return false;
  return true;
}
