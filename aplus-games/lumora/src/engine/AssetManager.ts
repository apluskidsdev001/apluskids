import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  ENVIRONMENT_ASSETS,
  KIRO_ASSET_PATH,
  KIRO_LOAD_WEIGHT,
  VEGETATION_ASSETS,
  type TreeBillboardSpec,
} from "../config/assets";
import type { EnvironmentAssetKey, VegetationAssetKey } from "../types/game";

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

export interface LoadedCharacterAsset {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

export class AssetManager {
  private readonly loader = new GLTFLoader();
  private readonly envCache = new Map<EnvironmentAssetKey, LoadedEnvironmentAsset>();
  private readonly vegCache = new Map<VegetationAssetKey, LoadedVegetationAsset>();
  private characterAsset: LoadedCharacterAsset | null = null;
  private totalBytesLoaded = 0;

  getTotalBytesLoaded(): number {
    return this.totalBytesLoaded;
  }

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
    if (!this.characterAsset) {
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
    }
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
      ...uniqueVeg.map(async (key) => {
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
      }),
    ]);

    onProgress(1, "Opening Lumora skyway...");
    return {
      character: this.characterAsset,
      env: this.envCache,
      vegetation: this.vegCache,
    };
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

  private async loadTexture(path: string): Promise<THREE.Texture> {
    const resolvedUrl = new URL(path, window.location.href).href;
    const response = await fetch(resolvedUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch billboard texture (${response.status}): ${path}`);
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
      tex.needsUpdate = true;
      return tex;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  private prepareMaterial(material: THREE.Material | THREE.Material[], hasVertexColors: boolean): void {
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
        std.needsUpdate = true;
      }
    }
  }

  getEnvironmentAsset(key: EnvironmentAssetKey): LoadedEnvironmentAsset {
    const found = this.envCache.get(key);
    if (!found) {
      throw new Error(`Environment asset not loaded: ${key}`);
    }
    return found;
  }

  getVegetationAsset(key: VegetationAssetKey): LoadedVegetationAsset {
    const found = this.vegCache.get(key);
    if (!found) {
      throw new Error(`Vegetation asset not loaded: ${key}`);
    }
    return found;
  }

  getAllVegetationAssets(): Map<VegetationAssetKey, LoadedVegetationAsset> {
    return this.vegCache;
  }

  getCharacterAsset(): LoadedCharacterAsset {
    if (!this.characterAsset) {
      throw new Error("Character asset not loaded");
    }
    return this.characterAsset;
  }

  dispose(): void {
    const disposeGroup = (group: THREE.Group | null) => {
      if (!group) return;
      group.traverse((obj) => {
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

    for (const entry of this.vegCache.values()) {
      disposeGroup(entry.scene);
      entry.billboardTexture?.dispose();
    }
    this.vegCache.clear();

    if (this.characterAsset) {
      disposeGroup(this.characterAsset.scene);
      this.characterAsset = null;
    }
  }
}
