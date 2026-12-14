import type { QualityPreset, ResolvedQuality } from "../types/game";

export interface QualityProfile {
  tier: ResolvedQuality;
  maxPixelRatio: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  shadowFrustumHalf: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  envReflections: boolean;
  terrainDetailStrength: number;
  ambientOcclusionStrength: number;
  grassDensity: number;
  flowerDensity: number;
  grassFadeStart: number;
  grassFadeEnd: number;
  grassPlayerBend: boolean;
  butterflies: number;
  fireflies: number;
  pollenCount: number;
  fallingLeaves: number;
  birds: number;
  sunbeams: number;
  waterQuality: "simple" | "stylized" | "rich";
  cloudClusters: number;
  treeLodDistance: number;
  bushLodDistance: number;
  fogScale: number;
  portalSparkles: number;
}

const PROFILES: Record<ResolvedQuality, QualityProfile> = {
  low: {
    tier: "low",
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    shadowMapSize: 512,
    shadowFrustumHalf: 15,
    bloomEnabled: false,
    bloomStrength: 0,
    bloomRadius: 0,
    bloomThreshold: 1.2,
    envReflections: false,
    terrainDetailStrength: 0.25,
    ambientOcclusionStrength: 0.15,
    grassDensity: 0.14,
    flowerDensity: 0,
    grassFadeStart: 14,
    grassFadeEnd: 24,
    grassPlayerBend: false,
    butterflies: 0,
    fireflies: 12,
    pollenCount: 16,
    fallingLeaves: 0,
    birds: 0,
    sunbeams: 0,
    waterQuality: "simple",
    cloudClusters: 8,
    treeLodDistance: 17,
    bushLodDistance: 16,
    fogScale: 0.85,
    portalSparkles: 16,
  },
  medium: {
    tier: "medium",
    maxPixelRatio: 1.5,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    shadowFrustumHalf: 17,
    bloomEnabled: true,
    bloomStrength: 0.22,
    bloomRadius: 0.45,
    bloomThreshold: 1.12,
    envReflections: false,
    terrainDetailStrength: 0.72,
    ambientOcclusionStrength: 0.55,
    grassDensity: 0.5,
    flowerDensity: 0,
    grassFadeStart: 22,
    grassFadeEnd: 38,
    grassPlayerBend: false,
    butterflies: 10,
    fireflies: 34,
    pollenCount: 38,
    fallingLeaves: 24,
    birds: 5,
    sunbeams: 3,
    waterQuality: "stylized",
    cloudClusters: 14,
    treeLodDistance: 34,
    bushLodDistance: 26,
    fogScale: 1.0,
    portalSparkles: 32,
  },
  high: {
    tier: "high",
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    shadowMapSize: 2048,
    shadowFrustumHalf: 19,
    bloomEnabled: true,
    bloomStrength: 0.32,
    bloomRadius: 0.52,
    bloomThreshold: 1.08,
    envReflections: true,
    terrainDetailStrength: 1.0,
    ambientOcclusionStrength: 1.0,
    grassDensity: 1.0,
    flowerDensity: 0,
    grassFadeStart: 30,
    grassFadeEnd: 56,
    grassPlayerBend: true,
    butterflies: 22,
    fireflies: 64,
    pollenCount: 72,
    fallingLeaves: 54,
    birds: 9,
    sunbeams: 6,
    waterQuality: "rich",
    cloudClusters: 20,
    treeLodDistance: 54,
    bushLodDistance: 40,
    fogScale: 1.15,
    portalSparkles: 48,
  },
};

export class QualityManager {
  private preset: QualityPreset;
  private resolved: ResolvedQuality;
  private adaptiveScale = 1.0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private sampleElapsed = 0;
  private lowFpsStreak = 0;
  private highFpsStreak = 0;
  private upgradeCooldown = 0;
  private onChangeCallback: ((profile: QualityProfile, pixelRatio: number) => void) | null = null;

  constructor(initialPreset: QualityPreset) {
    this.preset = initialPreset;
    this.resolved = initialPreset === "auto" ? this.detectHardwareTier() : initialPreset;
  }

  private detectHardwareTier(): ResolvedQuality {
    const isCoarsePointer =
      typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    const cores = navigator.hardwareConcurrency ?? 4;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
    const minDim = Math.min(window.innerWidth || 1280, window.innerHeight || 720);

    if (isCoarsePointer) {
      if (memory <= 3 || cores <= 4 || minDim < 400) return "low";
      return "medium";
    }
    if (cores >= 6 && memory >= 6) return "high";
    if (cores <= 2 || memory <= 2) return "low";
    return "medium";
  }

  onChange(cb: (profile: QualityProfile, pixelRatio: number) => void): void {
    this.onChangeCallback = cb;
  }

  setPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.adaptiveScale = 1.0;
    this.lowFpsStreak = 0;
    this.highFpsStreak = 0;
    this.upgradeCooldown = 0;
    this.resolved = preset === "auto" ? this.detectHardwareTier() : preset;
    this.emitChange();
  }

  getPreset(): QualityPreset {
    return this.preset;
  }

  getProfile(): QualityProfile {
    return PROFILES[this.resolved];
  }

  getPixelRatio(): number {
    const nativeDpr = Math.max(1, window.devicePixelRatio || 1);
    const maxDpr = PROFILES[this.resolved].maxPixelRatio;
    return Math.max(0.75, Math.min(nativeDpr, maxDpr) * this.adaptiveScale);
  }

  /**
   * Adapts resolution & quality smoothly with hysteresis ONLY when preset === "auto".
   * Manual Low / Medium / High presets remain strictly locked until the user changes them.
   */
  recordFrame(dtSeconds: number): void {
    if (this.preset !== "auto" || dtSeconds <= 0 || dtSeconds > 0.25) return;

    if (this.upgradeCooldown > 0) {
      this.upgradeCooldown = Math.max(0, this.upgradeCooldown - dtSeconds);
    }

    this.fpsAccum += 1 / dtSeconds;
    this.fpsSamples += 1;
    this.sampleElapsed += dtSeconds;

    if (this.sampleElapsed < 2.5) return;
    const avgFps = this.fpsAccum / Math.max(1, this.fpsSamples);
    this.fpsAccum = 0;
    this.fpsSamples = 0;
    this.sampleElapsed = 0;

    if (avgFps < 34) {
      this.lowFpsStreak += 1;
      this.highFpsStreak = 0;
      if (this.lowFpsStreak >= 2) {
        this.lowFpsStreak = 0;
        this.upgradeCooldown = 10.0;
        if (this.adaptiveScale > 0.8) {
          this.adaptiveScale = Math.max(0.75, this.adaptiveScale - 0.15);
          this.emitChange();
        } else if (this.resolved === "high") {
          this.resolved = "medium";
          this.adaptiveScale = 1.0;
          this.emitChange();
        } else if (this.resolved === "medium") {
          this.resolved = "low";
          this.adaptiveScale = 1.0;
          this.emitChange();
        }
      }
    } else if (avgFps > 55 && this.upgradeCooldown <= 0) {
      this.highFpsStreak += 1;
      this.lowFpsStreak = 0;
      if (this.highFpsStreak >= 4) {
        this.highFpsStreak = 0;
        if (this.adaptiveScale < 0.98) {
          this.adaptiveScale = Math.min(1.0, this.adaptiveScale + 0.12);
          this.emitChange();
        } else if (this.resolved === "low") {
          this.resolved = "medium";
          this.emitChange();
        } else if (this.resolved === "medium" && !window.matchMedia?.("(pointer: coarse)").matches) {
          this.resolved = "high";
          this.emitChange();
        }
      }
    } else {
      this.lowFpsStreak = 0;
      this.highFpsStreak = 0;
    }
  }

  private emitChange(): void {
    this.onChangeCallback?.(this.getProfile(), this.getPixelRatio());
  }
}
