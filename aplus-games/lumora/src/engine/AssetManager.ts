import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  APLUS_CHECKPOINT_LOGO,
  NPC_ASSETS,
  QUEST_ASSETS,
  WILDLIFE_ASSETS,
  WILLOWBROOK_ASSETS,
} from "../config/assetRegistry";
import {
  ENVIRONMENT_ASSETS,
  KIRO_ASSET_PATH,
  KIRO_LOAD_WEIGHT,
  VEGETATION_ASSETS,
  type TreeBillboardSpec,
} from "../config/assets";
import type {
  EnvironmentAssetKey,
  NpcAssetKey,
  QuestAssetKey,
  VegetationAssetKey,
  WildlifeSpeciesKey,
  WillowbrookAssetKey,
} from "../types/game";

export interface LoadedEnvironmentAsset {
  key: EnvironmentAssetKey;
  scene: THREE.Group;
  primaryGeometry: THREE.BufferGeometry | null;
  primaryMaterial: THREE.Material | THREE.Material[] | null;
  colliderScene: THREE.Group | null;
}

export interface LoadedVegetationAsset {
  key: VegetationAssetKey;
  category: "tree" | "bush" | "flower" | "mushroom" | "plant" | "vine";
  scene: THREE.Group;
  primaryGeometry: THREE.BufferGeometry | null;
  primaryMaterial: THREE.MeshStandardMaterial | null;
  billboardTexture: THREE.Texture | null;
  billboardSpec: TreeBillboardSpec | null;
}

export interface LoadedWillowbrookAsset {
  key: WillowbrookAssetKey;
  lod0Scene: THREE.Group;
  lod1Scene: THREE.Group | null;
  colliderScene: THREE.Group;
  primaryGeometry: THREE.BufferGeometry | null;
  primaryMaterial: THREE.Material | THREE.Material[] | null;
}

export interface LoadedWildlifeAsset {
  species: WildlifeSpeciesKey;
  nearScene: THREE.Group | null;
  nearAnimations: THREE.AnimationClip[];
  farScene: THREE.Group | null;
  farAnimations: THREE.AnimationClip[];
}

export interface LoadedCharacterAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export interface LoadedQuestAsset {
  key: QuestAssetKey;
  scene: THREE.Group;
}

export class AssetManager {
  private readonly loader = new GLTFLoader();
  private readonly envCache = new Map<EnvironmentAssetKey, LoadedEnvironmentAsset>();
  private readonly vegCache = new Map<VegetationAssetKey, LoadedVegetationAsset>();
  private readonly wbCache = new Map<WillowbrookAssetKey, LoadedWillowbrookAsset>();
  private readonly questCache = new Map<QuestAssetKey, LoadedQuestAsset>();
  private readonly npcCache = new Map<NpcAssetKey, LoadedCharacterAsset>();
  private readonly wildlifeCache = new Map<WildlifeSpeciesKey, LoadedWildlifeAsset>();
  private readonly brandTextures = new Map<string, THREE.Texture>();
  private readonly inFlight = new Map<string, Promise<unknown>>();
  private characterAsset: LoadedCharacterAsset | null = null;
  private totalBytesLoaded = 0;

  getTotalBytesLoaded(): number {
    return this.totalBytesLoaded;
  }

  private deduplicate<T>(cacheKey: string, factory: () => Promise<T>): Promise<T> {
    const existing = this.inFlight.get(cacheKey);
    if (existing) return existing as Promise<T>;
    const promise = factory().finally(() => {
      this.inFlight.delete(cacheKey);
    });
    this.inFlight.set(cacheKey, promise);
    return promise;
  }

  async ensureKiro(): Promise<LoadedCharacterAsset> {
    if (this.characterAsset) return this.characterAsset;
    return this.deduplicate("kiro", async () => {
      const gltf = await this.loadGltf(KIRO_ASSET_PATH);
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          this.prepareMaterial(mesh.material, false);
        }
      });
      this.characterAsset = {
        scene: gltf.scene,
        animations: gltf.animations,
      };
      return this.characterAsset;
    });
  }

  async ensureBrandLogoTexture(): Promise<THREE.Texture> {
    const cached = this.brandTextures.get(APLUS_CHECKPOINT_LOGO.id);
    if (cached) return cached;
    return this.deduplicate(APLUS_CHECKPOINT_LOGO.id, async () => {
      const tex = await this.loadTexture(APLUS_CHECKPOINT_LOGO.path, {
        anisotropy: 8,
        mipmaps: true,
      });
      this.brandTextures.set(APLUS_CHECKPOINT_LOGO.id, tex);
      return tex;
    });
  }

  getBrandLogoTexture(): THREE.Texture | null {
    return this.brandTextures.get(APLUS_CHECKPOINT_LOGO.id) ?? null;
  }

  /** Streams a Mission 01 NPC (`Elder_Rowan` or `Lumi`) on demand with deduplication. */
  async ensureNpc(key: NpcAssetKey): Promise<LoadedCharacterAsset> {
    const cached = this.npcCache.get(key);
    if (cached) return cached;
    return this.deduplicate(`npc_${key}`, async () => {
      const spec = NPC_ASSETS[key];
      const gltf = await this.loadGltf(spec.path);
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = key === "Elder_Rowan";
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          this.prepareMaterial(mesh.material, false);
          if (key === "Lumi" && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = mesh.material as THREE.MeshStandardMaterial;
            std.emissive.set("#36d9eb");
            std.emissiveIntensity = 0.55;
            std.roughness = 0.35;
          }
        }
      });
      const loaded: LoadedCharacterAsset = {
        scene: gltf.scene,
        animations: gltf.animations,
      };
      this.npcCache.set(key, loaded);
      return loaded;
    });
  }

  /** Streams a Mission 01 Quest Object GLB (`Ancient_Magical_Lantern`, fragments, `Ancient_Map`) on demand. */
  async ensureQuestAsset(key: QuestAssetKey): Promise<LoadedQuestAsset> {
    const cached = this.questCache.get(key);
    if (cached) return cached;
    return this.deduplicate(`quest_${key}`, async () => {
      const spec = QUEST_ASSETS[key];
      const gltf = await this.loadGltf(spec.path);
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = key === "Ancient_Magical_Lantern" || key === "Ancient_Map";
          mesh.receiveShadow = true;
          const hasVc = Boolean(mesh.geometry.getAttribute("color"));
          this.prepareMaterial(mesh.material, hasVc);
          if (key.startsWith("Ancient_Magical_Lantern") && (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = mesh.material as THREE.MeshStandardMaterial;
            if (std.emissiveMap) {
              std.emissive.set("#52f0ff");
              std.emissiveIntensity = 1.1;
            }
          }
        }
      });
      const loaded: LoadedQuestAsset = { key, scene: gltf.scene };
      this.questCache.set(key, loaded);
      return loaded;
    });
  }

  /**
   * Loads core Mission 01 Willowbrook startup bundle cleanly (~7.9 MB initial payload).
   * NPCs (`Elder_Rowan`, `Lumi`), quest objects (`Ancient_Magical_Lantern`, fragments), and
   * wildlife stream asynchronously in the background right after startup so launch stays fast!
   */
  async loadMission01Core(
    requiredVegKeys: VegetationAssetKey[],
    onProgress: (ratio: number, label: string) => void,
  ): Promise<{
    character: LoadedCharacterAsset;
    willowbrook: Map<WillowbrookAssetKey, LoadedWillowbrookAsset>;
    vegetation: Map<VegetationAssetKey, LoadedVegetationAsset>;
    brandLogo: THREE.Texture;
  }> {
    const wbKeys = Object.keys(WILLOWBROOK_ASSETS) as WillowbrookAssetKey[];
    const uniqueVeg = Array.from(new Set(requiredVegKeys));

    let totalWeight = KIRO_LOAD_WEIGHT + 4; // Kiro + AplusIcon + Ancient_Map
    for (const key of wbKeys) {
      const cfg = WILLOWBROOK_ASSETS[key];
      totalWeight += cfg.weight + (cfg.lod1Path ? 1 : 0) + 1;
    }
    for (const key of uniqueVeg) {
      const cfg = VEGETATION_ASSETS[key];
      totalWeight += cfg.weight + (cfg.billboard ? 1 : 0);
    }

    let completedWeight = 0;
    const report = (delta: number, label: string) => {
      completedWeight += delta;
      onProgress(Math.min(1, completedWeight / totalWeight), label);
    };

    onProgress(0.02, "Awakening Kiro at dawn...");
    const character = await this.ensureKiro();
    report(KIRO_LOAD_WEIGHT, "Preparing Willowbrook village...");

    const brandLogo = await this.ensureBrandLogoTexture();
    report(2, "Preparing A Plus Lightstone emblem...");

    await Promise.all([
      this.ensureQuestAsset("Ancient_Map").then(() => report(2, "Preparing regional map...")),
      ...wbKeys.map(async (key) => {
        const cfg = WILLOWBROOK_ASSETS[key];
        if (this.wbCache.has(key)) {
          report(cfg.weight + (cfg.lod1Path ? 1 : 0) + 1, `Prepared ${cfg.label}`);
          return;
        }
        const lod0Gltf = await this.loadGltf(cfg.lod0Path);
        let primaryGeometry: THREE.BufferGeometry | null = null;
        let primaryMaterial: THREE.Material | THREE.Material[] | null = null;

        lod0Gltf.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = cfg.castShadow;
            mesh.receiveShadow = cfg.receiveShadow;
            const hasVertexColors = Boolean(mesh.geometry.getAttribute("color"));
            this.prepareMaterial(mesh.material, hasVertexColors, true);
            if (!primaryGeometry) {
              primaryGeometry = mesh.geometry;
              primaryMaterial = mesh.material;
            }
          }
        });
        report(cfg.weight, `Building ${cfg.label}...`);

        let lod1Scene: THREE.Group | null = null;
        if (cfg.lod1Path) {
          const lod1Gltf = await this.loadGltf(cfg.lod1Path);
          lod1Gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.castShadow = false;
              mesh.receiveShadow = cfg.receiveShadow;
              const hasVertexColors = Boolean(mesh.geometry.getAttribute("color"));
              this.prepareMaterial(mesh.material, hasVertexColors, true);
            }
          });
          lod1Scene = lod1Gltf.scene;
          report(1, `Prepared distant LOD for ${cfg.label}`);
        }

        const colGltf = await this.loadGltf(cfg.colliderPath);
        report(1, `Prepared physics for ${cfg.label}`);

        this.wbCache.set(key, {
          key,
          lod0Scene: lod0Gltf.scene,
          lod1Scene,
          colliderScene: colGltf.scene,
          primaryGeometry,
          primaryMaterial,
        });
      }),
      ...uniqueVeg.map((key) => this.loadVegetationEntry(key, report)),
    ]);

    onProgress(1, "Entering Willowbrook...");
    return {
      character,
      willowbrook: this.wbCache,
      vegetation: this.vegCache,
      brandLogo,
    };
  }

  /**
   * Streams verified wildlife species asynchronously on demand.
   * Medium loads LOD1 only; High/Ultra loads LOD0 + LOD1; Low loads zero wildlife.
   */
  async ensureWildlifeSpecies(
    species: WildlifeSpeciesKey,
    includeNearLod: boolean,
  ): Promise<LoadedWildlifeAsset> {
    const spec = WILDLIFE_ASSETS[species];
    let entry = this.wildlifeCache.get(species);
    if (!entry) {
      entry = {
        species,
        nearScene: null,
        nearAnimations: [],
        farScene: null,
        farAnimations: [],
      };
      this.wildlifeCache.set(species, entry);
    }

    const tasks: Promise<void>[] = [];
    if (!entry.farScene) {
      tasks.push(
        this.deduplicate(`wildlife_${species}_far`, async () => {
          const gltf = await this.loadGltf(spec.farPath);
          this.prepareWildlifeScene(gltf.scene, species === "Deer");
          entry!.farScene = gltf.scene;
          entry!.farAnimations = gltf.animations;
        }),
      );
    }
    if (includeNearLod && !entry.nearScene) {
      tasks.push(
        this.deduplicate(`wildlife_${species}_near`, async () => {
          const gltf = await this.loadGltf(spec.nearPath);
          this.prepareWildlifeScene(gltf.scene, species === "Deer");
          entry!.nearScene = gltf.scene;
          entry!.nearAnimations = gltf.animations;
        }),
      );
    }

    if (tasks.length > 0) {
      await Promise.all(tasks);
    }
    return entry;
  }

  private prepareWildlifeScene(scene: THREE.Group, castShadow: boolean): void {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        mesh.frustumCulled = true;
        this.prepareMaterial(mesh.material, false);
      }
    });
  }

  /** Preserved loader for the separate Skyway floating-island prototype (`?scene=skyway`). */
  async loadAll(
    requiredEnvKeys: EnvironmentAssetKey[],
    requiredVegKeys: VegetationAssetKey[],
    onProgress: (ratio: number, label: string) => void,
  ): Promise<{
    character: LoadedCharacterAsset;
    env: Map<EnvironmentAssetKey, LoadedEnvironmentAsset>;
    vegetation: Map<VegetationAssetKey, LoadedVegetationAsset>;
  }> {
    const uniqueEnv = Array.from(new Set(requiredEnvKeys));
    const uniqueVeg = Array.from(new Set(requiredVegKeys));

    let totalWeight = KIRO_LOAD_WEIGHT;
    for (const key of uniqueEnv) {
      const cfg = ENVIRONMENT_ASSETS[key];
      totalWeight += cfg.weight + (cfg.colliderPath ? 1 : 0);
    }
    for (const key of uniqueVeg) {
      const cfg = VEGETATION_ASSETS[key];
      totalWeight += cfg.weight + (cfg.billboard ? 1 : 0);
    }

    let completedWeight = 0;
    const report = (delta: number, label: string) => {
      completedWeight += delta;
      onProgress(Math.min(1, completedWeight / totalWeight), label);
    };

    onProgress(0.02, "Awakening Kiro...");
    const character = await this.ensureKiro();
    report(KIRO_LOAD_WEIGHT, "Building floating islands...");

    await Promise.all([
      ...uniqueEnv.map(async (key) => {
        if (this.envCache.has(key)) {
          const cfg = ENVIRONMENT_ASSETS[key];
          report(cfg.weight + (cfg.colliderPath ? 1 : 0), `Prepared ${key}`);
          return;
        }
        const cfg = ENVIRONMENT_ASSETS[key];
        const visualGltf = await this.loadGltf(cfg.visualPath);
        let primaryGeometry: THREE.BufferGeometry | null = null;
        let primaryMaterial: THREE.Material | THREE.Material[] | null = null;

        visualGltf.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = cfg.castShadow;
            mesh.receiveShadow = cfg.receiveShadow;
            const hasVertexColors = Boolean(mesh.geometry.getAttribute("color"));
            this.prepareMaterial(mesh.material, hasVertexColors);
            if (!primaryGeometry) {
              primaryGeometry = mesh.geometry;
              primaryMaterial = mesh.material;
            }
          }
        });
        report(cfg.weight, `Loaded ${key.replace(/^\d+_/, "").replaceAll("_", " ")}`);

        let colliderScene: THREE.Group | null = null;
        if (cfg.colliderPath) {
          const colGltf = await this.loadGltf(cfg.colliderPath);
          colliderScene = colGltf.scene;
          report(1, `Prepared physics for ${key.replace(/^\d+_/, "").replaceAll("_", " ")}`);
        }

        this.envCache.set(key, {
          key,
          scene: visualGltf.scene,
          primaryGeometry,
          primaryMaterial,
          colliderScene,
        });
      }),
      ...uniqueVeg.map((key) => this.loadVegetationEntry(key, report)),
    ]);

    onProgress(1, "Opening Lumora skyway...");
    return {
      character,
      env: this.envCache,
      vegetation: this.vegCache,
    };
  }

  private async loadVegetationEntry(
    key: VegetationAssetKey,
    report: (delta: number, label: string) => void,
  ): Promise<void> {
    if (this.vegCache.has(key)) {
      const cfg = VEGETATION_ASSETS[key];
      report(cfg.weight + (cfg.billboard ? 1 : 0), `Prepared ${key}`);
      return;
    }
    const cfg = VEGETATION_ASSETS[key];
    const gltf = await this.loadGltf(cfg.visualPath);
    let primaryGeometry: THREE.BufferGeometry | null = null;
    let primaryMaterial: THREE.MeshStandardMaterial | null = null;

    gltf.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = cfg.castShadow;
        mesh.receiveShadow = cfg.receiveShadow;
        const hasVertexColors = Boolean(mesh.geometry.getAttribute("color"));
        this.prepareMaterial(mesh.material, hasVertexColors);
        if (!primaryGeometry) {
          primaryGeometry = mesh.geometry;
          const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          primaryMaterial = mat as THREE.MeshStandardMaterial;
        }
      }
    });
    report(cfg.weight, `Growing ${key.replaceAll("_", " ")}...`);

    let billboardTexture: THREE.Texture | null = null;
    if (cfg.billboard) {
      billboardTexture = await this.loadTexture(cfg.billboard.texturePath);
      report(1, `Prepared distant billboard for ${key.replaceAll("_", " ")}`);
    }

    this.vegCache.set(key, {
      key,
      category: cfg.category,
      scene: gltf.scene,
      primaryGeometry,
      primaryMaterial,
      billboardTexture,
      billboardSpec: cfg.billboard ?? null,
    });
  }

  private async loadGltf(path: string): Promise<GLTF> {
    const resolvedUrl = new URL(path, window.location.href).href;
    const response = await fetch(resolvedUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch 3D asset (${response.status}): ${path}`);
    }
    const buffer = await response.arrayBuffer();
    this.totalBytesLoaded += buffer.byteLength;
    return await new Promise<GLTF>((resolve, reject) => {
      this.loader.parse(buffer, "", resolve, reject);
    });
  }

  private async loadTexture(
    path: string,
    opts?: { anisotropy?: number; mipmaps?: boolean },
  ): Promise<THREE.Texture> {
    const resolvedUrl = new URL(path, window.location.href).href;
    const response = await fetch(resolvedUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch texture (${response.status}): ${path}`);
    }
    const blob = await response.blob();
    this.totalBytesLoaded += blob.size;
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Failed to decode image: ${path}`));
        el.src = objectUrl;
      });
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      if (opts?.anisotropy) tex.anisotropy = opts.anisotropy;
      if (opts?.mipmaps !== undefined) {
        tex.generateMipmaps = opts.mipmaps;
      }
      tex.needsUpdate = true;
      return tex;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  private prepareMaterial(
    material: THREE.Material | THREE.Material[],
    hasVertexColors: boolean,
    tuneWarmWindowEmissive = false,
  ): void {
    const list = Array.isArray(material) ? material : [material];
    for (const mat of list) {
      if (hasVertexColors && "vertexColors" in mat) {
        (mat as THREE.MeshStandardMaterial).vertexColors = true;
      }
      if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.map) {
          std.map.colorSpace = THREE.SRGBColorSpace;
          std.map.anisotropy = 4;
        }
        if (
          tuneWarmWindowEmissive &&
          (std.name.toLowerCase().includes("emissive") ||
            std.name.toLowerCase().includes("window") ||
            std.emissive.r + std.emissive.g + std.emissive.b > 0.4)
        ) {
          std.emissive.set("#ffaa48");
          std.emissiveIntensity = 1.95;
          std.roughness = 0.28;
        }
        std.needsUpdate = true;
      }
    }
  }

  getEnvironmentAsset(key: EnvironmentAssetKey): LoadedEnvironmentAsset {
    const found = this.envCache.get(key);
    if (!found) throw new Error(`Environment asset not loaded: ${key}`);
    return found;
  }

  getWillowbrookAsset(key: WillowbrookAssetKey): LoadedWillowbrookAsset {
    const found = this.wbCache.get(key);
    if (!found) throw new Error(`Willowbrook asset not loaded: ${key}`);
    return found;
  }

  getQuestAsset(key: QuestAssetKey): LoadedQuestAsset | null {
    return this.questCache.get(key) ?? null;
  }

  getVegetationAsset(key: VegetationAssetKey): LoadedVegetationAsset {
    const found = this.vegCache.get(key);
    if (!found) throw new Error(`Vegetation asset not loaded: ${key}`);
    return found;
  }

  getAllVegetationAssets(): Map<VegetationAssetKey, LoadedVegetationAsset> {
    return this.vegCache;
  }

  getCharacterAsset(): LoadedCharacterAsset {
    if (!this.characterAsset) throw new Error("Character asset not loaded");
    return this.characterAsset;
  }

  dispose(): void {
    const disposeGroup = (group: THREE.Group | null) => {
      if (!group) return;
      group.traverse((obj) => {
        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
          (obj as THREE.SkinnedMesh).skeleton?.dispose();
        }
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial;
            std.map?.dispose();
            std.normalMap?.dispose();
            std.roughnessMap?.dispose();
            std.emissiveMap?.dispose();
            mat.dispose();
          }
        }
      });
    };

    for (const entry of this.envCache.values()) {
      disposeGroup(entry.scene);
      disposeGroup(entry.colliderScene);
    }
    this.envCache.clear();

    for (const entry of this.wbCache.values()) {
      disposeGroup(entry.lod0Scene);
      disposeGroup(entry.lod1Scene);
      disposeGroup(entry.colliderScene);
    }
    this.wbCache.clear();

    for (const entry of this.questCache.values()) {
      disposeGroup(entry.scene);
    }
    this.questCache.clear();

    for (const entry of this.npcCache.values()) {
      disposeGroup(entry.scene);
    }
    this.npcCache.clear();

    for (const entry of this.vegCache.values()) {
      disposeGroup(entry.scene);
      entry.billboardTexture?.dispose();
    }
    this.vegCache.clear();

    for (const entry of this.wildlifeCache.values()) {
      disposeGroup(entry.nearScene);
      disposeGroup(entry.farScene);
    }
    this.wildlifeCache.clear();

    for (const tex of this.brandTextures.values()) {
      tex.dispose();
    }
    this.brandTextures.clear();

    if (this.characterAsset) {
      disposeGroup(this.characterAsset.scene);
      this.characterAsset = null;
    }
  }
}
