import * as THREE from "three";
import type { PhysicsWorld } from "../engine/PhysicsWorld";
import { enhanceTerrainMaterial, type TerrainShaderUniforms } from "./TerrainShader";

export type WillowbrookSurfaceKind =
  | "dirt_path"
  | "stone_plaza"
  | "meadow"
  | "woodland"
  | "riverbed"
  | "hillside";

export interface WillowbrookSurfaceInfo {
  height: number;
  kind: WillowbrookSurfaceKind;
  pathFactor: number;
  plazaFactor: number;
  woodlandFactor: number;
  riverFactor: number;
}

interface PolySegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function distToSegment(px: number, pz: number, s: PolySegment): number {
  const vx = s.bx - s.ax;
  const vz = s.bz - s.az;
  const wx = px - s.ax;
  const wz = pz - s.az;
  const lenSq = vx * vx + vz * vz;
  const t = lenSq > 1e-6 ? clamp01((wx * vx + wz * vz) / lenSq) : 0;
  const cx = s.ax + vx * t;
  const cz = s.az + vz * t;
  return Math.hypot(px - cx, pz - cz);
}

function buildPolyline(points: [number, number][], halfWidth: number): PolySegment[] {
  const segs: PolySegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    segs.push({
      ax: points[i][0],
      az: points[i][1],
      bx: points[i + 1][0],
      bz: points[i + 1][1],
      halfWidth,
    });
  }
  return segs;
}

// 1. Main Willowbrook Village Lane + Part 02 Woodland Trail -> Part 03 Ancient Tree Clearing
const MAIN_ROAD_SEGMENTS: PolySegment[] = buildPolyline(
  [
    [0.0, 29.0],
    [0.4, 24.0], // Spawn lane beside Outskirts Lightstone
    [1.6, 15.0],
    [0.6, 7.0],
    [0.0, -1.0], // Village Square
    [-1.2, -11.5], // Passing Elder Rowan's cottage
    [0.0, -21.5],
    [0.2, -30.5], // Part 01 Woodland Edge Blue Glimmer
    [-3.6, -40.5], // Part 02 Trail Glimmer 1
    [-0.4, -49.2], // Approaching woodland creek stepping stones
    [1.6, -54.0], // Across shallow woodland creek
    [2.0, -58.5], // Part 02 Trail Glimmer 2
    [-1.6, -66.0], // Part 02 Trail Glimmer 3
    [0.0, -76.0], // Ancient Tree Clearing entrance
    [0.0, -81.5], // Ancient Lantern Tree hollow approach
  ],
  2.3,
);

// 2. Eastern Meadow Overlook Exploration Loop (Part 01 preserved)
const OVERLOOK_LOOP_SEGMENTS: PolySegment[] = buildPolyline(
  [
    [5.8, 3.0],
    [13.8, 2.2],
    [18.8, -5.5],
    [15.4, -15.2],
    [6.5, -20.5],
    [1.0, -22.0],
  ],
  1.55,
);

// 3. Accessible East Bypass around the Fallen Log / Creek Crossing (Part 02 alternative route)
const TRAIL_BYPASS_SEGMENTS: PolySegment[] = buildPolyline(
  [
    [-0.4, -47.5],
    [6.8, -49.5],
    [8.2, -53.8],
    [5.8, -57.2],
    [2.0, -58.5],
  ],
  1.55,
);

// 4. Optional Reconnecting Woodland Glade Side Loop (Part 02 wildlife glade)
const WOODLAND_SIDE_LOOP: PolySegment[] = buildPolyline(
  [
    [-3.6, -40.5],
    [-11.8, -46.5],
    [-12.6, -56.5],
    [-8.5, -63.0],
    [-1.6, -66.0],
  ],
  1.45,
);

// 5. Southwest Road to the Damaged River Bridge (Part 06 destination)
const SW_BRIDGE_ROAD: PolySegment[] = buildPolyline(
  [
    [-0.5, 19.5],
    [-8.5, 22.0],
    [-15.8, 24.4],
    [-19.5, 24.8], // Stops at east bank of broken river bridge
  ],
  2.05,
);

// Far side road continuation (visual only beyond broken bridge — never walkable)
const SW_FAR_SIDE_ROAD: PolySegment[] = buildPolyline(
  [
    [-24.8, 25.0],
    [-34.0, 26.5],
    [-46.0, 28.0],
  ],
  1.9,
);

const ALL_PATH_SEGMENTS: PolySegment[] = [
  ...MAIN_ROAD_SEGMENTS,
  ...OVERLOOK_LOOP_SEGMENTS,
  ...TRAIL_BYPASS_SEGMENTS,
  ...WOODLAND_SIDE_LOOP,
  ...SW_BRIDGE_ROAD,
  ...SW_FAR_SIDE_ROAD,
];

// Continuous Willowbrook River / Woodland Brook curving through the trail stepping stones & under the Broken Bridge
export const RIVER_CENTERLINE: [number, number][] = [
  [18.0, -58.0],
  [8.5, -54.5],
  [0.6, -51.6], // Shallow woodland stepping-stone crossing
  [-9.5, -49.5],
  [-21.0, -40.0],
  [-24.5, -22.0],
  [-23.5, -2.0],
  [-22.4, 15.0],
  [-22.0, 24.8], // Deep gorge beneath the Broken River Bridge
  [-21.5, 38.0],
  [-20.0, 56.0],
];

const RIVER_SEGMENTS: PolySegment[] = buildPolyline(RIVER_CENTERLINE, 2.2);

// Authored flat pads keeping every building, Lightstone, clearing & bridge bank 100% flush
const LEVEL_PADS: { x: number; z: number; radius: number; blend: number; targetY: number }[] = [
  { x: 0.0, z: 24.0, radius: 5.5, blend: 4.0, targetY: 0.25 }, // Spawn & Outskirts Lightstone
  { x: -10.0, z: 14.2, radius: 4.5, blend: 3.5, targetY: 0.52 }, // Cottage SW
  { x: 10.6, z: 11.2, radius: 4.8, blend: 3.5, targetY: 0.56 }, // Cottage SE
  { x: 0.0, z: -1.0, radius: 9.0, blend: 5.0, targetY: 0.55 }, // Village Square & Official Lightstone
  { x: -12.6, z: -2.6, radius: 4.2, blend: 3.5, targetY: 0.95 }, // Old Windmill knoll
  { x: 12.2, z: -3.2, radius: 5.2, blend: 3.5, targetY: 0.65 }, // Carpenter Workshop
  { x: -9.8, z: -14.2, radius: 5.2, blend: 3.6, targetY: 0.68 }, // Elder Rowan's Cottage & Porch Table
  { x: 9.8, z: -18.8, radius: 4.5, blend: 3.5, targetY: 0.62 }, // North Cottage
  { x: 18.8, z: -5.5, radius: 4.6, blend: 4.8, targetY: 2.15 }, // Eastern Overlook knoll
  { x: 0.2, z: -30.5, radius: 5.2, blend: 4.0, targetY: 0.5 }, // Woodland Edge Glimmer clearing
  { x: -3.6, z: -40.5, radius: 4.2, blend: 3.8, targetY: 0.72 }, // Trail Glimmer 1 glade
  { x: 8.0, z: -53.4, radius: 3.6, blend: 3.4, targetY: 1.05 }, // Accessible East Bypass bank
  { x: -12.0, z: -53.0, radius: 4.8, blend: 4.2, targetY: 1.08 }, // Woodland Wildlife Side Glade
  { x: 0.0, z: -81.5, radius: 10.2, blend: 5.5, targetY: 1.45 }, // Ancient Lantern Tree Clearing
  { x: -18.0, z: 24.8, radius: 3.6, blend: 2.8, targetY: 0.52 }, // Broken Bridge East Bank
  { x: -26.2, z: 24.8, radius: 3.6, blend: 2.8, targetY: 0.52 }, // Broken Bridge West Bank (far side)
];

export function sampleWillowbrookPathFactor(x: number, z: number): number {
  let best = 0;
  for (let i = 0; i < ALL_PATH_SEGMENTS.length; i++) {
    const seg = ALL_PATH_SEGMENTS[i];
    const d = distToSegment(x, z, seg);
    const f = 1 - smoothstep(seg.halfWidth * 0.55, seg.halfWidth * 1.38, d);
    if (f > best) best = f;
  }
  return best;
}

export function sampleWillowbrookPlazaFactor(x: number, z: number): number {
  const distSq = Math.hypot(x - 0.0, z + 1.0);
  return 1 - smoothstep(5.6, 8.2, distSq);
}

/** Returns 0..1 proximity to the continuous Willowbrook Brook / Riverbed. */
export function sampleRiverFactor(x: number, z: number): { factor: number; dist: number; isBridgeGorge: boolean } {
  let minD = 999;
  for (let i = 0; i < RIVER_SEGMENTS.length; i++) {
    const d = distToSegment(x, z, RIVER_SEGMENTS[i]);
    if (d < minD) minD = d;
  }
  const isBridgeGorge = x < -14 && z > 8;
  const halfW = isBridgeGorge ? 3.2 : 1.75;
  const factor = 1 - smoothstep(halfW * 0.45, halfW * 1.35, minD);
  return { factor, dist: minD, isBridgeGorge };
}

/**
 * Analytical continuous terrain elevation for the entire Mission 01 Willowbrook Valley:
 * Village -> Eastern Overlook -> Woodland Trail -> Ancient Tree Clearing -> Broken River Bridge.
 */
export function getWillowbrookHeight(x: number, z: number): number {
  // 1. Gentle rolling sheltered valley floor gradually ascending toward northern woods
  const northRise = smoothstep(-28.0, -82.0, z) * 0.98;
  const broadRolling =
    Math.sin(x * 0.055 + 0.4) * Math.cos(z * 0.048 - 0.2) * 0.46 +
    Math.sin((x + z) * 0.032) * 0.26 +
    Math.cos(x * 0.11 - z * 0.08) * 0.11;

  let h = 0.48 + broadRolling + northRise;

  // Gentle eastern overlook knoll
  const overlookDist = Math.hypot((x - 18.8) * 0.85, (z + 5.5) * 0.72);
  h += (1 - smoothstep(2.8, 12.5, overlookDist)) * 1.68;

  // Subtle windmill rise
  const millDist = Math.hypot(x + 12.6, z + 2.6);
  h += (1 - smoothstep(2.5, 9.5, millDist)) * 0.48;

  // 2. Smoothly flatten authored terraces, village square, clearing & bridge banks
  for (let i = 0; i < LEVEL_PADS.length; i++) {
    const pad = LEVEL_PADS[i];
    const d = Math.hypot(x - pad.x, z - pad.z);
    if (d < pad.radius + pad.blend) {
      const w = 1 - smoothstep(pad.radius, pad.radius + pad.blend, d);
      h = h * (1 - w) + pad.targetY * w;
    }
  }

  // 3. Carve natural Willowbrook Brook / River Gorge (shallow at trail stepping stones, deeper under Broken Bridge)
  const river = sampleRiverFactor(x, z);
  if (river.factor > 0.005) {
    // Keep the accessible east bypass bank (x > 5.5, z ~ -52) high and dry
    const bypassDry = 1 - smoothstep(4.0, 6.2, x) * smoothstep(-58.0, -50.0, z) * smoothstep(-46.0, -51.0, z);
    const carveDepth = river.isBridgeGorge ? 2.35 : 0.72;
    h -= river.factor * carveDepth * bypassDry;
  }

  // 4. Natural valley rim hills encircling Village + Woodland Trail + Ancient Tree Clearing + River
  const villageBowl = Math.hypot(x / 35.5, (z + 2.0) / 38.0);
  const trailCorridor = Math.hypot((x + 1.0) / 22.0, (z + 54.0) / 29.0);
  const clearingBowl = Math.hypot(x / 20.5, (z + 82.0) / 18.0);
  const bridgeViewCorridor = Math.hypot((x + 22.0) / 16.0, (z - 24.8) / 11.5);
  const radial = Math.min(villageBowl, trailCorridor, clearingBowl, bridgeViewCorridor);

  if (radial > 0.88) {
    const rimT = smoothstep(0.88, 2.05, radial);
    const ridgeNoise =
      1.0 +
      0.28 * Math.sin(x * 0.078 + z * 0.042) +
      0.18 * Math.cos(x * 0.045 - z * 0.088);
    // Keep river channel cut gently open to the southwest; gentle valley rim melts smoothly into distant foothills
    const riverCut = 1 - river.factor * 0.82;
    h += rimT * rimT * 4.2 * ridgeNoise * riverCut;
  }

  return h;
}

export function getWillowbrookSurfaceInfo(x: number, z: number): WillowbrookSurfaceInfo {
  const height = getWillowbrookHeight(x, z);
  const pathFactor = sampleWillowbrookPathFactor(x, z);
  const plazaFactor = sampleWillowbrookPlazaFactor(x, z);
  const woodlandFactor = smoothstep(-24.0, -35.0, z);
  const river = sampleRiverFactor(x, z);

  let kind: WillowbrookSurfaceKind = "meadow";
  if (river.factor > 0.45 && height < (river.isBridgeGorge ? 0.1 : 0.58)) {
    kind = "riverbed";
  } else if (plazaFactor > 0.45) {
    kind = "stone_plaza";
  } else if (pathFactor > 0.42) {
    kind = "dirt_path";
  } else if (height > 4.2) {
    kind = "hillside";
  } else if (woodlandFactor > 0.55) {
    kind = "woodland";
  }

  return {
    height,
    kind,
    pathFactor,
    plazaFactor,
    woodlandFactor,
    riverFactor: river.factor,
  };
}

export interface WillowbrookTerrainBuild {
  group: THREE.Group;
  visualMesh: THREE.Mesh;
  grassHostMesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  colliderTriangles: number;
  dispose: () => void;
}

/**
 * Generates the grounded continuous Willowbrook Valley mesh + matching Rapier physics collider
 * covering all six sections of Mission 01 (Village, Overlook, Trail, Clearing, Broken Bridge).
 */
export function buildWillowbrookTerrain(
  physics: PhysicsWorld,
  terrainUniforms: TerrainShaderUniforms,
): WillowbrookTerrainBuild {
  const group = new THREE.Group();
  group.name = "WillowbrookGroundedTerrain";

  // 1. Wide continuous visual valley mesh (250m x 250m, 160x160 grid centered on z=-28)
  const visualSize = 250;
  const visualSegs = 160;
  const centerZ = -28;
  const visualGeo = new THREE.PlaneGeometry(visualSize, visualSize, visualSegs, visualSegs);
  visualGeo.rotateX(-Math.PI / 2);

  const pos = visualGeo.getAttribute("position") as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const meadowDeep = new THREE.Color("#2e5134");
  const meadowSoft = new THREE.Color("#486e3e");
  const meadowWarm = new THREE.Color("#5c7744");
  const woodlandFloor = new THREE.Color("#253f2f");
  const clearingMoss = new THREE.Color("#2e523a");
  const dirtCenter = new THREE.Color("#735d45");
  const dirtEdge = new THREE.Color("#5a543f");
  const plazaStone = new THREE.Color("#707672");
  const plazaMoss = new THREE.Color("#4f614e");
  const riverSilt = new THREE.Color("#3b4f52");
  const riverBank = new THREE.Color("#505543");
  const hillPine = new THREE.Color("#152930");
  const hillMist = new THREE.Color("#132434");
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + centerZ;
    pos.setZ(i, z);

    const info = getWillowbrookSurfaceInfo(x, z);
    pos.setY(i, info.height);

    const n1 = Math.sin(x * 0.25 + z * 0.19) * Math.cos(x * 0.14 - z * 0.29) * 0.5 + 0.5;
    const n2 = Math.sin(x * 0.62 - z * 0.55) * 0.5 + 0.5;

    tmpCol.copy(meadowDeep).lerp(meadowSoft, n1);
    if (info.height > 1.3 && info.height < 3.2 && z > -25) {
      tmpCol.lerp(meadowWarm, smoothstep(1.3, 2.3, info.height) * 0.38);
    }

    if (info.woodlandFactor > 0.01) {
      tmpCol.lerp(woodlandFloor, info.woodlandFactor * 0.65);
      // Soft lush mossy glow inside the Ancient Tree Clearing
      const clearD = Math.hypot(x, z + 81.5);
      const clearT = 1 - smoothstep(4.5, 11.5, clearD);
      tmpCol.lerp(clearingMoss, clearT * 0.55);
    }

    if (info.height > 3.2) {
      const hillT = smoothstep(3.2, 10.5, info.height);
      tmpCol.lerp(hillPine, hillT * 0.72);
      tmpCol.lerp(hillMist, smoothstep(7.5, 16.0, info.height) * 0.52);
    }

    // Damp pebble/silt riverbanks & creek bed
    if (info.riverFactor > 0.02) {
      tmpCol.lerp(riverBank, smoothstep(0.05, 0.55, info.riverFactor) * 0.7);
      tmpCol.lerp(riverSilt, smoothstep(0.45, 0.92, info.riverFactor) * 0.85);
    }

    // Blend packed-dirt lanes cleanly (stays slightly damp/earthy in the woods)
    if (info.pathFactor > 0.01) {
      const roadMix = dirtEdge.clone().lerp(dirtCenter, smoothstep(0.25, 0.88, info.pathFactor));
      roadMix.multiplyScalar((0.92 + n2 * 0.14) * (1 - info.woodlandFactor * 0.16));
      tmpCol.lerp(roadMix, smoothstep(0.05, 0.92, info.pathFactor));
    }

    // Weathered cobblestone square plaza
    if (info.plazaFactor > 0.01) {
      const cobblePattern = Math.sin(x * 2.1) * Math.sin(z * 2.1) * 0.5 + 0.5;
      const stoneMix = plazaMoss.clone().lerp(plazaStone, 0.55 + cobblePattern * 0.45);
      tmpCol.lerp(stoneMix, smoothstep(0.08, 0.85, info.plazaFactor));
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  visualGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  visualGeo.computeVertexNormals();

  const baseMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: false,
  });
  const material = enhanceTerrainMaterial(baseMat, terrainUniforms);
  baseMat.dispose();

  const visualMesh = new THREE.Mesh(visualGeo, material);
  visualMesh.name = "WillowbrookTerrainVisual";
  visualMesh.receiveShadow = true;
  visualMesh.castShadow = false;
  group.add(visualMesh);

  // 2. Filtered grass-host mesh (ONLY playable valley & woodland grassy/mossy areas — zero grass on roads, square, or water!)
  const grassHostGeo = buildFilteredGrassHostGeometry();
  const grassHostMat = new THREE.MeshBasicMaterial({ visible: false });
  const grassHostMesh = new THREE.Mesh(grassHostGeo, grassHostMat);
  grassHostMesh.name = "WillowbrookGrassHost";
  grassHostMesh.visible = false;

  // 3. Dedicated Rapier physics trimesh covering Village + Overlook + Trail + Clearing + Broken Bridge bank
  const colW = 104;
  const colD = 148;
  const colSegX = 76;
  const colSegZ = 108;
  const colGeo = new THREE.PlaneGeometry(colW, colD, colSegX, colSegZ);
  colGeo.rotateX(-Math.PI / 2);
  const cPos = colGeo.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i);
    const z = cPos.getZ(i) - 31; // covers z = -105 .. +43
    cPos.setZ(i, z);
    cPos.setY(i, getWillowbrookHeight(x, z));
  }
  const colGroup = new THREE.Group();
  const colMesh = new THREE.Mesh(colGeo);
  colGroup.add(colMesh);
  const colliderTriangles = physics.addStaticTrimeshFromGroup(colGroup, [0, 0, 0], 0, [1, 1, 1]);
  colGeo.dispose();

  return {
    group,
    visualMesh,
    grassHostMesh,
    material,
    colliderTriangles,
    dispose: () => {
      visualGeo.dispose();
      material.dispose();
      grassHostGeo.dispose();
      grassHostMat.dispose();
    },
  };
}

function buildFilteredGrassHostGeometry(): THREE.BufferGeometry {
  const minX = -32;
  const maxX = 32;
  const minZ = -92;
  const maxZ = 32;
  const step = 1.85;
  const cols = Math.floor((maxX - minX) / step);
  const rows = Math.floor((maxZ - minZ) / step);

  const positions: number[] = [];
  const pushTri = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
  ) => {
    const cx = (x0 + x1 + x2) / 3;
    const cz = (z0 + z1 + z2) / 3;
    const info = getWillowbrookSurfaceInfo(cx, cz);
    if (
      info.pathFactor > 0.14 ||
      info.plazaFactor > 0.08 ||
      info.riverFactor > 0.28 ||
      info.height > 4.4 ||
      info.height < 0.05
    ) {
      return;
    }
    positions.push(
      x0,
      getWillowbrookHeight(x0, z0),
      z0,
      x1,
      getWillowbrookHeight(x1, z1),
      z1,
      x2,
      getWillowbrookHeight(x2, z2),
      z2,
    );
  };

  for (let r = 0; r < rows; r++) {
    const z0 = minZ + r * step;
    const z1 = z0 + step;
    for (let c = 0; c < cols; c++) {
      const x0 = minX + c * step;
      const x1 = x0 + step;
      pushTri(x0, z0, x0, z1, x1, z1);
      pushTri(x0, z0, x1, z1, x1, z0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}
