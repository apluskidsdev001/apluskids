import type RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { WILLOWBROOK_ASSETS } from "../config/assetRegistry";
import {
  buildMission01Definition,
  type Mission01Definition,
} from "../config/missions/mission01";
import type { AssetManager } from "../engine/AssetManager";
import type { FootstepSurface } from "../engine/AudioManager";
import type { PhysicsWorld } from "../engine/PhysicsWorld";
import type { QualityProfile } from "../engine/QualityManager";
import type { InteractionPrompt } from "../types/game";
import { AncientLanternSite } from "./AncientLanternSite";
import { ElderRowanNpc } from "./ElderRowanNpc";
import { GlimmerBeacon } from "./GlimmerBeacon";
import { GrassSystem } from "./GrassSystem";
import { LightstoneCheckpoint } from "./LightstoneCheckpoint";
import { LumiCompanion } from "./LumiCompanion";
import { createSoftOrbTexture } from "./ParticleTexture";
import { WILLOWBROOK_TWILIGHT_DAWN } from "../rendering/AtmospherePresets";
import { SkyAndAtmosphere } from "./SkyAndAtmosphere";
import type { TerrainShaderUniforms } from "./TerrainShader";
import { VegetationSystem } from "./VegetationSystem";
import { WildlifeSystem } from "./WildlifeSystem";
import { WillowbrookAtmosphereExtras } from "./WillowbrookAtmosphereExtras";
import {
  buildWillowbrookTerrain,
  getWillowbrookHeight,
  getWillowbrookSurfaceInfo,
  sampleRiverFactor,
  type WillowbrookTerrainBuild,
} from "./WillowbrookTerrain";

interface BuildingLodInstance {
  root: THREE.Group;
  lod0: THREE.Object3D;
  lod1: THREE.Object3D | null;
  lodDistance: number;
  usingLod1: boolean;
  worldPos: THREE.Vector3;
  castShadow: boolean;
}

const DAWN_MOTE_COUNT = 72;

/**
 * Complete Mission 01: A New Beginning (Parts 01–06) Grounded Valley World Runtime.
 * - Willowbrook dawn village, rotating Old Windmill, cottages with hearth smoke, well, flagstones
 * - Two A Plus TV Branded Lightstone Checkpoints (Outskirts starter + Village Square official)
 * - Woodland Edge First Glimmer + seamless dynamic opening of Part 02 Woodland Trail
 * - Part 02 Trail Glimmers, Woodland Creek Stepping Stones, Fallen Log & Accessible East Bypass
 * - Part 03–04 Ancient Tree Clearing, Canonical Damaged Lantern, Decorative Debris & Companion Lumi
 * - Part 05–06 Elder Rowan, Porch Map Table (`Ancient_Map.glb` + recovered lantern), Broken River Bridge
 * - High & Ultra real-look atmosphere: shimmering river, ground mist, chimney smoke, fireflies, falling leaves & 6 wildlife species
 */
export class WillowbrookScene {
  readonly definition: Mission01Definition;
  readonly rootGroup = new THREE.Group();
  readonly sky: SkyAndAtmosphere;
  readonly starterLightstone: LightstoneCheckpoint;
  readonly officialLightstone: LightstoneCheckpoint;
  readonly firstGlimmer: GlimmerBeacon;
  readonly trailGlimmers: GlimmerBeacon[] = [];
  readonly ancientSite: AncientLanternSite;
  readonly lumi: LumiCompanion;
  readonly elderRowan: ElderRowanNpc;
  readonly atmosphereExtras: WillowbrookAtmosphereExtras;
  readonly vegetation: VegetationSystem;
  readonly grass: GrassSystem;
  readonly wildlife: WildlifeSystem;
  readonly colliderTriangles: number;

  private readonly scene: THREE.Scene;
  private readonly physics: PhysicsWorld;
  private readonly terrain: WillowbrookTerrainBuild;
  private readonly terrainUniforms: TerrainShaderUniforms = {
    uDetailStrength: { value: 1.0 },
    uAoStrength: { value: 1.0 },
  };

  private readonly buildingLods: BuildingLodInstance[] = [];
  private readonly windmillRotors: THREE.Object3D[] = [];
  private readonly lampLights: THREE.PointLight[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  // Dynamic Part 01 -> Part 02 trail entrance bramble/log gate (opens seamlessly after first glimmer inspection!)
  private trailGateGroup: THREE.Group | null = null;
  private trailGateBody: RAPIER.RigidBody | null = null;
  private trailOpen = false;

  // Dawn pollen/dew motes
  private readonly dawnMotes: THREE.Points;
  private readonly dawnMotesMat: THREE.PointsMaterial;
  private readonly dawnMoteBase: Float32Array;

  private windmillAngle = 0;
  private viewDistanceScale = 1.0;
  private reducedMotion = false;
  private lodAccum = 1.0;
  private elapsed = 0;

  constructor(
    scene: THREE.Scene,
    assets: AssetManager,
    physics: PhysicsWorld,
    quality: QualityProfile,
    renderer: THREE.WebGLRenderer,
  ) {
    this.scene = scene;
    this.physics = physics;
    this.definition = buildMission01Definition();
    this.rootGroup.name = "Mission01_WillowbrookComplete";

    this.terrainUniforms.uDetailStrength.value = quality.terrainDetailStrength;
    this.terrainUniforms.uAoStrength.value = quality.ambientOcclusionStrength;

    // 1. Cinematic Twilight-Dawn Sky, Faceted Clouds, 3-Layer Mountain Horizon, IBL & Fog
    this.sky = new SkyAndAtmosphere(
      this.scene,
      this.definition.sky,
      "dawn",
      WILLOWBROOK_TWILIGHT_DAWN,
    );
    this.sky.applyQuality(quality, this.scene, this.definition.sky);
    this.sky.syncEnvironmentReflections(
      renderer,
      this.scene,
      quality.envReflections,
      quality.envIntensity,
    );

    // 2. Grounded Continuous Valley Terrain + Rapier Physics Collider
    this.terrain = buildWillowbrookTerrain(physics, this.terrainUniforms);
    this.rootGroup.add(this.terrain.group);
    let colTris = this.terrain.colliderTriangles;

    // 3. Willowbrook Cottages, Windmill, Lanterns, Fences, Crates & Barrels
    for (const item of this.definition.buildingsAndProps) {
      colTris += this.mountWillowbrookAsset(
        assets,
        physics,
        quality,
        item.id,
        item.asset,
        item.x,
        getWillowbrookHeight(item.x, item.z) + (item.yOffset ?? 0),
        item.z,
        item.rotationY,
        item.scale ?? 1.0,
        Boolean(item.castShadow),
        Boolean(item.lampGlow),
      );
    }

    // 4. Part 06 Destination: Broken River Bridge spanning the southwestern river gorge
    colTris += this.mountWillowbrookAsset(
      assets,
      physics,
      quality,
      "wb_broken_river_bridge",
      "Willowbrook_Bridge_Broken",
      this.definition.brokenBridge.position[0],
      this.definition.brokenBridge.position[1],
      this.definition.brokenBridge.position[2],
      this.definition.brokenBridge.rotationY,
      1.32,
      true,
      false,
    );
    this.buildBrokenBridgeSafetyBounds(physics);

    // 5. Village Square Well, Flagstones, Signpost, Overlook Bench, Trail Gate & Part 02 Stepping Stones + Log
    this.buildVillageSquareWell(physics);
    this.buildVillageSquareFlagstonesAndSignpost(physics);
    this.buildTrailEntranceGate(physics);
    this.buildWoodlandCreekCrossing(physics);
    this.buildValleyEdgeSoftBounds(physics);

    // 6. Both A Plus TV Branded Lightstone Checkpoints (Outskirts Starter + Village Square Official)
    const brandTex = assets.getBrandLogoTexture();
    if (!brandTex) {
      throw new Error("A Plus checkpoint logo texture was not loaded.");
    }
    this.starterLightstone = new LightstoneCheckpoint(
      this.definition.starterLightstone,
      brandTex,
      physics,
    );
    this.starterLightstone.applyQuality(quality);
    this.rootGroup.add(this.starterLightstone.group);

    this.officialLightstone = new LightstoneCheckpoint(
      this.definition.officialLightstone,
      brandTex,
      physics,
    );
    this.officialLightstone.applyQuality(quality);
    this.rootGroup.add(this.officialLightstone.group);

    // 7. Part 01 First Mysterious Blue Glimmer + Part 02 Guiding Woodland Trail Glimmers
    this.firstGlimmer = new GlimmerBeacon(
      this.definition.firstGlimmer.position,
      this.definition.firstGlimmer.discoveryRadius,
      this.definition.firstGlimmer.interactRadius,
    );
    this.firstGlimmer.applyQuality(quality);
    this.rootGroup.add(this.firstGlimmer.group);

    for (const pos of this.definition.trailGlimmers) {
      const beacon = new GlimmerBeacon(pos, 7.5, 2.2);
      beacon.group.visible = false; // Reveals seamlessly once Part 01 glimmer is inspected!
      beacon.applyQuality(quality);
      this.trailGlimmers.push(beacon);
      this.rootGroup.add(beacon.group);
    }

    // 8. Part 03–04 Ancient Tree Clearing & Forgotten Damaged Lantern + Companion Lumi
    this.ancientSite = new AncientLanternSite(
      this.definition.ancientTree.trunkPosition,
      this.definition.ancientTree.lanternPosition,
      this.definition.ancientTree.interactRadius,
      assets,
      physics,
    );
    this.ancientSite.applyQuality(quality);
    this.rootGroup.add(this.ancientSite.group);

    this.lumi = new LumiCompanion(assets);
    this.lumi.applyQuality(quality);
    this.rootGroup.add(this.lumi.group);

    // 9. Part 05–06 Elder Rowan & Porch Map Table (`Ancient_Map.glb`)
    this.elderRowan = new ElderRowanNpc(
      this.definition.elderRowan.position,
      this.definition.elderRowan.facingY,
      this.definition.elderRowan.interactRadius,
      this.definition.elderRowan.tablePosition,
      this.definition.elderRowan.tableFacingY,
      this.definition.elderRowan.mapInteractRadius,
      assets,
      physics,
    );
    this.elderRowan.applyQuality(quality);
    this.rootGroup.add(this.elderRowan.group);

    // 10. Real-World Atmosphere Extras (Animated Brook/River, Drifting Mist Sheets, Hearth Smoke, Fireflies, Falling Leaves)
    this.atmosphereExtras = new WillowbrookAtmosphereExtras(
      this.definition.chimneySmokePositions,
      this.definition.sky.sunDirection,
    );
    this.atmosphereExtras.applyQuality(
      quality,
      this.definition.sky.fogColor,
      this.definition.sky.fogNear,
      this.definition.sky.fogFar,
    );
    this.rootGroup.add(this.atmosphereExtras.group);

    // 11. GPU-Instanced Vegetation Pack (trees + billboards, bushes, flowers, mushrooms, ferns)
    this.vegetation = new VegetationSystem(
      assets.getAllVegetationAssets(),
      null,
      this.definition.trees,
      this.definition.bushes,
      [],
      [this.terrain.grassHostMesh],
      this.definition.exclusions,
      this.definition.ancientTree.lanternPosition,
      physics,
      46,
    );
    this.vegetation.applyQuality(quality);
    this.rootGroup.add(this.vegetation.group);

    // 12. GPU-Instanced Lush Meadow & Woodland Grass
    this.grass = new GrassSystem(
      [this.terrain.grassHostMesh],
      this.definition.exclusions,
      this.definition.sky.sunDirection,
    );
    this.grass.setPalette("#214726", "#619145");
    this.grass.applyQuality(
      quality,
      this.definition.sky.fogColor,
      this.definition.sky.fogNear,
      this.definition.sky.fogFar,
    );
    this.rootGroup.add(this.grass.group);

    // 13. Full 6-Species Verified Wildlife Ecosystem (Bluebird, Butterfly, Deer, Rabbit, Squirrel, Owl)
    this.wildlife = new WildlifeSystem(assets, this.definition.wildlife);
    this.wildlife.applyQuality(quality);
    this.rootGroup.add(this.wildlife.group);

    // 14. Soft dawn dew/pollen air motes
    const motePositions = new Float32Array(DAWN_MOTE_COUNT * 3);
    this.dawnMoteBase = new Float32Array(DAWN_MOTE_COUNT * 3);
    for (let i = 0; i < DAWN_MOTE_COUNT; i++) {
      const fx = Math.sin(i * 12.9898) * 43758.5453;
      const rx = fx - Math.floor(fx);
      const fz = Math.sin(i * 78.233 + 1.7) * 43758.5453;
      const rz = fz - Math.floor(fz);
      const x = (rx - 0.5) * 48;
      const z = -86 + rz * 116;
      const y = Math.max(0.4, getWillowbrookHeight(x, z)) + 0.8 + (i % 7) * 0.42;
      this.dawnMoteBase[i * 3] = x;
      this.dawnMoteBase[i * 3 + 1] = y;
      this.dawnMoteBase[i * 3 + 2] = z;
      motePositions[i * 3] = x;
      motePositions[i * 3 + 1] = y;
      motePositions[i * 3 + 2] = z;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute("position", new THREE.BufferAttribute(motePositions, 3));
    this.dawnMotesMat = new THREE.PointsMaterial({
      map: createSoftOrbTexture("rgba(255,250,232,0.95)", "rgba(218,242,226,0.45)", "rgba(180,220,210,0)"),
      color: "#e6f5e0",
      size: 0.22,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dawnMotes = new THREE.Points(moteGeo, this.dawnMotesMat);
    this.dawnMotes.frustumCulled = false;
    this.rootGroup.add(this.dawnMotes);
    this.ownedGeometries.push(moteGeo);
    this.ownedMaterials.push(this.dawnMotesMat);

    this.colliderTriangles = colTris;
    this.applyQuality(quality, renderer);
    this.scene.add(this.rootGroup);
  }

  private mountWillowbrookAsset(
    assets: AssetManager,
    physics: PhysicsWorld,
    quality: QualityProfile,
    id: string,
    assetKey: keyof typeof WILLOWBROOK_ASSETS,
    x: number,
    y: number,
    z: number,
    rotationY: number,
    scale: number,
    castShadow: boolean,
    lampGlow: boolean,
  ): number {
    const asset = assets.getWillowbrookAsset(assetKey);
    const spec = WILLOWBROOK_ASSETS[assetKey];

    const wrapper = new THREE.Group();
    wrapper.name = id;
    wrapper.position.set(x, y, z);
    wrapper.rotation.y = rotationY;
    wrapper.scale.setScalar(scale);

    const lod0 = asset.lod0Scene.clone(true);
    lod0.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = castShadow && quality.shadowsEnabled;
        m.receiveShadow = true;
      }
    });
    wrapper.add(lod0);

    let lod1: THREE.Object3D | null = null;
    if (asset.lod1Scene) {
      lod1 = asset.lod1Scene.clone(true);
      lod1.visible = false;
      lod1.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = true;
        }
      });
      wrapper.add(lod1);
    }

    if (assetKey === "Willowbrook_Windmill") {
      const r0 = spec.rotorNodeLod0 ? lod0.getObjectByName(spec.rotorNodeLod0) : null;
      if (r0) this.windmillRotors.push(r0);
      const r1 = lod1 && spec.rotorNodeLod1 ? lod1.getObjectByName(spec.rotorNodeLod1) : null;
      if (r1) this.windmillRotors.push(r1);
    }

    if (lampGlow) {
      const light = new THREE.PointLight("#ffa448", 0, 13.0, 1.6);
      light.position.set(0, 1.92, 0.54);
      wrapper.add(light);
      this.lampLights.push(light);
    }

    this.rootGroup.add(wrapper);
    if (lod1 || castShadow) {
      this.buildingLods.push({
        root: wrapper,
        lod0,
        lod1,
        lodDistance: spec.lodDistance,
        usingLod1: false,
        worldPos: new THREE.Vector3(x, y, z),
        castShadow,
      });
    }

    return physics.addStaticTrimeshFromGroup(
      asset.colliderScene,
      [x, y, z],
      rotationY,
      [scale, scale, scale],
    );
  }

  /**
   * Opens the Woodland Trail entrance seamlessly once Kiro inspects the first mysterious blue glimmer.
   * Removes the temporary fallen log barrier collider & reveals the guiding Part 02 Trail Glimmers!
   */
  setTrailOpen(open: boolean): void {
    if (open === this.trailOpen) return;
    this.trailOpen = open;
    if (this.trailGateGroup) {
      this.trailGateGroup.visible = !open;
    }
    if (open && this.trailGateBody) {
      this.physics.removeStaticBody(this.trailGateBody);
      this.trailGateBody = null;
    }
    for (const beacon of this.trailGlimmers) {
      beacon.group.visible = open;
    }
  }

  /** Syncs dormant/unlocked/activated visual states for Lightstones, Ancient Lantern & Rowan's Table. */
  syncStoryVisuals(
    glimmerInspected: boolean,
    lanternPulseTriggered: boolean,
    lumiAwakened: boolean,
    mapExamined: boolean,
    officialActivated: boolean,
  ): void {
    this.setTrailOpen(glimmerInspected);
    this.ancientSite.syncStoryState(lanternPulseTriggered, lumiAwakened);
    this.elderRowan.syncLanternOnTable(lumiAwakened);
    this.officialLightstone.setDormant(!mapExamined);
    if (officialActivated) {
      this.officialLightstone.triggerActivationFeedback();
    }
  }

  /** Returns live terrain surface kind, river proximity, woodland depth & Ancient Tree proximity for real-world AudioManager! */
  getSurfaceAndAudioContext(playerPos: THREE.Vector3): {
    surface: FootstepSurface;
    brookProximity: number;
    woodlandDepth: number;
    nearAncientTree: boolean;
  } {
    const info = getWillowbrookSurfaceInfo(playerPos.x, playerPos.z);
    let surface: FootstepSurface = "dirt";
    if (info.kind === "stone_plaza") surface = "stone";
    else if (info.kind === "meadow") surface = "grass";
    else if (info.kind === "woodland") surface = "woodland";

    const river = sampleRiverFactor(playerPos.x, playerPos.z);
    const brookProximity = Math.max(0, 1 - river.dist / 13.5);
    const nearAncientTree =
      Math.hypot(playerPos.x, playerPos.z + 82.0) < 18.0;

    return {
      surface,
      brookProximity,
      woodlandDepth: info.woodlandFactor,
      nearAncientTree,
    };
  }

  /** Crafted stone village well anchoring Willowbrook Square. */
  private buildVillageSquareWell(physics: PhysicsWorld): void {
    const wx = -3.4;
    const wz = 2.0;
    const wy = getWillowbrookHeight(wx, wz);

    const well = new THREE.Group();
    well.name = "WillowbrookSquareWell";
    well.position.set(wx, wy, wz);

    const stoneMat = new THREE.MeshStandardMaterial({
      color: "#697173",
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });
    const timberMat = new THREE.MeshStandardMaterial({
      color: "#5b412d",
      roughness: 0.88,
      metalness: 0.02,
      flatShading: true,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      color: "#3b4c57",
      roughness: 0.86,
      metalness: 0.06,
      flatShading: true,
    });
    const waterMat = new THREE.MeshStandardMaterial({
      color: "#2a5d6e",
      roughness: 0.22,
      metalness: 0.14,
    });
    this.ownedMaterials.push(stoneMat, timberMat, slateMat, waterMat);

    const rimGeo = new THREE.CylinderGeometry(0.95, 1.05, 0.78, 10);
    const rim = new THREE.Mesh(rimGeo, stoneMat);
    rim.position.y = 0.39;
    rim.castShadow = true;
    rim.receiveShadow = true;
    well.add(rim);

    const waterGeo = new THREE.CircleGeometry(0.76, 10);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.position.y = 0.79;
    well.add(water);

    const postGeo = new THREE.BoxGeometry(0.14, 1.68, 0.14);
    for (const sx of [-0.82, 0.82]) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(sx, 1.48, 0);
      post.castShadow = true;
      well.add(post);
    }

    const roofGeo = new THREE.ConeGeometry(1.38, 0.82, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, slateMat);
    roof.position.y = 2.58;
    roof.castShadow = true;
    roof.receiveShadow = true;
    well.add(roof);

    this.ownedGeometries.push(rimGeo, waterGeo, postGeo, roofGeo);
    this.rootGroup.add(well);
    physics.addStaticCapsule([wx, wy + 0.65, wz], 1.06, 0.55);
  }

  private buildVillageSquareFlagstonesAndSignpost(physics: PhysicsWorld): void {
    const paverSpecs: [number, number, number, number, number][] = [];
    for (let ring = 0; ring < 3; ring++) {
      const r = 1.8 + ring * 2.1;
      const count = 8 + ring * 6;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + ring * 0.42;
        const x = Math.cos(a) * r + Math.sin(i * 3.1) * 0.22;
        const z = -1.0 + Math.sin(a) * r + Math.cos(i * 2.7) * 0.22;
        if (Math.hypot(x + 3.4, z - 2.0) < 1.35) continue;
        if (Math.hypot(x - 3.8, z + 3.2) < 1.4) continue;
        paverSpecs.push([x, z, 0.42 + (i % 3) * 0.12, 0.34 + ((i + ring) % 3) * 0.1, a + i * 0.7]);
      }
    }
    const laneStones: [number, number][] = [
      [0.2, 23.0], [1.1, 20.6], [0.4, 18.2], [1.4, 15.8], [1.2, 13.1], [0.9, 10.4],
      [-0.5, -10.0], [-1.0, -13.0], [-0.8, -16.4], [-0.2, -19.8], [0.2, -23.5], [0.3, -26.5],
      [8.2, 2.8], [11.6, 2.4], [15.4, -0.5], [17.8, -3.8],
      [-4.2, 20.8], [-8.8, 22.1], [-13.2, 23.6], [-16.6, 24.5], // Road toward Broken Bridge
      [-2.4, -36.5], [-3.2, -42.5], [1.8, -59.5], [-1.2, -67.8], [-0.4, -74.5], // Woodland trail markers
    ];
    laneStones.forEach(([lx, lz], idx) => {
      paverSpecs.push([lx, lz, 0.46 + (idx % 2) * 0.12, 0.36 + (idx % 3) * 0.08, idx * 0.9]);
    });

    const stoneGeo = new THREE.CylinderGeometry(0.85, 0.95, 0.07, 7);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: "#7b827d",
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    const pavers = new THREE.InstancedMesh(stoneGeo, stoneMat, paverSpecs.length);
    pavers.receiveShadow = true;
    pavers.castShadow = false;
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const tint = new THREE.Color();

    paverSpecs.forEach(([x, z, sx, sz, rot], idx) => {
      const y = getWillowbrookHeight(x, z) + 0.015;
      pos.set(x, y, z);
      quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot);
      scl.set(sx, 1, sz);
      mat4.compose(pos, quat, scl);
      pavers.setMatrixAt(idx, mat4);
      const shade = 0.86 + ((idx * 17) % 10) * 0.028;
      tint.setRGB(shade * 0.96, shade * 1.0, shade * 0.95);
      pavers.setColorAt(idx, tint);
    });
    pavers.instanceMatrix.needsUpdate = true;
    if (pavers.instanceColor) pavers.instanceColor.needsUpdate = true;
    this.rootGroup.add(pavers);
    this.ownedGeometries.push(stoneGeo);
    this.ownedMaterials.push(stoneMat);

    // Village signpost pointing North (Woods) & East (Overlook)
    const sx = 4.6;
    const sz = -6.8;
    const sy = getWillowbrookHeight(sx, sz);
    const signGroup = new THREE.Group();
    signGroup.name = "WillowbrookSignpost";
    signGroup.position.set(sx, sy, sz);

    const woodMat = new THREE.MeshStandardMaterial({ color: "#61442e", roughness: 0.9, flatShading: true });
    const signBoardMat = new THREE.MeshStandardMaterial({ color: "#7b5a3c", roughness: 0.88, flatShading: true });
    this.ownedMaterials.push(woodMat, signBoardMat);

    const postGeo = new THREE.CylinderGeometry(0.08, 0.11, 2.25, 6);
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.y = 1.12;
    post.castShadow = true;
    signGroup.add(post);

    const boardGeo = new THREE.BoxGeometry(0.92, 0.24, 0.07);
    const northBoard = new THREE.Mesh(boardGeo, signBoardMat);
    northBoard.position.set(-0.22, 1.92, -0.14);
    northBoard.rotation.y = 1.28;
    northBoard.castShadow = true;
    signGroup.add(northBoard);

    const eastBoard = new THREE.Mesh(boardGeo, signBoardMat);
    eastBoard.position.set(0.28, 1.56, 0.08);
    eastBoard.rotation.y = -0.18;
    eastBoard.castShadow = true;
    signGroup.add(eastBoard);

    this.ownedGeometries.push(postGeo, boardGeo);
    this.rootGroup.add(signGroup);
    physics.addStaticCapsule([sx, sy + 0.9, sz], 0.24, 0.8);

    // Eastern Meadow Overlook bench
    const bx = 19.8;
    const bz = -5.5;
    const by = getWillowbrookHeight(bx, bz);
    const bench = new THREE.Group();
    bench.name = "EasternOverlookBench";
    bench.position.set(bx, by, bz);
    bench.rotation.y = -Math.PI / 2;

    const seatGeo = new THREE.BoxGeometry(1.75, 0.12, 0.52);
    const seat = new THREE.Mesh(seatGeo, signBoardMat);
    seat.position.y = 0.48;
    seat.castShadow = true;
    seat.receiveShadow = true;
    bench.add(seat);

    const legGeo = new THREE.BoxGeometry(0.14, 0.46, 0.44);
    for (const lx of [-0.66, 0.66]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(lx, 0.23, 0);
      leg.castShadow = true;
      bench.add(leg);
    }
    this.ownedGeometries.push(seatGeo, legGeo);
    this.rootGroup.add(bench);
    physics.addStaticBox([bx, by + 0.35, bz], [0.35, 0.38, 0.92], 0);
  }

  /**
   * Temporary misty-bramble fallen branch across the woodland trail entrance during Part 01.
   * Parts & removes its physics collider immediately when Kiro inspects the first blue glimmer!
   */
  private buildTrailEntranceGate(physics: PhysicsWorld): void {
    const gx = this.definition.trailGate.x;
    const gz = this.definition.trailGate.z;
    const gy = getWillowbrookHeight(gx, gz);

    const gateGroup = new THREE.Group();
    gateGroup.name = "Part01WoodlandTrailGate";
    gateGroup.position.set(gx, gy, gz);

    const barkMat = new THREE.MeshStandardMaterial({ color: "#4d392a", roughness: 0.94, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: "#3f6340", roughness: 0.95, flatShading: true });
    this.ownedMaterials.push(barkMat, mossMat);

    const logGeo = new THREE.CylinderGeometry(0.38, 0.48, 6.0, 8);
    logGeo.rotateZ(Math.PI / 2);
    const log = new THREE.Mesh(logGeo, barkMat);
    log.position.set(0, 0.42, 0);
    log.rotation.y = 0.08;
    log.castShadow = true;
    log.receiveShadow = true;
    gateGroup.add(log);

    const mossGeo = new THREE.DodecahedronGeometry(0.36, 0);
    for (const [mx, my, mz, ms] of [
      [-1.4, 0.68, 0.08, 1.05],
      [0.3, 0.72, -0.05, 1.15],
      [1.7, 0.64, 0.06, 0.95],
    ]) {
      const m = new THREE.Mesh(mossGeo, mossMat);
      m.position.set(mx, my, mz);
      m.scale.set(ms * 1.4, ms * 0.45, ms * 0.9);
      gateGroup.add(m);
    }

    this.ownedGeometries.push(logGeo, mossGeo);
    this.rootGroup.add(gateGroup);
    this.trailGateGroup = gateGroup;
    this.trailGateBody = physics.addStaticBox([gx, gy + 1.0, gz], [5.8, 1.35, 0.72], 0.08);
  }

  /**
   * Part 02 Woodland Trail Movement Challenge:
   * - 4 flat mossy stepping stones across the shallow woodland creek at (0.6, -51.6)
   * - 1 waist-low mossy fallen log across the main trail north of the creek (jumpable!)
   * - Accessible East Bypass at x = 6.8..8.2 remains 100% unobstructed and jump-free!
   */
  private buildWoodlandCreekCrossing(physics: PhysicsWorld): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: "#687474", roughness: 0.9, flatShading: true });
    const barkMat = new THREE.MeshStandardMaterial({ color: "#4e3929", roughness: 0.93, flatShading: true });
    const mossMat = new THREE.MeshStandardMaterial({ color: "#3d6941", roughness: 0.94, flatShading: true });
    this.ownedMaterials.push(stoneMat, barkMat, mossMat);

    // 4 stepping stones across the shallow creek (solid walkable cylinders!)
    const stoneGeo = new THREE.CylinderGeometry(0.76, 0.92, 0.56, 8);
    const stonePositions: [number, number][] = [
      [-0.2, -49.9],
      [0.35, -51.1],
      [0.95, -52.3],
      [1.45, -53.4],
    ];
    for (const [sx, sz] of stonePositions) {
      const bedY = getWillowbrookHeight(sx, sz);
      const topY = Math.max(bedY + 0.38, 0.94);
      const mesh = new THREE.Mesh(stoneGeo, stoneMat);
      mesh.position.set(sx, topY - 0.28, sz);
      mesh.rotation.y = sx * 2.1;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.rootGroup.add(mesh);
      physics.addStaticBox([sx, topY - 0.28, sz], [0.76, 0.28, 0.76], sx * 2.1);
    }

    // Jumpable low mossy fallen log spanning main trail at (1.5, -55.4) — easy hop, OR walk cleanly via East Bypass!
    const lx = 1.5;
    const lz = -55.4;
    const ly = getWillowbrookHeight(lx, lz);
    const logGeo = new THREE.CylinderGeometry(0.28, 0.34, 4.4, 8);
    logGeo.rotateZ(Math.PI / 2);
    const logMesh = new THREE.Mesh(logGeo, barkMat);
    logMesh.position.set(lx, ly + 0.26, lz);
    logMesh.rotation.y = 0.12;
    logMesh.castShadow = true;
    logMesh.receiveShadow = true;
    this.rootGroup.add(logMesh);

    const mossGeo = new THREE.DodecahedronGeometry(0.26, 0);
    const moss = new THREE.Mesh(mossGeo, mossMat);
    moss.position.set(lx - 0.6, ly + 0.48, lz);
    moss.scale.set(1.6, 0.38, 0.85);
    this.rootGroup.add(moss);

    physics.addStaticBox([lx, ly + 0.24, lz], [2.1, 0.28, 0.32], 0.12);
    this.ownedGeometries.push(stoneGeo, logGeo, mossGeo);
  }

  /**
   * Keeps the Broken River Bridge genuinely broken and physically uncrossable in Mission 01:
   * Kiro can walk right up onto the intact eastern abutment to view the snapped planks & river,
   * but cannot jump or glitch across the washed-out gap to the far western road!
   */
  private buildBrokenBridgeSafetyBounds(physics: PhysicsWorld): void {
    // Solid river-gorge gap blocker at x = -20.6 (right at the snapped center break!)
    physics.addStaticBox([-20.6, 2.0, 24.8], [0.65, 3.6, 9.5], 0);
    // Flanking west-side riverbank barriers along the deep gorge (z = 12..34)
    physics.addStaticBox([-19.9, 1.5, 16.5], [0.8, 3.2, 5.2], 0);
    physics.addStaticBox([-19.9, 1.5, 32.5], [0.8, 3.2, 4.8], 0);
  }

  /** Soft outer valley ridge boundaries so Kiro stays cleanly inside the crafted Mission 01 world. */
  private buildValleyEdgeSoftBounds(physics: PhysicsWorld): void {
    // South welcome road turnback behind spawn
    physics.addStaticBox([0, 2.2, 31.8], [26, 4.5, 1.0], 0);
    // East outer ridge (covers village + overlook + woodland trail + clearing)
    physics.addStaticBox([26.8, 4.5, -28.0], [1.2, 7.0, 68.0], 0);
    // West outer ridge along village & woodland glade (stops north of bridge approach at z = 14)
    physics.addStaticBox([-23.2, 4.5, -38.0], [1.2, 7.0, 56.0], 0);
    // North outer woods behind the Ancient Tree Clearing
    physics.addStaticBox([0, 4.5, -96.5], [28, 7.0, 1.4], 0);
  }

  /** Prompts when Kiro stands at the temporary Part 01 gate or inspects the Broken River Bridge. */
  getWorldLandmarkPrompt(
    playerPos: THREE.Vector3,
    glimmerInspected: boolean,
  ): { prompt: InteractionPrompt | null; nearBrokenBridge: boolean } {
    if (!glimmerInspected) {
      const g = this.definition.trailGate;
      const dx = playerPos.x - g.x;
      const dz = playerPos.z - g.z;
      if (dx * dx + dz * dz <= g.radius * g.radius) {
        return {
          prompt: {
            label: "Tangled Woodland Edge · Inspect the blue glimmer first",
            actionHint: "•",
            kind: "boundary",
          },
          nearBrokenBridge: false,
        };
      }
    }

    const b = this.definition.brokenBridge;
    const bx = playerPos.x - b.inspectPoint[0];
    const bz = playerPos.z - b.inspectPoint[2];
    if (bx * bx + bz * bz <= b.inspectRadius * b.inspectRadius) {
      return {
        prompt: {
          label: "Damaged River Bridge · Washed out (Repair awaits in Next Mission)",
          actionHint: "•",
          kind: "boundary",
        },
        nearBrokenBridge: true,
      };
    }

    return { prompt: null, nearBrokenBridge: false };
  }

  applyQuality(profile: QualityProfile, renderer: THREE.WebGLRenderer): void {
    this.viewDistanceScale = profile.viewDistanceScale;
    this.reducedMotion = profile.reducedMotion;
    this.terrainUniforms.uDetailStrength.value = profile.terrainDetailStrength;
    this.terrainUniforms.uAoStrength.value = profile.ambientOcclusionStrength;

    this.sky.applyQuality(profile, this.scene, this.definition.sky);
    this.sky.syncEnvironmentReflections(
      renderer,
      this.scene,
      profile.envReflections,
      profile.envIntensity,
    );
    this.starterLightstone.applyQuality(profile);
    this.officialLightstone.applyQuality(profile);
    this.firstGlimmer.applyQuality(profile);
    for (const g of this.trailGlimmers) g.applyQuality(profile);
    this.ancientSite.applyQuality(profile);
    this.lumi.applyQuality(profile);
    this.elderRowan.applyQuality(profile);
    this.atmosphereExtras.applyQuality(
      profile,
      this.definition.sky.fogColor,
      this.definition.sky.fogNear,
      this.definition.sky.fogFar,
    );
    this.vegetation.applyQuality(profile);
    this.grass.applyQuality(
      profile,
      this.definition.sky.fogColor,
      this.definition.sky.fogNear,
      this.definition.sky.fogFar,
    );
    this.wildlife.applyQuality(profile);

    for (const b of this.buildingLods) {
      b.lod0.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          (obj as THREE.Mesh).castShadow = b.castShadow && profile.shadowsEnabled;
        }
      });
    }
    const lampPower =
      profile.tier === "ultra" ? 2.55 : profile.tier === "high" ? 2.25 : 1.55;
    for (let i = 0; i < this.lampLights.length; i++) {
      this.lampLights[i].intensity = i < profile.dynamicLampLights ? lampPower : 0;
    }

    this.dawnMotes.visible = profile.tier !== "low";
    this.dawnMotesMat.opacity = profile.tier === "ultra" ? 0.52 : profile.tier === "high" ? 0.44 : 0.3;
    this.lodAccum = 1.0;
  }

  getActiveShadowCasters(): number {
    if (!this.sky.sunLight.castShadow) return 0;
    let count = 0;
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj.visible && obj.castShadow) {
        count += 1;
      }
    });
    return count;
  }

  getActiveParticleCount(): number {
    let trailParticles = 0;
    for (const g of this.trailGlimmers) {
      if (g.group.visible) trailParticles += g.getActiveParticleCount();
    }
    return (
      this.starterLightstone.getActiveParticleCount() +
      this.officialLightstone.getActiveParticleCount() +
      this.firstGlimmer.getActiveParticleCount() +
      trailParticles +
      this.ancientSite.getActiveParticleCount() +
      this.lumi.getActiveParticleCount() +
      this.atmosphereExtras.getActiveParticleCount() +
      (this.dawnMotes.visible ? DAWN_MOTE_COUNT : 0)
    );
  }

  getActiveWildlifeCount(): number {
    return this.wildlife.getActiveCount();
  }

  getBuildingLodCounts(): { lod0: number; lod1: number } {
    let lod0 = 0;
    let lod1 = 0;
    for (const b of this.buildingLods) {
      if (!b.lod1) continue;
      if (b.usingLod1) lod1 += 1;
      else lod0 += 1;
    }
    return { lod0, lod1 };
  }

  getWildlifeLodCounts(): { near: number; far: number } {
    return this.wildlife.getLodCounts();
  }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    playerFacingY: number,
    cameraPos: THREE.Vector3,
    freeCamActive = false,
  ): void {
    this.elapsed += dt;

    // 1. Rotate Old Windmill sails smoothly across LOD0 & LOD1
    if (!this.reducedMotion && this.windmillRotors.length > 0) {
      this.windmillAngle -= dt * 0.42;
      for (let i = 0; i < this.windmillRotors.length; i++) {
        this.windmillRotors[i].rotation.z = this.windmillAngle;
      }
    }

    // 2. Building & Bridge LOD0 <-> LOD1 switching with hysteresis
    this.lodAccum += dt;
    if (this.lodAccum >= 0.14) {
      this.lodAccum = 0;
      for (let i = 0; i < this.buildingLods.length; i++) {
        const b = this.buildingLods[i];
        if (!b.lod1) continue;
        const threshold = b.lodDistance * this.viewDistanceScale;
        const enterSq = (threshold + 2.5) ** 2;
        const exitSq = Math.max(8, threshold - 2.5) ** 2;
        const distSq = b.worldPos.distanceToSquared(cameraPos);
        if (!b.usingLod1 && distSq > enterSq) {
          b.usingLod1 = true;
          b.lod0.visible = false;
          b.lod1.visible = true;
        } else if (b.usingLod1 && distSq < exitSq) {
          b.usingLod1 = false;
          b.lod0.visible = true;
          b.lod1.visible = false;
        }
      }
    }

    // 3. Update trail glimmers gently
    for (const g of this.trailGlimmers) {
      if (g.group.visible) {
        g.update(dt, playerPos, false, "");
      }
    }

    // 4. Update sky, atmosphere extras, vegetation, grass, 6-species wildlife, Lumi & dawn motes
    this.sky.update(dt, freeCamActive ? cameraPos : playerPos, cameraPos);
    this.atmosphereExtras.update(dt);
    this.vegetation.update(dt, cameraPos, playerPos);
    this.grass.update(dt, playerPos, this.reducedMotion);
    this.wildlife.update(dt, cameraPos, playerPos);
    this.lumi.update(dt, playerPos, playerFacingY);

    if (this.dawnMotes.visible) {
      const posAttr = this.dawnMotes.geometry.getAttribute("position") as THREE.BufferAttribute;
      const spd = this.reducedMotion ? 0.08 : 0.35;
      for (let i = 0; i < DAWN_MOTE_COUNT; i++) {
        const bx = this.dawnMoteBase[i * 3];
        const by = this.dawnMoteBase[i * 3 + 1];
        const bz = this.dawnMoteBase[i * 3 + 2];
        posAttr.setXYZ(
          i,
          bx + Math.sin(this.elapsed * spd + i * 0.7) * 0.65,
          by + Math.sin(this.elapsed * spd * 1.3 + i * 1.1) * 0.25,
          bz + Math.cos(this.elapsed * spd * 0.8 + i * 0.5) * 0.55,
        );
      }
      posAttr.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.rootGroup);
    this.sky.dispose(this.scene);
    this.terrain.dispose();
    this.starterLightstone.dispose();
    this.officialLightstone.dispose();
    this.firstGlimmer.dispose();
    for (const g of this.trailGlimmers) g.dispose();
    this.ancientSite.dispose();
    this.lumi.dispose();
    this.elderRowan.dispose();
    this.atmosphereExtras.dispose();
    this.vegetation.dispose();
    this.grass.dispose();
    this.wildlife.dispose();
    this.dawnMotesMat.map?.dispose();
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
  }
}
