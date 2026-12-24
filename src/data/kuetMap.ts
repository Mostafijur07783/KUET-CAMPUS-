import {
  CampusLandmarkDef,
  ColliderBox,
  CollectibleGearDef,
} from '../types';
import {
  REAL_BUILDINGS,
  REAL_LANDMARK_NODES,
  REAL_ORIGIN,
  REAL_ROADS,
  REAL_TREES,
  REAL_WATERS,
  RealBuilding,
} from './kuetRealGeo';

export { REAL_BUILDINGS, REAL_LANDMARK_NODES, REAL_ROADS, REAL_TREES, REAL_WATERS };

export const KUET_ORIGIN = {
  lat: REAL_ORIGIN.lat,
  lon: REAL_ORIGIN.lon,
};

// Matches real KUET campus extent (~430 × 270 world units at true 1:1 metric aspect ratio)
export const CAMPUS_BOUNDS = {
  minX: -168,
  maxX: 215,
  minZ: -128,
  maxZ: 120,
};

export function worldToLatLon(x: number, z: number): { lat: number; lon: number } {
  const lat = REAL_ORIGIN.lat - z / (REAL_ORIGIN.mPerLat * REAL_ORIGIN.scale);
  const lon = REAL_ORIGIN.lon + x / (REAL_ORIGIN.mPerLon * REAL_ORIGIN.scale);
  return {
    lat: Number(lat.toFixed(5)),
    lon: Number(lon.toFixed(5)),
  };
}

// Key verified real-world landmarks synced directly to Google Maps / OSM survey
export const CAMPUS_LANDMARKS: CampusLandmarkDef[] = [
  {
    id: 'durbar-bangla',
    name: 'Durbar Bangla',
    x: -13.18,
    z: 14.15,
    radius: 10,
    lat: 22.89915,
    lon: 89.50235,
    category: 'monument',
    description: 'Iconic 2013 Liberation War monument right in front of the Central Computer Centre and KUET Road.',
  },
  {
    id: 'shaheed-minar',
    name: 'Central Shaheed Minar',
    x: 137.22,
    z: 5.4,
    radius: 9,
    lat: 22.89931,
    lon: 89.50517,
    category: 'monument',
    description: 'Solemn memorial beside KUET Lake and Khan Jahan Ali Hall honoring the 1952 Language Movement martyrs.',
  },
  {
    id: 'main-gate',
    name: 'KUET Main Gate',
    x: 184.0,
    z: 69.0,
    radius: 10,
    lat: 22.8982,
    lon: 89.50605,
    category: 'gate',
    description: 'Main campus entrance connecting Fulbarigate / Teligati Road directly to KUET Road.',
  },
  {
    id: 'pocket-gate',
    name: 'Pocket Gate',
    x: 36.0,
    z: 104.0,
    radius: 8,
    lat: 22.89759,
    lon: 89.50327,
    category: 'gate',
    description: 'Pedestrian gate near Janata Bank, KUET Post Office, and Fulbarigate tea stalls.',
  },
  {
    id: 'kuet-3d-sign',
    name: 'KUET 3D Monument',
    x: 106.0,
    z: 19.0,
    radius: 8,
    lat: 22.89906,
    lon: 89.50458,
    category: 'monument',
    description: 'White 3D sculptural KUET sign on the lush mound along Main KUET Road overlooking KUET Dighi.',
  },
  {
    id: 'central-field',
    name: 'Central Playground',
    x: 64.0,
    z: 2.0,
    radius: 26,
    lat: 22.89936,
    lon: 89.50379,
    category: 'sports',
    description: 'Central campus cricket and football ground between Auditorium, KUET Lake, and Central Shaheed Minar.',
  },
  {
    id: 'mosque-pond-ghat',
    name: 'KUET Mosque Pond',
    x: -97.0,
    z: 25.9,
    radius: 6,
    lat: 22.89895,
    lon: 89.50058,
    category: 'nature',
    description: 'Scenic pond beside the mosque and western academic corridor.',
  },
];

// Real campus bus route following the EXACT surveyed KUET Road & Academic Loop
export const KUET_BUS_ROUTE: Array<[number, number]> = [
  [188, 74],
  [178, 58],
  [167, 40],
  [156, 31],
  [136, 29.4],
  [106, 29.8],
  [54, 31.2],
  [6, 32.5],
  [-24, 31.8],
  [-56, 30.8],
  [-86, 30.0],
  [-94.6, 26.0],
  [-95.0, -9.0],
  [-95.2, -34.0],
  [-95.5, -70.0],
  [-94.2, -108.0],
  [-48, -108.5],
  [-41.5, -104.0],
  [-38.8, -70.0],
  [-26, -67.0],
  [0, -64.8],
  [46, -64.6],
  // Return cleanly southward along eastern field flank back onto KUET Road
  [46, -24.0],
  [46, 26.0],
  [54, 31.2],
  [106, 29.8],
  [148, 29.4],
  [162, 35.5],
  [174, 52.0],
  [188, 74],
];

export const KUET_BUS_STOPS: Array<{ id: string; name: string; x: number; z: number }> = [
  { id: 'stop-main-gate', name: 'Main Gate Stop', x: 162, z: 35.5 },
  { id: 'stop-shaheed', name: 'Shaheed Minar Stop', x: 126, z: 29.6 },
  { id: 'stop-durbar', name: 'Durbar Bangla Stop', x: -12, z: 32.0 },
  { id: 'stop-academic', name: 'Medical & MTE Stop', x: -95, z: -34.0 },
  { id: 'stop-admin', name: 'Admin & Rokeya Hall Stop', x: 0, z: -64.8 },
];

export const COLLECTIBLE_GEARS: CollectibleGearDef[] = [
  { id: 'gear-1', x: 170, z: 48, label: 'Main Gate Avenue Gear' },
  { id: 'gear-2', x: 137, z: 16, label: 'Shaheed Minar Gear' },
  { id: 'gear-3', x: 106, z: 24, label: 'KUET 3D Mound Gear' },
  { id: 'gear-4', x: 64, z: 2, label: 'Central Field Pitch Gear' },
  { id: 'gear-5', x: 25, z: 42, label: 'Cafeteria Approach Gear' },
  { id: 'gear-6', x: -13, z: 24, label: 'Durbar Bangla Circle Gear' },
  { id: 'gear-7', x: -44, z: 20, label: 'Central Library Walk Gear' },
  { id: 'gear-8', x: -70, z: 20, label: 'ECE / CSE Corridor Gear' },
  { id: 'gear-9', x: -96, z: 14, label: 'Mosque Pond Ghat Gear' },
  { id: 'gear-10', x: -94, z: -48, label: 'Mechatronics Walk Gear' },
  { id: 'gear-11', x: -16, z: -58, label: 'Admin Building Plaza Gear' },
  { id: 'gear-12', x: 36, z: 96, label: 'Pocket Gate Gear' },
];

// Fast AABB colliders derived accurately from every real building polygon + water polygon
export interface RealPolyCollider {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  poly: [number, number][];
}

export function pointInPolygon(x: number, z: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildRealColliders(): RealPolyCollider[] {
  const list: RealPolyCollider[] = [];
  for (const b of REAL_BUILDINGS) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of b.poly) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    list.push({ id: b.id, minX: minX - 0.5, maxX: maxX + 0.5, minZ: minZ - 0.5, maxZ: maxZ + 0.5, poly: b.poly });
  }
  for (const w of REAL_WATERS) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of w.poly) {
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    list.push({ id: w.id, minX, maxX, minZ, maxZ, poly: w.poly });
  }
  return list;
}

// Legacy helper kept for compatibility with callers expecting ColliderBox[]
export function buildBuildingColliders(): ColliderBox[] {
  return buildRealColliders().map((c) => ({
    id: c.id,
    minX: c.minX,
    maxX: c.maxX,
    minZ: c.minZ,
    maxZ: c.maxZ,
    maxY: 16,
  }));
}

export function findNearestPlaceName(x: number, z: number): string {
  let bestName = 'KUET Campus Grounds';
  let bestDist = 30;

  for (const l of CAMPUS_LANDMARKS) {
    const d = Math.hypot(x - l.x, z - l.z) - l.radius * 0.4;
    if (d < bestDist) {
      bestDist = d;
      bestName = l.name;
    }
  }
  for (const b of REAL_BUILDINGS) {
    if (!b.name) continue;
    const d = Math.hypot(x - b.cx, z - b.cz) - 10;
    if (d < bestDist) {
      bestDist = d;
      bestName = b.name;
    }
  }
  for (const w of REAL_WATERS) {
    const d = Math.hypot(x - w.cx, z - w.cz) - 14;
    if (d < bestDist) {
      bestDist = d;
      bestName = w.name;
    }
  }
  return bestName;
}

export const SPAWN_POINTS = [
  { id: 'durbar-bangla', label: 'Durbar Bangla', x: -13, z: 26, yaw: Math.PI },
  { id: 'main-gate', label: 'Main Gate', x: 170, z: 50, yaw: -Math.PI * 0.65 },
  { id: 'central-library', label: 'Central Library', x: -44, z: 24, yaw: Math.PI },
  { id: 'cse-dept', label: 'CSE Department', x: -56, z: 24, yaw: Math.PI },
  { id: 'shaheed-minar', label: 'Shaheed Minar', x: 137, z: 18, yaw: Math.PI },
  { id: 'admin-block', label: 'Admin Building', x: -15, z: -60, yaw: Math.PI },
  { id: 'cafeteria', label: 'Cafeteria', x: 25, z: 42, yaw: 0 },
  { id: 'pocket-gate', label: 'Pocket Gate', x: 36, z: 96, yaw: Math.PI },
  { id: 'central-field', label: 'Central Field', x: 64, z: 16, yaw: Math.PI },
  { id: 'medical-center', label: 'Medical Center', x: -93, z: -34, yaw: -Math.PI / 2 },
];

export type { RealBuilding };
