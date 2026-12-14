export type Vec3Tuple = [number, number, number];

export type GameMode =
  | "loading"
  | "title"
  | "playing"
  | "paused"
  | "completed"
  | "unsupported";

export type QualityPreset = "auto" | "low" | "medium" | "high";
export type ResolvedQuality = "low" | "medium" | "high";

export type KiroClipName =
  | "Idle"
  | "Walk"
  | "Run"
  | "Jump"
  | "Fall"
  | "Land"
  | "FallFlat"
  | "InjuredIdle"
  | "Victory"
  | "Climb"
  | "FreehangClimb"
  | "RopeClimb"
  | "Fly"
  | "Slide"
  | "Interact"
  | "HitReaction"
  | "GetUp"
  | "HangIdle"
  | "CrouchIdle"
  | "CrouchWalk";

export type EnvironmentAssetKey =
  | "01_Island_Large"
  | "02_Island_Medium"
  | "03_Island_Small"
  | "04_Ramp"
  | "05_Cliff"
  | "06_Tree_Amber"
  | "07_Bush"
  | "08_Rope_Bridge"
  | "09_Coin"
  | "10_Exit_Portal";

export type TreeVarietyKey =
  | "Tree_Emerald"
  | "Tree_Blossom"
  | "Tree_Golden_Umbrella"
  | "Tree_Moonwillow"
  | "Tree_Cloudpine"
  | "06_Tree_Amber";

export type BushVarietyKey = "Bush_Emerald" | "Bush_Berry" | "Bush_Blossom";

export type FlowerVarietyKey =
  | "Flower_Daisy"
  | "Flower_Sunburst"
  | "Flower_Lavender"
  | "Flower_Azure";

export type MushroomVarietyKey =
  | "Mushroom_Red"
  | "Mushroom_Golden"
  | "Mushroom_Amethyst"
  | "Mushroom_Cluster";

export type GroundPlantVarietyKey = "Plant_Fern" | "Plant_Broadleaf" | "Plant_Grass_Tuft";

export type VegetationAssetKey =
  | Exclude<TreeVarietyKey, "06_Tree_Amber">
  | BushVarietyKey
  | FlowerVarietyKey
  | MushroomVarietyKey
  | GroundPlantVarietyKey
  | "Plant_Hanging_Vine";

export type ControlAction =
  | "moveForward"
  | "moveBackward"
  | "moveLeft"
  | "moveRight"
  | "jump"
  | "run"
  | "crouch"
  | "interact"
  | "pause";

export interface KeyBindingSlot {
  primary: string;
  secondary?: string;
}

export type KeyBindings = Record<ControlAction, KeyBindingSlot>;

export interface MobileControlSettings {
  joystickSize: number; // 0.75 - 1.35
  joystickOpacity: number; // 0.35 - 1.0
  touchSensitivity: number; // 0.4 - 2.2
  leftHanded: boolean;
  showOnDesktop: boolean;
}

export interface TerrainPlacement {
  id: string;
  asset:
    | "01_Island_Large"
    | "02_Island_Medium"
    | "03_Island_Small"
    | "04_Ramp"
    | "05_Cliff"
    | "08_Rope_Bridge";
  position: Vec3Tuple;
  rotationY?: number;
  scale?: Vec3Tuple;
  /** Optional subtle invisible guardrails along bridge sides to keep kid-friendly footing. */
  bridgeGuards?: boolean;
  /** Optional tag marking climbable face foundation for future levels. */
  climbable?: boolean;
  /** Decorative distant islands rendered without physics colliders. */
  decorativeOnly?: boolean;
}

export interface PropInstancePlacement {
  position: Vec3Tuple;
  rotationY?: number;
  scale?: number;
  variety?: TreeVarietyKey | BushVarietyKey;
}

export interface VinePlacement {
  position: Vec3Tuple;
  rotationY?: number;
  scale?: number;
}

export interface CoinPlacement {
  id: string;
  position: Vec3Tuple;
}

export interface CheckpointPlacement {
  id: string;
  name: string;
  position: Vec3Tuple;
  spawnOffset?: Vec3Tuple;
  facingY?: number;
}

export interface ClimbVolumeDefinition {
  id: string;
  position: Vec3Tuple;
  halfExtents: Vec3Tuple;
  facingNormal: Vec3Tuple;
  topY: number;
}

export interface PortalPlacement {
  position: Vec3Tuple;
  rotationY?: number;
  scale?: number;
}

export interface WaterfallPlacement {
  id: string;
  /** Top cliff-edge spout origin in world space. */
  position: Vec3Tuple;
  rotationY?: number;
  width: number;
  height: number;
  /** Optional shimmering pool radius at the top lip of the island. */
  poolRadius?: number;
}

export interface ExclusionZone {
  /** Center XZ in world space */
  x: number;
  z: number;
  /** Circular radius or box half-extents */
  radius?: number;
  halfX?: number;
  halfZ?: number;
}

export interface LevelDefinition {
  id: number;
  slug: string;
  name: string;
  chapter: string;
  storyIntro: string;
  storyComplete: string;
  spawn: {
    position: Vec3Tuple;
    facingY: number;
  };
  fallResetY: number;
  starThresholds: [number, number, number];
  sky: {
    zenithColor: string;
    horizonColor: string;
    bottomColor: string;
    sunDirection: Vec3Tuple;
    fogColor: string;
    fogNear: number;
    fogFar: number;
  };
  terrain: TerrainPlacement[];
  trees: PropInstancePlacement[];
  bushes: PropInstancePlacement[];
  coins: CoinPlacement[];
  checkpoints: CheckpointPlacement[];
  climbVolumes: ClimbVolumeDefinition[];
  portal: PortalPlacement;
  waterfalls?: WaterfallPlacement[];
  hangingVines?: VinePlacement[];
  grassExclusions?: ExclusionZone[];
}

export interface UserSettings {
  quality: QualityPreset;
  cameraSensitivity: number;
  cameraSensitivityX: number;
  cameraSensitivityY: number;
  invertY: boolean;
  muted: boolean;
  volume: number;
  keyBindings: KeyBindings;
  mobile: MobileControlSettings;
}

export interface LevelProgress {
  completed: boolean;
  bestCoins: number;
  totalCoins: number;
  bestStars: number;
  bestTimeSeconds: number | null;
}

export interface SaveData {
  version: number;
  unlockedLevel: number;
  settings: UserSettings;
  levels: Record<number, LevelProgress>;
}

export interface InputSnapshot {
  moveX: number;
  moveY: number;
  run: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  crouchTogglePressed: boolean;
  slidePressed: boolean;
  pausePressed: boolean;
  lookDeltaX: number;
  lookDeltaY: number;
  lookSource: "pointerLock" | "drag" | "touch" | "none";
  zoomDelta: number;
  usingTouch: boolean;
  pointerLocked: boolean;
}

export interface InteractionPrompt {
  label: string;
  actionHint: string;
  kind: "checkpoint" | "portal" | "climb";
}

export interface DebugMetrics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  qualityPreset: QualityPreset;
  resolvedQuality: ResolvedQuality;
  pixelRatio: number;
  bloomEnabled: boolean;
  playerState: string;
  activeClip: KiroClipName;
  locomotionPlaybackRate: number;
  achievedSpeed: number;
  requestedSpeed: number;
  footGroundOffset: number;
  grounded: boolean;
  coyoteTimer: number;
  velocity: Vec3Tuple;
  position: Vec3Tuple;
  colliderCount: number;
  billboardedTrees: number;
  instancedTrees: number;
  activeGrassInstances: number;
  activeFlowerInstances: number;
  activeFloraInstances: number;
  activeVines: number;
  activeParticles: number;
  activeShadowCasters: number;
  pointerLocked: boolean;
  physicsSteps: number;
}

export interface CompletionSummary {
  levelId: number;
  levelName: string;
  coinsCollected: number;
  totalCoins: number;
  stars: number;
  elapsedSeconds: number;
  isNewBest: boolean;
  storyComplete: string;
}
