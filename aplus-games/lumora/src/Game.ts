import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import type { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ENVIRONMENT_ASSETS, VEGETATION_ASSETS } from "./config/assets";
import { getLevelById } from "./config/levels";
import { AssetManager } from "./engine/AssetManager";
import { AudioManager } from "./engine/AudioManager";
import { createCinematicPass } from "./engine/CinematicPass";
import { PhysicsWorld } from "./engine/PhysicsWorld";
import {
  QualityManager,
  presetDefaultsForGraphics,
  type QualityProfile,
} from "./engine/QualityManager";
import { SaveManager, formatKeyCodeLabel } from "./engine/SaveManager";
import { CameraController } from "./gameplay/CameraController";
import { InputManager } from "./gameplay/InputManager";
import { PlayerController } from "./gameplay/PlayerController";
import {
  ELDER_ROWAN_DIALOGUE,
  LUMI_AWAKENING_DIALOGUE,
  MissionStateMachine,
  ROWAN_AFTER_DIALOGUE_MAP_REMINDER,
  ROWAN_AFTER_MAP_CHECKPOINT_REMINDER,
  ROWAN_EARLY_BARK,
  ROWAN_POST_MISSION_BARK,
} from "./mission/MissionStateMachine";
import type {
  ActiveWorldMode,
  DebugMetrics,
  EnvironmentAssetKey,
  GameMode,
  InteractionPrompt,
  UserSettings,
  VegetationAssetKey,
} from "./types/game";
import { GameUI } from "./ui/GameUI";
import { LevelManager } from "./world/LevelManager";
import { WillowbrookScene } from "./world/WillowbrookScene";

function detectInitialWorldMode(): ActiveWorldMode {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("scene") === "skyway") return "skyway";
  } catch {
    // Default cleanly to Mission 01 Willowbrook
  }
  return "willowbrook";
}

const WILLOWBROOK_VEG_KEYS: VegetationAssetKey[] = [
  "Tree_Emerald",
  "Tree_Blossom",
  "Tree_Golden_Umbrella",
  "Tree_Moonwillow",
  "Tree_Cloudpine",
  "Bush_Emerald",
  "Bush_Berry",
  "Bush_Blossom",
  "Flower_Daisy",
  "Flower_Sunburst",
  "Flower_Lavender",
  "Flower_Azure",
  "Mushroom_Red",
  "Mushroom_Golden",
  "Mushroom_Amethyst",
  "Mushroom_Cluster",
  "Plant_Fern",
  "Plant_Broadleaf",
  "Plant_Grass_Tuft",
];

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly uiRoot: HTMLElement;
  private readonly worldMode: ActiveWorldMode;

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;
  private composerTarget: THREE.WebGLRenderTarget | null = null;
  private useComposer = false;
  private readonly scene = new THREE.Scene();

  private readonly save = new SaveManager();
  private currentSettings: UserSettings;
  private readonly quality: QualityManager;
  private readonly audio: AudioManager;
  private readonly assets = new AssetManager();
  private readonly physics = new PhysicsWorld();
  private readonly input: InputManager;
  private readonly cameraController: CameraController;
  private readonly levelManager: LevelManager;
  private readonly ui: GameUI;

  private willowbrook: WillowbrookScene | null = null;
  private mission: MissionStateMachine | null = null;
  private player: PlayerController | null = null;

  private mode: GameMode = "loading";
  private currentLevelId = 1;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private levelElapsed = 0;
  private tabHidden = false;
  private hasMoved = false;
  private hasLooked = false;
  private prevCameraYaw = 0;
  private prevCameraPitch = 0;
  private safePosPersistAccum = 0;
  private pendingAutoLumiDialogue = false;

  // Performance telemetry (including rolling p50/p95 frame time ring buffer)
  private smoothFps = 60;
  private smoothFrameMs = 16.6;
  private readonly frameHistory = new Float32Array(120);
  private frameHistoryIndex = 0;
  private frameHistoryCount = 0;
  private debugUpdateAccum = 0;
  private lastFrameDrawCalls = 0;
  private lastFrameTriangles = 0;

  private readonly debugMetrics: DebugMetrics = {
    worldMode: "willowbrook",
    fps: 60,
    frameTimeMs: 16.6,
    p50FrameMs: 16.6,
    p95FrameMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    loadedBytes: 0,
    qualityPreset: "auto",
    resolvedQuality: "medium",
    pixelRatio: 1,
    bloomEnabled: false,
    dofEnabled: false,
    motionBlurEnabled: false,
    playerState: "idle",
    activeClip: "Idle",
    locomotionPlaybackRate: 1,
    achievedSpeed: 0,
    requestedSpeed: 0,
    footGroundOffset: 0,
    grounded: true,
    coyoteTimer: 0,
    velocity: [0, 0, 0],
    position: [0, 0, 0],
    colliderCount: 0,
    billboardedTrees: 0,
    instancedTrees: 0,
    buildingsLod0: 0,
    buildingsLod1: 0,
    wildlifeNearLod: 0,
    wildlifeFarLod: 0,
    freeCamActive: false,
    freeCamSpeed: 12,
    cameraPos: [0, 0, 0],
    activeGrassInstances: 0,
    activeFlowerInstances: 0,
    activeFloraInstances: 0,
    activeVines: 0,
    activeWildlife: 0,
    activeParticles: 0,
    activeShadowCasters: 0,
    pointerLocked: false,
    physicsSteps: 0,
    objectiveId: "m01_p01_explore_village",
  };

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.worldMode = detectInitialWorldMode();
    this.debugMetrics.worldMode = this.worldMode;

    this.currentSettings = this.save.getSettings();
    this.quality = new QualityManager(this.currentSettings.quality, this.currentSettings.graphics);
    this.audio = new AudioManager(this.currentSettings.muted, this.currentSettings.volume);
    this.audio.setDawnMode(this.worldMode === "willowbrook");

    this.input = new InputManager(canvas);
    this.input.setKeyBindings(this.currentSettings.keyBindings);
    this.input.setShowTouchOnDesktop(this.currentSettings.mobile.showOnDesktop);
    this.input.onPointerLockStateChange((locked, unexpectedExit) => {
      this.ui.setPointerLockActive(locked, this.mode === "playing" && !this.input.isTouchDevice());
      if (unexpectedExit && this.mode === "playing") {
        this.setMode("paused");
      }
    });

    this.cameraController = new CameraController(
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
    );
    this.cameraController.setSettings({
      sensitivityX: this.currentSettings.cameraSensitivityX,
      sensitivityY: this.currentSettings.cameraSensitivityY,
      touchSensitivity: this.currentSettings.mobile.touchSensitivity,
      invertY: this.currentSettings.invertY,
    });
    this.levelManager = new LevelManager(this.scene, this.assets, this.physics);

    this.ui = new GameUI(this.uiRoot, this.input, this.worldMode, {
      onStartNewGame: () => this.handleStartNewGame(),
      onContinueGame: () => this.handleContinueGame(),
      onResume: () => this.resumePlaying(),
      onPause: () => this.setMode("paused"),
      onReturnToTitle: () => this.returnToTitle(),
      onRestartSkyway: () => this.restartSkywayLevel(),
      onRetryLoad: () => {
        if (this.mode === "unsupported") {
          window.location.reload();
        } else {
          void this.loadActiveWorld();
        }
      },
      onDismissTutorial: () => {
        if (this.mission) {
          this.mission.setTutorialDismissed(true);
          this.save.saveMission01State(this.mission.toSaveState());
        }
      },
      onReplayTutorial: () => {
        this.hasMoved = false;
        this.hasLooked = false;
        if (this.mission) {
          this.mission.setTutorialDismissed(false);
          this.save.saveMission01State(this.mission.toSaveState());
        }
      },
      onOpenMapJournal: (tab) => this.handleOpenMapJournal(tab ?? "map"),
      onCloseMapJournal: () => this.resumePlaying(),
      onExamineLanternShell: () => this.handleExamineLanternShell(),
      onTouchLanternCrystal: () => this.handleTouchLanternCrystal(),
      onCloseLanternInspect: () => this.resumePlaying(),
      onContinueExploringMissionComplete: () => this.resumePlaying(),
      onUpdateSettings: (patch) => this.applySettingsPatch(patch),
      onResetControls: () => this.resetControls(),
      onRebindingChange: (active) => this.input.setRebindingActive(active),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onToggleColliderDebug: () => this.physics.setDebugVisible(!this.physics.isDebugVisible()),
      onSwitchDevScene: () => {
        const nextUrl = new URL(window.location.href);
        if (this.worldMode === "willowbrook") {
          nextUrl.searchParams.set("scene", "skyway");
        } else {
          nextUrl.searchParams.delete("scene");
        }
        window.location.assign(nextUrl.toString());
      },
      onPlayClickSound: () => {
        this.audio.unlock();
        this.audio.playClick();
      },
    });
    this.ui.syncSettings(this.currentSettings);
  }

  async init(): Promise<void> {
    if (!this.checkWebGL2Support()) {
      this.mode = "unsupported";
      this.ui.showUnsupported(
        "WebGL 2 is not available on this browser or device. Please enable hardware acceleration or use a WebGL 2-capable browser.",
      );
      return;
    }

    const initialProfile = this.quality.getProfile();
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: initialProfile.tier !== "low",
      powerPreference: "high-performance",
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = this.worldMode === "willowbrook" ? 1.06 : 1.04;
    this.renderer.shadowMap.enabled = initialProfile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;

    this.canvas.addEventListener("webglcontextlost", this.handleContextLost, false);
    this.canvas.addEventListener("webglcontextrestored", this.handleContextRestored, false);

    this.configurePostProcessing(initialProfile);
    this.handleResize();

    this.quality.onChange((profile, pixelRatio) => this.applyQuality(profile, pixelRatio));
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("orientationchange", this.handleResize);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);

    await this.loadActiveWorld();
  }

  private async loadActiveWorld(): Promise<void> {
    if (!this.renderer) return;
    try {
      this.setMode("loading");
      this.ui.setLoadingProgress(0.05, "Initializing physics engine...");
      await this.physics.init();
      if (import.meta.env.DEV) {
        this.physics.attachDebugScene(this.scene);
      }

      if (this.worldMode === "willowbrook") {
        const { character } = await this.assets.loadMission01Core(
          WILLOWBROOK_VEG_KEYS,
          (ratio, label) => {
            this.ui.setLoadingProgress(0.1 + ratio * 0.85, label);
          },
        );
        this.ensurePlayerCreated(character.scene, character.animations);
        this.buildWillowbrookWorld();
      } else {
        const envKeys = Object.keys(ENVIRONMENT_ASSETS) as EnvironmentAssetKey[];
        const vegKeys = Object.keys(VEGETATION_ASSETS) as VegetationAssetKey[];
        const { character } = await this.assets.loadAll(envKeys, vegKeys, (ratio, label) => {
          this.ui.setLoadingProgress(0.1 + ratio * 0.85, label);
        });
        this.ensurePlayerCreated(character.scene, character.animations);
        this.loadSkywayLevel(this.currentLevelId);
      }

      this.ui.setLoadingProgress(1, "Ready!");
      this.setMode("title");

      if (this.save.wasCorruptSaveRecovered()) {
        this.ui.showToast("Previous save data was unreadable and has been safely reset.", true);
      }

      if (import.meta.env.DEV) {
        this.exposeDevHandle();
      }

      if (this.rafId === null) {
        this.lastTimestamp = performance.now();
        this.rafId = window.requestAnimationFrame(this.loop);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load LUMORA assets.";
      this.ui.showLoadError(`Could not load game assets: ${msg}`);
    }
  }

  private ensurePlayerCreated(scene: THREE.Group, animations: THREE.AnimationClip[]): void {
    if (this.player) return;
    this.player = new PlayerController(scene, animations, this.physics, this.audio);
    this.player.onRespawn(() => {
      this.ui.showToast(
        this.worldMode === "willowbrook"
          ? "Returned safely to the Willowbrook Lightstone."
          : "Back at the Light Beacon!",
      );
    });
    this.scene.add(this.player.root);
  }

  private buildWillowbrookWorld(): void {
    if (!this.player || !this.renderer) return;
    this.willowbrook?.dispose();
    this.willowbrook = null;
    this.physics.resetWorld();

    const wb = new WillowbrookScene(
      this.scene,
      this.assets,
      this.physics,
      this.quality.getProfile(),
      this.renderer,
    );
    this.willowbrook = wb;

    const saved = this.save.getMission01Save();
    this.mission = new MissionStateMachine(wb.definition.spawn, saved);
    this.syncWillowbrookWorldToMission(true);

    const spawn = saved ? this.mission.getLastValidSpawn() : wb.definition.spawn;
    this.player.configureSpawn(spawn.position, spawn.facingY, wb.definition.fallResetY, true);
    this.cameraController.snapBehind(this.player.getCameraFocusTarget(), spawn.facingY);

    if (this.mission.getFlags().lumiCompanionActive) {
      wb.lumi.activateFollowNear(this.player.position, spawn.facingY);
    }

    this.refreshMissionTitleAndHud();
  }

  private syncWillowbrookWorldToMission(includeResetLumi = false): void {
    if (!this.willowbrook || !this.mission || !this.player) return;
    const f = this.mission.getFlags();
    this.willowbrook.firstGlimmer.setInspected(f.glimmerInspected);
    this.willowbrook.syncStoryVisuals(
      f.glimmerInspected,
      f.lanternPulseTriggered,
      f.lumiAwakened,
      f.mapExamined,
      f.officialCheckpointActivated,
    );
    if (f.lumiCompanionActive && !this.willowbrook.lumi.isActive()) {
      this.willowbrook.lumi.activateFollowNear(this.player.position, this.player.getFacingYaw());
    } else if (!f.lumiCompanionActive && !f.lanternPulseTriggered && includeResetLumi) {
      this.willowbrook.lumi.hide();
    }
    this.ui.setMapUnlocked(f.journalUnlocked);
    this.ui.syncSettings(this.currentSettings);
  }

  private refreshMissionTitleAndHud(): void {
    if (!this.willowbrook || !this.mission) return;
    const hasSave = this.save.hasValidMission01Save();
    const activeObj = this.mission.getActiveObjective();
    const f = this.mission.getFlags();
    const summary = hasSave
      ? f.mission01Complete
        ? "Saved · Mission 01 Complete (Explore with Lumi)"
        : `Saved · Part 0${this.mission.getActivePart()} — ${activeObj.title}`
      : null;

    this.ui.configureMission01Title(
      this.willowbrook.definition.chapterLabel,
      this.willowbrook.definition.storyIntro,
      hasSave,
      summary,
    );
    this.ui.setObjective(activeObj, f.mission01Complete, this.mission.getActivePart());
    this.ui.setMapUnlocked(f.journalUnlocked);
  }

  private handleStartNewGame(): void {
    this.audio.unlock();
    if (this.worldMode === "willowbrook") {
      if (!this.player) return;
      this.cameraController.setFreeCam(false);
      this.ui.setFreeCamBanner(false);
      this.save.clearMission01Save();
      this.pendingAutoLumiDialogue = false;
      this.hasMoved = false;
      this.hasLooked = false;
      this.levelElapsed = 0;

      // Rebuild cleanly so the Part 01 trail gate collider & dormant Lightstone reset cleanly
      this.buildWillowbrookWorld();
      if (!this.willowbrook || !this.mission) return;

      const writeRes = this.save.saveMission01State(this.mission.toSaveState());
      if (!writeRes.ok) {
        this.ui.showToast(`Storage unavailable: progress may not persist (${writeRes.error})`, true);
      }

      this.refreshMissionTitleAndHud();
      this.setMode("playing");
      this.ui.setTutorialHint(
        this.mission.getActiveTutorialHint(
          this.currentSettings.keyBindings,
          this.input.isTouchDevice(),
          false,
          false,
          false,
          this.currentSettings.companionHints,
        ),
      );
      this.input.requestPointerLock();
      this.ui.showToast("Welcome to Willowbrook — explore the village at dawn.");
    } else {
      this.startSkywayPlaying();
    }
  }

  private handleContinueGame(): void {
    this.audio.unlock();
    if (this.worldMode !== "willowbrook" || !this.willowbrook || !this.player) {
      this.startSkywayPlaying();
      return;
    }
    const saved = this.save.getMission01Save();
    this.mission = new MissionStateMachine(this.willowbrook.definition.spawn, saved);
    this.pendingAutoLumiDialogue = false;

    const spawn = this.mission.getLastValidSpawn();
    this.player.configureSpawn(
      spawn.position,
      spawn.facingY,
      this.willowbrook.definition.fallResetY,
      false,
    );
    this.cameraController.snapBehind(this.player.getCameraFocusTarget(), spawn.facingY);
    this.syncWillowbrookWorldToMission(true);
    this.refreshMissionTitleAndHud();
    this.setMode("playing");
    this.input.requestPointerLock();
    this.ui.showToast("Resumed Willowbrook progress.");
  }

  private returnToTitle(): void {
    this.cameraController.setFreeCam(false);
    this.ui.setFreeCamBanner(false);
    if (this.worldMode === "willowbrook" && this.mission && this.player) {
      this.persistSafeMissionProgress();
      this.refreshMissionTitleAndHud();
    }
    this.setMode("title");
  }

  private persistSafeMissionProgress(): void {
    if (!this.mission || !this.player) return;
    if (this.player.isGrounded()) {
      this.mission.updateLastValidSpawn(
        [this.player.position.x, this.player.position.y + 0.04, this.player.position.z],
        this.player.getFacingYaw(),
      );
    }
    this.save.saveMission01State(this.mission.toSaveState());
  }

  // --- Mission 01 Parts 03–06 Interactive Story Handlers ---

  private handleOpenLanternInspect(): void {
    if (!this.mission || !this.mission.canInspectLantern()) return;
    const f = this.mission.getFlags();
    this.setMode("inspect");
    this.ui.openLanternInspect(f.lanternShellExamined);
  }

  private handleExamineLanternShell(): void {
    if (!this.mission) return;
    const res = this.mission.tryExamineLanternShell();
    if (res.changed) {
      this.audio.playGlimmerDiscovery();
      this.ui.updateLanternInspectState(true);
      if (res.toast) this.ui.showToast(res.toast);
      this.persistSafeMissionProgress();
    }
  }

  private handleTouchLanternCrystal(): void {
    if (!this.mission || !this.willowbrook || !this.player) return;
    const res = this.mission.tryTouchLanternCrystal();
    if (!res.changed) {
      this.resumePlaying();
      return;
    }

    this.player.triggerInteractAnimation();
    this.willowbrook.ancientSite.triggerPulse();
    this.audio.playLanternPulse();
    this.willowbrook.lumi.startAwakening(
      this.willowbrook.definition.ancientTree.lanternPosition,
      this.player.position,
    );
    this.pendingAutoLumiDialogue = true;
    this.persistSafeMissionProgress();
    this.refreshMissionTitleAndHud();
    if (res.toast) this.ui.showToast(res.toast);
    this.setMode("playing");
  }

  private startLumiAwakeningDialogue(): void {
    if (!this.mission || !this.willowbrook || !this.mission.canAwakenLumi()) return;
    this.pendingAutoLumiDialogue = false;
    this.willowbrook.lumi.setDialogueMode("Hover");
    this.audio.playLumiChime();
    this.setMode("dialogue");
    this.ui.openDialogue(
      LUMI_AWAKENING_DIALOGUE,
      (line) => {
        this.audio.playDialogueAdvance(line.speaker);
        if (line.lumiAnim) {
          this.willowbrook?.lumi.setDialogueMode(line.lumiAnim);
        }
      },
      () => {
        if (!this.mission || !this.willowbrook || !this.player) return;
        const res = this.mission.completeLumiAwakening();
        this.willowbrook.lumi.resumeFollow();
        this.syncWillowbrookWorldToMission(false);
        this.audio.playLumiChime();
        this.persistSafeMissionProgress();
        this.refreshMissionTitleAndHud();
        if (res.toast) this.ui.showToast(res.toast);
        this.resumePlaying();
      },
    );
  }

  private handleInteractElderRowan(): void {
    if (!this.mission || !this.willowbrook) return;
    const f = this.mission.getFlags();
    const isStoryDialogue = this.mission.canCompleteRowanStory();
    const lines = isStoryDialogue
      ? ELDER_ROWAN_DIALOGUE
      : !f.lumiAwakened
        ? ROWAN_EARLY_BARK
        : !f.mapExamined
          ? ROWAN_AFTER_DIALOGUE_MAP_REMINDER
          : !f.officialCheckpointActivated
            ? ROWAN_AFTER_MAP_CHECKPOINT_REMINDER
            : ROWAN_POST_MISSION_BARK;

    this.willowbrook.elderRowan.setDialogueState(true, "Talk");
    if (this.willowbrook.lumi.isActive()) {
      this.willowbrook.lumi.setDialogueMode("Hover");
    }
    this.setMode("dialogue");

    this.ui.openDialogue(
      lines,
      (line) => {
        this.audio.playDialogueAdvance(line.speaker);
        if (line.rowanAnim) {
          this.willowbrook?.elderRowan.setDialogueState(true, line.rowanAnim);
        }
        if (line.lumiAnim && this.willowbrook?.lumi.isActive()) {
          this.willowbrook.lumi.setDialogueMode(line.lumiAnim);
        }
      },
      () => {
        if (!this.mission || !this.willowbrook) return;
        this.willowbrook.elderRowan.setDialogueState(false, "Idle");
        if (this.willowbrook.lumi.isActive()) {
          this.willowbrook.lumi.resumeFollow();
        }
        if (isStoryDialogue) {
          const res = this.mission.completeRowanConversation();
          this.syncWillowbrookWorldToMission(false);
          this.persistSafeMissionProgress();
          this.refreshMissionTitleAndHud();
          if (res.toast) this.ui.showToast(res.toast);
        }
        this.resumePlaying();
      },
    );
  }

  private handleOpenMapJournal(initialTab: "map" | "journal" = "map"): void {
    if (!this.mission || !this.willowbrook || !this.player) return;
    const f = this.mission.getFlags();
    if (!f.rowanSpoken && !f.journalUnlocked) {
      this.ui.showToast("Speak with Elder Rowan first to examine his regional map.");
      return;
    }

    if (!f.mapExamined) {
      const res = this.mission.completeMapExamination();
      this.syncWillowbrookWorldToMission(false);
      this.persistSafeMissionProgress();
      this.refreshMissionTitleAndHud();
      if (res.toast) this.ui.showToast(res.toast);
    }

    this.audio.playMapOpen();
    this.setMode("map");
    const lumiActive = this.willowbrook.lumi.isActive();
    const lp = this.willowbrook.lumi.getPosition();
    this.ui.openMapJournal(
      {
        landmarks: this.willowbrook.definition.mapLandmarks,
        bounds: this.willowbrook.definition.mapBounds,
        playerPos: [this.player.position.x, this.player.position.y, this.player.position.z],
        playerYaw: this.player.getFacingYaw(),
        lumiPos: lumiActive ? [lp.x, lp.y, lp.z] : null,
        flags: this.mission.getFlags(),
      },
      this.mission.getJournalEntries(),
      initialTab,
    );
  }

  private configurePostProcessing(profile: QualityProfile): void {
    if (!this.renderer) return;

    const needsComposer =
      profile.bloomEnabled ||
      profile.dofEnabled ||
      profile.motionBlurEnabled ||
      profile.colorGradeStrength > 0.001;
    if (!needsComposer) {
      this.useComposer = false;
      return;
    }

    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    if (!this.composer) {
      this.composerTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: profile.tier === "high" || profile.tier === "ultra" ? 2 : 0,
      });
      this.composer = new EffectComposer(this.renderer, this.composerTarget);
      this.composer.addPass(new RenderPass(this.scene, this.cameraController.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        profile.bloomStrength,
        profile.bloomRadius,
        profile.bloomThreshold,
      );
      this.composer.addPass(this.bloomPass);

      this.cinematicPass = createCinematicPass();
      this.composer.addPass(this.cinematicPass);

      this.composer.addPass(new OutputPass());
    }

    if (this.bloomPass) {
      this.bloomPass.enabled = profile.bloomEnabled;
      this.bloomPass.strength = profile.bloomStrength;
      this.bloomPass.radius = profile.bloomRadius;
      this.bloomPass.threshold = profile.bloomThreshold;
    }

    if (this.cinematicPass) {
      const cineEnabled =
        profile.dofEnabled ||
        profile.motionBlurEnabled ||
        profile.colorGradeStrength > 0.001 ||
        profile.vignetteStrength > 0.001;
      this.cinematicPass.enabled = cineEnabled;
      this.cinematicPass.uniforms.uDofStrength.value = profile.dofEnabled ? profile.dofStrength : 0;
      this.cinematicPass.uniforms.uColorGrade.value = profile.colorGradeStrength;
      this.cinematicPass.uniforms.uVignette.value = profile.vignetteStrength;
      this.cinematicPass.uniforms.uResolution.value.set(width, height);
      if (!profile.motionBlurEnabled) {
        this.cinematicPass.uniforms.uMotionBlurVec.value.set(0, 0);
      }
    }

    this.composer.setPixelRatio(this.quality.getPixelRatio());
    this.composer.setSize(width, height);
    this.useComposer = true;
  }

  private checkWebGL2Support(): boolean {
    try {
      const testCanvas = document.createElement("canvas");
      const gl = testCanvas.getContext("webgl2");
      return Boolean(gl);
    } catch {
      return false;
    }
  }

  private readonly handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.setMode("unsupported");
    this.ui.showUnsupported(
      "Graphics context was interrupted by your device. Tap Reload Page to resume safely.",
    );
  };

  private readonly handleContextRestored = (): void => {
    window.location.reload();
  };

  private loadSkywayLevel(levelId: number): void {
    if (!this.player || !this.renderer) return;
    const def = getLevelById(levelId);
    this.currentLevelId = def.id;
    this.levelElapsed = 0;

    this.physics.resetWorld();
    const loaded = this.levelManager.buildLevel(def, this.quality.getProfile(), this.renderer);
    this.player.configureSpawn(def.spawn.position, def.spawn.facingY, def.fallResetY, true);
    this.cameraController.snapBehind(this.player.getCameraFocusTarget(), def.spawn.facingY);

    const progress = this.save.getLevelProgress(def.id);
    this.ui.configureLevelInfo(def, progress);
    this.ui.setCoins(0, loaded.collectibles.getTotalCount(), false);
  }

  private startSkywayPlaying(): void {
    this.audio.unlock();
    if (this.player) {
      const def = getLevelById(this.currentLevelId);
      this.cameraController.snapBehind(this.player.getCameraFocusTarget(), def.spawn.facingY);
    }
    this.setMode("playing");
    this.input.requestPointerLock();
    this.ui.showToast("Skyway Prototype — collect coins & reach the Portal!");
  }

  private resumePlaying(): void {
    this.audio.unlock();
    this.setMode("playing");
    this.input.requestPointerLock();
  }

  private restartSkywayLevel(): void {
    this.audio.unlock();
    const level = this.levelManager.getCurrent();
    if (!level || !this.player) return;

    this.levelElapsed = 0;
    level.collectibles.resetAll();
    level.checkpoints.resetAll();
    level.portal.reset();
    this.player.configureSpawn(
      level.definition.spawn.position,
      level.definition.spawn.facingY,
      level.definition.fallResetY,
      false,
    );
    this.cameraController.snapBehind(
      this.player.getCameraFocusTarget(),
      level.definition.spawn.facingY,
    );
    this.ui.setCoins(0, level.collectibles.getTotalCount(), false);
    this.setMode("playing");
    this.input.requestPointerLock();
    this.ui.showToast("Skyway level restarted!");
  }

  private setMode(next: GameMode): void {
    this.mode = next;
    this.input.setGameplayActive(next === "playing");
    this.audio.setAmbienceActive((next === "playing" || next === "dialogue") && !this.tabHidden);
    const touchUi = this.input.isTouchDevice();
    this.ui.setMode(next, touchUi);
    this.ui.setPointerLockActive(this.input.isPointerLocked(), next === "playing" && !touchUi);
  }

  private applySettingsPatch(patch: Partial<UserSettings>): void {
    const next = this.save.updateSettings(patch);
    this.applyResolvedSettings(next, patch.quality !== undefined, patch.graphics !== undefined);
  }

  private resetControls(): void {
    const next = this.save.resetControlsToDefaults();
    this.applyResolvedSettings(next, false, false);
    this.ui.showToast("Controls reset to defaults");
  }

  private applyResolvedSettings(
    next: UserSettings,
    qualityChanged: boolean,
    graphicsChanged: boolean,
  ): void {
    this.currentSettings = next;
    this.ui.syncSettings(next);
    this.input.setKeyBindings(next.keyBindings);
    this.input.setShowTouchOnDesktop(next.mobile.showOnDesktop);
    this.cameraController.setSettings({
      sensitivityX: next.cameraSensitivityX,
      sensitivityY: next.cameraSensitivityY,
      touchSensitivity: next.mobile.touchSensitivity,
      invertY: next.invertY,
    });
    this.audio.setMuted(next.muted);
    this.audio.setVolume(next.volume);
    if (this.mode === "playing" || this.mode === "paused") {
      this.ui.setMode(this.mode, this.input.isTouchDevice());
    }
    if (qualityChanged) {
      this.quality.setPreset(next.quality, next.graphics);
    } else if (graphicsChanged) {
      this.quality.setOverrides(next.graphics);
    }
  }

  private applyQuality(profile: QualityProfile, pixelRatio: number): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.renderer.shadowMap.needsUpdate = true;

    this.cameraController.camera.far = Math.max(240, Math.round(280 * profile.viewDistanceScale));
    this.cameraController.camera.updateProjectionMatrix();

    this.configurePostProcessing(profile);
    this.willowbrook?.applyQuality(profile, this.renderer);
    this.levelManager.applyQuality(profile, this.renderer);
  }

  private toggleFullscreen(): void {
    const root = document.getElementById("game-root") ?? document.documentElement;
    if (!document.fullscreenElement) {
      void root.requestFullscreen?.().catch(() => {
        this.ui.showToast("Fullscreen is unavailable in this browser context.");
      });
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }

  private handleSkywayComplete(): void {
    const level = this.levelManager.getCurrent();
    if (!level || !this.player || this.mode === "completed") return;

    const coins = level.collectibles.getCollectedCount();
    const total = level.collectibles.getTotalCount();
    const [t1, t2, t3] = level.definition.starThresholds;
    const stars = coins >= t3 ? 3 : coins >= t2 ? 2 : coins >= t1 ? 1 : 1;

    const { isNewBest, progress } = this.save.recordCompletion(
      level.definition.id,
      coins,
      total,
      stars,
      this.levelElapsed,
    );

    this.player.triggerVictory();
    this.audio.playPortalComplete();
    this.setMode("completed");
    this.ui.configureLevelInfo(level.definition, progress);
    this.ui.showCompletion({
      levelId: level.definition.id,
      levelName: level.definition.name,
      coinsCollected: coins,
      totalCoins: total,
      stars,
      elapsedSeconds: this.levelElapsed,
      isNewBest,
      storyComplete: level.definition.storyComplete,
    });
  }

  private recordFrameTiming(rawDtMs: number): void {
    this.frameHistory[this.frameHistoryIndex] = rawDtMs;
    this.frameHistoryIndex = (this.frameHistoryIndex + 1) % this.frameHistory.length;
    if (this.frameHistoryCount < this.frameHistory.length) {
      this.frameHistoryCount += 1;
    }
  }

  private computeFramePercentiles(): { p50: number; p95: number } {
    const n = this.frameHistoryCount;
    if (n === 0) return { p50: 16.6, p95: 16.6 };
    const sorted = Array.from(this.frameHistory.subarray(0, n)).sort((a, b) => a - b);
    const p50 = sorted[Math.floor(n * 0.5)] ?? 16.6;
    const p95 = sorted[Math.min(n - 1, Math.floor(n * 0.95))] ?? 16.6;
    return { p50, p95 };
  }

  private readonly loop = (timestamp: number): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    if (this.tabHidden || !this.renderer || !this.player) return;

    const rawDt = Math.max(0.0001, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    const rawMs = rawDt * 1000;
    this.recordFrameTiming(rawMs);
    const instFps = 1 / Math.max(0.001, rawDt);
    this.smoothFps += (instFps - this.smoothFps) * 0.08;
    this.smoothFrameMs += (rawMs - this.smoothFrameMs) * 0.08;

    const input = this.input.sample();
    if (input.pausePressed && this.mode === "playing") {
      this.setMode("paused");
    }

    if (import.meta.env.DEV && input.freeCamTogglePressed && this.mode === "playing") {
      const enabled = this.cameraController.toggleFreeCam();
      this.ui.setFreeCamBanner(enabled);
      this.ui.showToast(
        enabled
          ? "Free Camera ON (P to exit) — WASD fly · Space/E up · Ctrl/Q down · Scroll speed"
          : "Free Camera OFF — Back to Kiro",
      );
    }

    if (this.worldMode === "willowbrook" && this.willowbrook && this.mission) {
      this.updateWillowbrookFrame(dt, rawDt, input);
    } else {
      this.updateSkywayFrame(dt, rawDt, input);
    }

    const profile = this.quality.getProfile();
    if (this.cinematicPass && this.cinematicPass.enabled) {
      if (profile.motionBlurEnabled && this.mode === "playing") {
        const dYaw = this.cameraController.getYaw() - this.prevCameraYaw;
        const dPitch = this.cameraController.getPitch() - this.prevCameraPitch;
        const vx = THREE.MathUtils.clamp(dYaw * 0.65, -0.024, 0.024);
        const vy = THREE.MathUtils.clamp(dPitch * 0.45, -0.018, 0.018);
        this.cinematicPass.uniforms.uMotionBlurVec.value.set(vx, vy);
      } else {
        this.cinematicPass.uniforms.uMotionBlurVec.value.set(0, 0);
      }
    }
    this.prevCameraYaw = this.cameraController.getYaw();
    this.prevCameraPitch = this.cameraController.getPitch();

    this.renderer.info.reset();
    if (this.useComposer && this.composer) {
      this.composer.render(dt);
    } else {
      this.renderer.render(this.scene, this.cameraController.camera);
    }
    this.lastFrameDrawCalls = this.renderer.info.render.calls;
    this.lastFrameTriangles = this.renderer.info.render.triangles;

    if (import.meta.env.DEV) {
      this.debugUpdateAccum += rawDt;
      if (this.debugUpdateAccum >= 0.2) {
        this.debugUpdateAccum = 0;
        this.refreshDebugMetrics();
        this.ui.updateDebug(this.debugMetrics);
      }
    }
  };

  private updateWillowbrookFrame(dt: number, rawDt: number, input: ReturnType<InputManager["sample"]>): void {
    const wb = this.willowbrook!;
    const mission = this.mission!;
    const player = this.player!;
    const f = mission.getFlags();

    if (this.mode === "playing") {
      this.levelElapsed += dt;
      mission.addPlayTime(dt);
      this.quality.recordFrame(rawDt);

      // Dev Free Camera Mode ('P' key): fly freely to inspect LOD0/LOD1, tree billboards, grass fade & shadows!
      if (this.cameraController.isFreeCamActive()) {
        this.cameraController.updateFreeCam(dt, input);
        player.visualUpdate(dt);
        wb.starterLightstone.update(dt, player.position, this.cameraController.camera.position, false, "", () => undefined);
        wb.officialLightstone.update(dt, player.position, this.cameraController.camera.position, false, "", () => undefined);
        wb.ancientSite.update(
          dt,
          player.position,
          this.cameraController.camera.position,
          f.clearingEntered,
          f.lanternPulseTriggered,
          f.lumiAwakened,
          false,
          "",
          () => undefined,
          () => undefined,
        );
        wb.update(dt, player.position, player.getFacingYaw(), this.cameraController.camera.position, true);
        return;
      }

      // Feed real-world surface material, brook water proximity, woodland depth & Ancient Tree context to AudioManager
      const audioCtx = wb.getSurfaceAndAudioContext(player.position);
      this.audio.setEnvironmentContext(
        audioCtx.surface,
        audioCtx.brookProximity,
        audioCtx.woodlandDepth,
        audioCtx.nearAncientTree,
      );
      this.audio.updateAmbience(dt, true);

      if (Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1) this.hasMoved = true;
      if (Math.abs(input.lookDeltaX) > 1.5 || Math.abs(input.lookDeltaY) > 1.5) this.hasLooked = true;

      const cameraYaw = this.cameraController.getYaw();
      player.queueEdgeInputs(input);
      this.physics.step(dt, (fixedDt) => {
        player.fixedUpdate(fixedDt, input, cameraYaw, []);
      });
      player.visualUpdate(dt);

      // Automatically open Lumi's awakening dialogue as soon as her rise-from-lantern arc finishes!
      if (this.pendingAutoLumiDialogue && wb.lumi.getMode() === "dialogue") {
        this.startLumiAwakeningDialogue();
        return;
      }

      const interactHint = formatKeyCodeLabel(this.currentSettings.keyBindings.interact.primary);
      let activePrompt: InteractionPrompt | null = null;

      // 1. Outskirts Starter A Plus TV Lightstone
      const starterPrompt = wb.starterLightstone.update(
        dt,
        player.position,
        this.cameraController.camera.position,
        input.interactPressed,
        interactHint,
        (cp) => {
          player.setCheckpoint(cp.spawnPosition, cp.facingY);
          player.triggerInteractAnimation();
          mission.updateLastValidSpawn(
            [cp.spawnPosition.x, cp.spawnPosition.y, cp.spawnPosition.z],
            cp.facingY,
            cp.id,
          );
          const result = this.save.saveMission01State(mission.toSaveState());
          if (result.ok) {
            cp.triggerActivationFeedback();
            this.audio.playCheckpoint();
            this.ui.showToast("Checkpoint saved at Willowbrook Outskirts Lightstone");
          } else {
            this.ui.showToast(`Checkpoint save failed: ${result.error ?? "storage blocked"}`, true);
          }
        },
      );
      if (starterPrompt) activePrompt = starterPrompt;

      // 2. Central Village Square Official A Plus TV Lightstone (Part 06 climax!)
      const officialPrompt = wb.officialLightstone.update(
        dt,
        player.position,
        this.cameraController.camera.position,
        input.interactPressed,
        interactHint,
        (cp) => {
          if (!mission.canActivateOfficialCheckpoint()) return;
          player.setCheckpoint(cp.spawnPosition, cp.facingY);
          player.triggerInteractAnimation();
          mission.updateLastValidSpawn(
            [cp.spawnPosition.x, cp.spawnPosition.y, cp.spawnPosition.z],
            cp.facingY,
            cp.id,
          );
          const ev = mission.completeOfficialCheckpointActivation();
          const result = this.save.saveMission01State(mission.toSaveState());
          if (!result.ok) {
            this.ui.showToast(`Checkpoint save failed: ${result.error ?? "storage blocked"}`, true);
            return;
          }
          cp.triggerActivationFeedback();
          this.refreshMissionTitleAndHud();
          if (ev.missionJustCompleted) {
            this.audio.playMissionComplete();
            this.setMode("paused");
            this.ui.showMission01Complete();
          } else {
            this.audio.playCheckpoint();
            if (ev.toast) this.ui.showToast(ev.toast);
          }
        },
      );
      if (officialPrompt) activePrompt = officialPrompt;

      // 3. Village exploration, Woodland Trail, Clearing & Return-to-Village Zone Triggers
      const sq = wb.definition.villageSquareZone;
      if (Math.hypot(player.position.x - sq.x, player.position.z - sq.z) <= sq.radius) {
        const res = mission.markEnteredVillageSquare();
        if (res.changed) this.save.saveMission01State(mission.toSaveState());
      }
      const ov = wb.definition.overlookZone;
      if (Math.hypot(player.position.x - ov.x, player.position.z - ov.z) <= ov.radius) {
        const res = mission.markVisitedOverlook();
        if (res.changed) {
          this.save.saveMission01State(mission.toSaveState());
          if (res.toast) this.ui.showToast(res.toast);
        }
      }

      // Part 02 Woodland Trail Milestones
      if (f.glimmerInspected) {
        const tg1 = wb.definition.trailGlimmers[0];
        if (!f.trailLandmark1Reached && Math.hypot(player.position.x - tg1[0], player.position.z - tg1[2]) <= 6.5) {
          const res = mission.markTrailLandmark1();
          if (res.changed) {
            if (res.toast) this.ui.showToast(res.toast);
            this.persistSafeMissionProgress();
          }
        }
        const obs = wb.definition.trailObstacleZone;
        if (!f.trailObstaclePassed && player.position.z < obs.z - 2.0) {
          const res = mission.markTrailObstaclePassed();
          if (res.changed) this.persistSafeMissionProgress();
        }
        const clr = wb.definition.clearingZone;
        if (!f.clearingEntered && Math.hypot(player.position.x - clr.x, player.position.z - clr.z) <= clr.radius) {
          const res = mission.markClearingEntered();
          if (res.changed) {
            this.audio.playGlimmerDiscovery();
            this.refreshMissionTitleAndHud();
            if (res.toast) this.ui.showToast(res.toast);
            this.persistSafeMissionProgress();
          }
        }
      }

      // Part 04 Return to Village with Lumi
      if (f.lumiAwakened && !f.returnedToVillage) {
        const rv = wb.definition.villageReturnZone;
        if (player.position.z >= -26.5 || Math.hypot(player.position.x - rv.x, player.position.z - rv.z) <= rv.radius) {
          const res = mission.markReturnedToVillage();
          if (res.changed) {
            this.audio.playLumiChime();
            this.refreshMissionTitleAndHud();
            if (res.toast) this.ui.showToast(res.toast);
            this.persistSafeMissionProgress();
          }
        }
      }

      // 4. Part 01 First Woodland Edge Blue Glimmer -> opens Part 02 Woodland Trail seamlessly!
      if (wb.firstGlimmer.isPlayerInDiscoveryRange(player.position)) {
        const disc = mission.markGlimmerDiscovered();
        if (disc.changed) {
          this.audio.playGlimmerDiscovery();
          this.refreshMissionTitleAndHud();
          if (disc.toast) this.ui.showToast(disc.toast);
          this.persistSafeMissionProgress();
        }
      }
      const glimmerPrompt = wb.firstGlimmer.update(
        dt,
        player.position,
        mission.getFlags().glimmerDiscovered,
        interactHint,
      );
      if (glimmerPrompt) {
        activePrompt = glimmerPrompt;
        if (input.interactPressed) {
          const insp = mission.tryInspectFirstGlimmer(wb.firstGlimmer.isPlayerInInteractRange(player.position));
          player.triggerInteractAnimation();
          wb.firstGlimmer.triggerInspectPulse();
          if (insp.changed) {
            this.audio.playGlimmerInspect();
            wb.setTrailOpen(true);
            this.refreshMissionTitleAndHud();
            this.persistSafeMissionProgress();
            if (insp.toast) this.ui.showToast(insp.toast);
          } else if (insp.toast) {
            this.audio.playGlimmerDiscovery();
            this.ui.showToast(insp.toast);
          }
        }
      }

      // 5. Part 03–04 Ancient Tree & Damaged Lantern Site
      const curFlags = mission.getFlags();
      const lanternPrompt = wb.ancientSite.update(
        dt,
        player.position,
        this.cameraController.camera.position,
        curFlags.clearingEntered,
        curFlags.lanternPulseTriggered,
        curFlags.lumiAwakened,
        input.interactPressed,
        interactHint,
        () => this.handleOpenLanternInspect(),
        () => this.startLumiAwakeningDialogue(),
      );
      if (lanternPrompt) activePrompt = lanternPrompt;

      // 6. Part 05–06 Elder Rowan & Porch Map Table (`Ancient_Map.glb`)
      const rowanPrompt = wb.elderRowan.update(
        dt,
        player.position,
        curFlags.lumiAwakened,
        curFlags.rowanSpoken,
        curFlags.mapExamined,
        input.interactPressed,
        interactHint,
        () => this.handleInteractElderRowan(),
        () => this.handleOpenMapJournal("map"),
      );
      if (rowanPrompt) activePrompt = rowanPrompt;

      // 7. Trail Gate & Part 06 Broken River Bridge Prompts
      const landmark = wb.getWorldLandmarkPrompt(player.position, curFlags.glimmerInspected);
      if (landmark.nearBrokenBridge) {
        const bRes = mission.markBridgeVisited();
        if (bRes.changed) {
          if (bRes.toast) this.ui.showToast(bRes.toast);
          this.persistSafeMissionProgress();
        }
      }
      if (!activePrompt && landmark.prompt) {
        activePrompt = landmark.prompt;
      }

      this.ui.setInteractionPrompt(activePrompt, input.usingTouch);

      // 8. Contextual dismissible tutorial / Lumi companion hint
      const hint = mission.getActiveTutorialHint(
        this.currentSettings.keyBindings,
        input.usingTouch,
        this.hasMoved,
        this.hasLooked,
        activePrompt !== null && activePrompt.kind !== "boundary",
        this.currentSettings.companionHints,
      );
      this.ui.setTutorialHint(hint);

      // 9. Periodic safe ground position autosave
      this.safePosPersistAccum += dt;
      if (this.safePosPersistAccum >= 6.0 && player.isGrounded()) {
        this.safePosPersistAccum = 0;
        this.persistSafeMissionProgress();
      }

      this.cameraController.update(dt, player.getCameraFocusTarget(), input, this.physics, false);
    } else if (this.mode === "dialogue" || this.mode === "inspect" || this.mode === "map") {
      // Keep world & character gently alive while reading story dialogue or studying the map!
      player.visualUpdate(dt);
      this.audio.updateAmbience(dt, this.mode === "dialogue");
      wb.elderRowan.update(dt, player.position, f.lumiAwakened, f.rowanSpoken, f.mapExamined, false, "", () => undefined, () => undefined);
      wb.ancientSite.update(dt, player.position, this.cameraController.camera.position, f.clearingEntered, f.lanternPulseTriggered, f.lumiAwakened, false, "", () => undefined, () => undefined);
      wb.starterLightstone.update(dt, player.position, this.cameraController.camera.position, false, "", () => undefined);
      wb.officialLightstone.update(dt, player.position, this.cameraController.camera.position, false, "", () => undefined);
    } else if (this.mode === "title") {
      player.visualUpdate(dt);
      wb.starterLightstone.update(dt, player.position, this.cameraController.camera.position, false, "E", () => undefined);
      wb.officialLightstone.update(dt, player.position, this.cameraController.camera.position, false, "E", () => undefined);
      wb.firstGlimmer.update(dt, player.position, false, "E");
      this.cameraController.update(dt, player.getCameraFocusTarget(), input, this.physics, true);
    }

    if (this.mode !== "paused") {
      wb.update(dt, player.position, player.getFacingYaw(), this.cameraController.camera.position);
    }
  }

  private updateSkywayFrame(dt: number, rawDt: number, input: ReturnType<InputManager["sample"]>): void {
    const level = this.levelManager.getCurrent();
    const player = this.player!;
    if (!level) return;

    if (this.mode === "playing") {
      this.levelElapsed += dt;
      this.quality.recordFrame(rawDt);

      if (this.cameraController.isFreeCamActive()) {
        this.cameraController.updateFreeCam(dt, input);
        player.visualUpdate(dt);
        const reduced = this.quality.getProfile().reducedMotion;
        level.sky.update(dt, this.cameraController.camera.position, this.cameraController.camera.position);
        level.vegetation.update(dt, this.cameraController.camera.position, player.position);
        level.grass.update(dt, player.position, reduced);
        level.water.update(dt);
        level.ambientLife.update(dt);
        return;
      }

      const cameraYaw = this.cameraController.getYaw();
      player.queueEdgeInputs(input);
      this.physics.step(dt, (fixedDt) => {
        player.fixedUpdate(fixedDt, input, cameraYaw, level.definition.climbVolumes);
      });
      player.visualUpdate(dt);

      level.collectibles.update(dt, player.position, (collected, total) => {
        this.audio.playCoin();
        this.ui.setCoins(collected, total, true);
      });

      const interactHint = formatKeyCodeLabel(this.currentSettings.keyBindings.interact.primary);
      let activePrompt: InteractionPrompt | null = null;
      const cpPrompt = level.checkpoints.update(
        dt,
        player.position,
        input.interactPressed,
        (name, spawnPos, facingY) => {
          player.setCheckpoint(spawnPos, facingY);
          player.triggerInteractAnimation();
          this.audio.playCheckpoint();
          this.ui.showToast(`${name} lit! Checkpoint saved`);
        },
        interactHint,
      );
      if (cpPrompt) activePrompt = cpPrompt;

      const portalPrompt = level.portal.update(
        dt,
        player.position,
        input.interactPressed,
        () => this.handleSkywayComplete(),
        interactHint,
      );
      if (portalPrompt) activePrompt = portalPrompt;

      if (!activePrompt && player.getNearbyClimbVolume()) {
        activePrompt = {
          label: "Climbing Cliff (Future Chapter)",
          actionHint: "!",
          kind: "climb",
        };
      }
      this.ui.setInteractionPrompt(activePrompt, input.usingTouch);

      this.cameraController.update(dt, player.getCameraFocusTarget(), input, this.physics, false);
    } else if (this.mode === "title" || this.mode === "completed") {
      player.visualUpdate(dt);
      level.portal.update(dt, player.position, false, () => undefined);
      this.cameraController.update(dt, player.getCameraFocusTarget(), input, this.physics, true);
    }

    if (this.mode !== "paused") {
      const reduced = this.quality.getProfile().reducedMotion;
      level.sky.update(dt, player.position, this.cameraController.camera.position);
      level.vegetation.update(dt, this.cameraController.camera.position, player.position);
      level.grass.update(dt, player.position, reduced);
      level.water.update(dt);
      level.ambientLife.update(dt);
    }
  }

  private refreshDebugMetrics(): void {
    if (!this.renderer || !this.player) return;
    const info = this.renderer.info;
    const profile = this.quality.getProfile();
    const { p50, p95 } = this.computeFramePercentiles();

    const veg = this.willowbrook?.vegetation ?? this.levelManager.getCurrent()?.vegetation;
    const grass = this.willowbrook?.grass ?? this.levelManager.getCurrent()?.grass;
    const treeLod = veg?.getTreeLodCounts() ?? { instanced: 0, billboarded: 0 };
    const floraCounts = veg?.getFloraCounts() ?? { flowers: 0, floraTotal: 0, vines: 0 };
    const grassCounts = grass?.getActiveCounts() ?? { grass: 0, flowers: 0 };

    this.debugMetrics.worldMode = this.worldMode;
    this.debugMetrics.fps = this.smoothFps;
    this.debugMetrics.frameTimeMs = this.smoothFrameMs;
    this.debugMetrics.p50FrameMs = p50;
    this.debugMetrics.p95FrameMs = p95;
    this.debugMetrics.drawCalls = this.lastFrameDrawCalls;
    this.debugMetrics.triangles = this.lastFrameTriangles;
    this.debugMetrics.geometries = info.memory.geometries;
    this.debugMetrics.textures = info.memory.textures;
    this.debugMetrics.loadedBytes = this.assets.getTotalBytesLoaded();
    this.debugMetrics.qualityPreset = this.quality.getPreset();
    this.debugMetrics.resolvedQuality = profile.tier;
    this.debugMetrics.pixelRatio = this.renderer.getPixelRatio();
    this.debugMetrics.bloomEnabled = this.useComposer && profile.bloomEnabled;
    this.debugMetrics.dofEnabled = this.useComposer && profile.dofEnabled;
    this.debugMetrics.motionBlurEnabled = this.useComposer && profile.motionBlurEnabled;
    this.debugMetrics.playerState = this.player.getState();
    this.debugMetrics.activeClip = this.player.getActiveClip();
    this.debugMetrics.locomotionPlaybackRate = this.player.getLocomotionPlaybackRate();
    this.debugMetrics.achievedSpeed = this.player.getAchievedSpeed();
    this.debugMetrics.requestedSpeed = this.player.getRequestedSpeed();
    this.debugMetrics.footGroundOffset = this.player.getFootGroundOffset();
    this.debugMetrics.grounded = this.player.isGrounded();
    this.debugMetrics.coyoteTimer = this.player.getCoyoteTimer();
    this.debugMetrics.position[0] = this.player.position.x;
    this.debugMetrics.position[1] = this.player.position.y;
    this.debugMetrics.position[2] = this.player.position.z;
    this.debugMetrics.velocity[0] = this.player.velocity.x;
    this.debugMetrics.velocity[1] = this.player.velocity.y;
    this.debugMetrics.velocity[2] = this.player.velocity.z;
    this.debugMetrics.colliderCount = this.physics.getColliderCount();
    const bldgLod = this.willowbrook?.getBuildingLodCounts() ?? { lod0: 0, lod1: 0 };
    const wildLod = this.willowbrook?.getWildlifeLodCounts() ?? { near: 0, far: 0 };
    const camP = this.cameraController.camera.position;

    this.debugMetrics.instancedTrees = treeLod.instanced;
    this.debugMetrics.billboardedTrees = treeLod.billboarded;
    this.debugMetrics.buildingsLod0 = bldgLod.lod0;
    this.debugMetrics.buildingsLod1 = bldgLod.lod1;
    this.debugMetrics.wildlifeNearLod = wildLod.near;
    this.debugMetrics.wildlifeFarLod = wildLod.far;
    this.debugMetrics.freeCamActive = this.cameraController.isFreeCamActive();
    this.debugMetrics.freeCamSpeed = this.cameraController.getFreeCamSpeed();
    this.debugMetrics.cameraPos[0] = camP.x;
    this.debugMetrics.cameraPos[1] = camP.y;
    this.debugMetrics.cameraPos[2] = camP.z;
    this.debugMetrics.activeGrassInstances = grassCounts.grass;
    this.debugMetrics.activeFlowerInstances = floraCounts.flowers + grassCounts.flowers;
    this.debugMetrics.activeFloraInstances = floraCounts.floraTotal;
    this.debugMetrics.activeVines = floraCounts.vines;
    this.debugMetrics.activeWildlife = this.willowbrook?.getActiveWildlifeCount() ?? 0;
    this.debugMetrics.activeParticles =
      this.willowbrook?.getActiveParticleCount() ??
      this.levelManager.getCurrent()?.getActiveParticleCount() ??
      0;
    this.debugMetrics.activeShadowCasters =
      this.willowbrook?.getActiveShadowCasters() ??
      this.levelManager.getCurrent()?.getActiveShadowCasters() ??
      0;
    this.debugMetrics.pointerLocked = this.input.isPointerLocked();
    this.debugMetrics.physicsSteps = this.physics.getLastSteps();
    this.debugMetrics.objectiveId = this.mission?.getActiveObjective().id ?? "skyway_dev";
  }

  private readonly handleResize = (): void => {
    if (!this.renderer) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    const dpr = this.quality.getPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.cameraController.resize(width, height);
    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(width, height);
    }
    if (this.cinematicPass) {
      this.cinematicPass.uniforms.uResolution.value.set(width, height);
    }
    this.levelManager.getCurrent()?.ambientLife.applyQuality(this.quality.getProfile(), dpr);
  };

  private readonly handleVisibilityChange = (): void => {
    this.tabHidden = document.hidden;
    if (document.hidden) {
      this.audio.setAmbienceActive(false);
      if (this.mode === "playing") {
        if (this.worldMode === "willowbrook") {
          this.persistSafeMissionProgress();
        }
        this.setMode("paused");
      }
    } else {
      this.lastTimestamp = performance.now();
      this.audio.setAmbienceActive(this.mode === "playing" || this.mode === "dialogue");
    }
  };

  private exposeDevHandle(): void {
    const win = window as unknown as { __LUMORA__?: unknown };
    win.__LUMORA__ = {
      getState: () => {
        this.refreshDebugMetrics();
        const level = this.levelManager.getCurrent();
        return {
          worldMode: this.worldMode,
          mode: this.mode,
          validatedClips: this.player?.getValidatedClipCount() ?? 0,
          missingClips: this.player?.getMissingClips() ?? [],
          mission: this.mission
            ? {
                activePart: this.mission.getActivePart(),
                activeObjective: this.mission.getActiveObjective(),
                objectives: this.mission.getObjectives(),
                flags: this.mission.getFlags(),
                lumiMode: this.willowbrook?.lumi.getMode() ?? "hidden",
              }
            : null,
          hasSavedMission: this.save.hasValidMission01Save(),
          coinsCollected: level?.collectibles.getCollectedCount() ?? 0,
          coinsTotal: level?.collectibles.getTotalCount() ?? 0,
          checkpointsLit: level?.checkpoints.getActivatedCount() ?? 0,
          totalAssetBytes: this.assets.getTotalBytesLoaded(),
          cameraYaw: this.cameraController.getYaw(),
          cameraPitch: this.cameraController.getPitch(),
          settings: this.save.getSettings(),
          metrics: { ...this.debugMetrics },
        };
      },
      teleportForTest: (x: number, y: number, z: number, facingY?: number) => {
        if (!this.player) return;
        const cap = this.player.getCapsuleParams();
        this.player.position.set(x, y, z);
        this.player.velocity.set(0, 0, 0);
        this.physics.teleportPlayer(this.player.position, cap.radius, cap.halfHeight);
        if (facingY !== undefined) {
          this.cameraController.snapBehind(this.player.getCameraFocusTarget(), facingY);
        }
      },
      setQuality: (preset: UserSettings["quality"]) => {
        const nextGraphics = presetDefaultsForGraphics(
          preset,
          this.currentSettings.graphics.reducedMotion,
        );
        this.applySettingsPatch({
          quality: preset,
          graphics: nextGraphics,
        });
      },
      updateSettings: (patch: Partial<UserSettings>) => this.applySettingsPatch(patch),
      triggerInteractForTest: () => this.input.triggerInteractNeutral(),
      openMapForTest: (tab?: "map" | "journal") => this.handleOpenMapJournal(tab ?? "map"),
      toggleColliders: () => this.physics.setDebugVisible(!this.physics.isDebugVisible()),
      setFreeCamPose: (x: number, y: number, z: number, yaw: number, pitch: number) => {
        this.cameraController.setFreeCamPose(x, y, z, yaw, pitch);
        this.ui.setFreeCamBanner(true);
      },
      exitFreeCam: () => {
        this.cameraController.setFreeCam(false);
        this.ui.setFreeCamBanner(false);
      },
      reloadWorldForLeakTest: () => {
        if (this.worldMode === "willowbrook") {
          this.buildWillowbrookWorld();
        } else {
          this.loadSkywayLevel(this.currentLevelId);
        }
      },
      restartLevel: () =>
        this.worldMode === "willowbrook" ? this.handleStartNewGame() : this.restartSkywayLevel(),
    };
  }

  dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("orientationchange", this.handleResize);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.canvas.removeEventListener("webglcontextlost", this.handleContextLost);
    this.canvas.removeEventListener("webglcontextrestored", this.handleContextRestored);
    this.willowbrook?.dispose();
    this.levelManager.unload();
    this.player?.dispose();
    this.physics.dispose();
    this.assets.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.ui.dispose();
    this.composer?.dispose();
    this.composerTarget?.dispose();
    this.renderer?.dispose();
  }
}
