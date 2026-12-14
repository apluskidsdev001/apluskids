import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ENVIRONMENT_ASSETS, VEGETATION_ASSETS } from "./config/assets";
import { getLevelById } from "./config/levels";
import { AssetManager } from "./engine/AssetManager";
import { AudioManager } from "./engine/AudioManager";
import { PhysicsWorld } from "./engine/PhysicsWorld";
import { QualityManager, type QualityProfile } from "./engine/QualityManager";
import { SaveManager, formatKeyCodeLabel } from "./engine/SaveManager";
import { CameraController } from "./gameplay/CameraController";
import { InputManager } from "./gameplay/InputManager";
import { PlayerController } from "./gameplay/PlayerController";
import type {
  DebugMetrics,
  EnvironmentAssetKey,
  GameMode,
  InteractionPrompt,
  UserSettings,
  VegetationAssetKey,
} from "./types/game";
import { GameUI } from "./ui/GameUI";
import { LevelManager } from "./world/LevelManager";

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly uiRoot: HTMLElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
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

  private player: PlayerController | null = null;
  private mode: GameMode = "loading";
  private currentLevelId = 1;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private levelElapsed = 0;
  private tabHidden = false;
  private smoothFps = 60;
  private smoothFrameMs = 16.6;
  private debugUpdateAccum = 0;
  private lastFrameDrawCalls = 0;
  private lastFrameTriangles = 0;

  private readonly debugMetrics: DebugMetrics = {
    fps: 60,
    frameTimeMs: 16.6,
    drawCalls: 0,
    triangles: 0,
    geometries: 0,
    textures: 0,
    qualityPreset: "auto",
    resolvedQuality: "medium",
    pixelRatio: 1,
    bloomEnabled: false,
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
    activeGrassInstances: 0,
    activeFlowerInstances: 0,
    activeFloraInstances: 0,
    activeVines: 0,
    activeParticles: 0,
    activeShadowCasters: 0,
    pointerLocked: false,
    physicsSteps: 0,
  };

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;

    this.currentSettings = this.save.getSettings();
    this.quality = new QualityManager(this.currentSettings.quality);
    this.audio = new AudioManager(this.currentSettings.muted, this.currentSettings.volume);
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

    this.ui = new GameUI(this.uiRoot, this.input, {
      onStartPlay: () => this.startPlaying(),
      onResume: () => this.resumePlaying(),
      onPause: () => this.setMode("paused"),
      onRestart: () => this.restartLevel(),
      onUpdateSettings: (patch) => this.applySettingsPatch(patch),
      onResetControls: () => this.resetControls(),
      onRebindingChange: (active) => this.input.setRebindingActive(active),
      onToggleFullscreen: () => this.toggleFullscreen(),
      onToggleColliderDebug: () => this.physics.setDebugVisible(!this.physics.isDebugVisible()),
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
      this.ui.showUnsupported("Your device or browser does not currently support WebGL 2.");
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
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = initialProfile.shadowsEnabled;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.info.autoReset = false;

    this.configurePostProcessing(initialProfile);
    this.handleResize();

    this.quality.onChange((profile, pixelRatio) => this.applyQuality(profile, pixelRatio));
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("orientationchange", this.handleResize);
    document.addEventListener("visibilitychange", this.handleVisibilityChange);

    try {
      this.ui.setLoadingProgress(0.05, "Initializing physics engine...");
      await this.physics.init();
      if (import.meta.env.DEV) {
        this.physics.attachDebugScene(this.scene);
      }

      const envKeys = Object.keys(ENVIRONMENT_ASSETS) as EnvironmentAssetKey[];
      const vegKeys = Object.keys(VEGETATION_ASSETS) as VegetationAssetKey[];
      const { character } = await this.assets.loadAll(envKeys, vegKeys, (ratio, label) => {
        this.ui.setLoadingProgress(0.1 + ratio * 0.85, label);
      });

      this.player = new PlayerController(
        character.scene,
        character.animations,
        this.physics,
        this.audio,
      );
      this.player.onRespawn(() => {
        this.ui.showToast("Back at the Light Beacon!");
      });
      this.scene.add(this.player.root);

      this.loadLevel(this.currentLevelId);
      this.ui.setLoadingProgress(1, "Ready!");
      this.setMode("title");

      if (import.meta.env.DEV) {
        this.exposeDevHandle();
      }

      this.lastTimestamp = performance.now();
      this.rafId = window.requestAnimationFrame(this.loop);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to initialize LUMORA.";
      this.ui.showUnsupported(msg);
    }
  }

  private configurePostProcessing(profile: QualityProfile): void {
    if (!this.renderer) return;

    if (!profile.bloomEnabled) {
      this.useComposer = false;
      return;
    }

    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);

    if (!this.composer) {
      this.composerTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: profile.tier === "high" ? 2 : 0,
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
      this.composer.addPass(new OutputPass());
    }

    if (this.bloomPass) {
      this.bloomPass.strength = profile.bloomStrength;
      this.bloomPass.radius = profile.bloomRadius;
      this.bloomPass.threshold = profile.bloomThreshold;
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

  private loadLevel(levelId: number): void {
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

  private startPlaying(): void {
    this.audio.unlock();
    if (this.player) {
      const def = getLevelById(this.currentLevelId);
      this.cameraController.snapBehind(this.player.getCameraFocusTarget(), def.spawn.facingY);
    }
    this.setMode("playing");
    this.input.requestPointerLock();
    this.ui.showToast("Collect Lumora Coins & reach the Portal!");
  }

  private resumePlaying(): void {
    this.audio.unlock();
    this.setMode("playing");
    this.input.requestPointerLock();
  }

  private restartLevel(): void {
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
    this.ui.showToast("Level restarted!");
  }

  private setMode(next: GameMode): void {
    this.mode = next;
    this.input.setGameplayActive(next === "playing");
    const touchUi = this.input.isTouchDevice();
    this.ui.setMode(next, touchUi);
    this.ui.setPointerLockActive(this.input.isPointerLocked(), next === "playing" && !touchUi);
  }

  private applySettingsPatch(patch: Partial<UserSettings>): void {
    const next = this.save.updateSettings(patch);
    this.applyResolvedSettings(next, patch.quality !== undefined);
  }

  private resetControls(): void {
    const next = this.save.resetControlsToDefaults();
    this.applyResolvedSettings(next, false);
    this.ui.showToast("Controls reset to defaults");
  }

  private applyResolvedSettings(next: UserSettings, qualityChanged: boolean): void {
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
      this.quality.setPreset(next.quality);
    }
  }

  private applyQuality(profile: QualityProfile, pixelRatio: number): void {
    if (!this.renderer) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.shadowMap.enabled = profile.shadowsEnabled;
    this.renderer.shadowMap.needsUpdate = true;
    this.configurePostProcessing(profile);
    this.levelManager.applyQuality(profile, this.renderer);
  }

  private toggleFullscreen(): void {
    const root = document.getElementById("game-root") ?? document.documentElement;
    if (!document.fullscreenElement) {
      void root.requestFullscreen?.().catch(() => undefined);
    } else {
      void document.exitFullscreen?.().catch(() => undefined);
    }
  }

  private handleComplete(): void {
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

  private readonly loop = (timestamp: number): void => {
    this.rafId = window.requestAnimationFrame(this.loop);
    if (this.tabHidden || !this.renderer || !this.player) return;

    const rawDt = Math.max(0.0001, (timestamp - this.lastTimestamp) / 1000);
    this.lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    const instFps = 1 / Math.max(0.001, rawDt);
    this.smoothFps += (instFps - this.smoothFps) * 0.08;
    this.smoothFrameMs += (rawDt * 1000 - this.smoothFrameMs) * 0.08;

    const input = this.input.sample();
    if (input.pausePressed && this.mode === "playing") {
      this.setMode("paused");
    }

    const level = this.levelManager.getCurrent();
    if (level) {
      if (this.mode === "playing") {
        this.levelElapsed += dt;
        this.quality.recordFrame(rawDt);

        const cameraYaw = this.cameraController.getYaw();
        this.player.queueEdgeInputs(input);
        this.physics.step(dt, (fixedDt) => {
          this.player!.fixedUpdate(fixedDt, input, cameraYaw, level.definition.climbVolumes);
        });

        this.player.visualUpdate(dt);

        level.collectibles.update(dt, this.player.position, (collected, total) => {
          this.audio.playCoin();
          this.ui.setCoins(collected, total, true);
        });

        const interactHint = formatKeyCodeLabel(this.currentSettings.keyBindings.interact.primary);
        let activePrompt: InteractionPrompt | null = null;
        const cpPrompt = level.checkpoints.update(
          dt,
          this.player.position,
          input.interactPressed,
          (name, spawnPos, facingY) => {
            this.player!.setCheckpoint(spawnPos, facingY);
            this.player!.triggerInteractAnimation();
            this.audio.playCheckpoint();
            this.ui.showToast(`${name} lit! Checkpoint saved`);
          },
          interactHint,
        );
        if (cpPrompt) activePrompt = cpPrompt;

        const portalPrompt = level.portal.update(
          dt,
          this.player.position,
          input.interactPressed,
          () => this.handleComplete(),
          interactHint,
        );
        if (portalPrompt) activePrompt = portalPrompt;

        if (!activePrompt && this.player.getNearbyClimbVolume()) {
          activePrompt = {
            label: "Climbing Cliff (Unlocks in Chapter 2)",
            actionHint: "!",
            kind: "climb",
          };
        }
        this.ui.setInteractionPrompt(activePrompt, input.usingTouch);

        this.cameraController.update(
          dt,
          this.player.getCameraFocusTarget(),
          input,
          this.physics,
          false,
        );
      } else if (this.mode === "title" || this.mode === "completed") {
        this.player.visualUpdate(dt);
        level.portal.update(dt, this.player.position, false, () => undefined);
        this.cameraController.update(
          dt,
          this.player.getCameraFocusTarget(),
          input,
          this.physics,
          true,
        );
      }

      if (this.mode !== "paused") {
        level.sky.update(dt, this.player.position, this.cameraController.camera.position);
        level.vegetation.update(dt, this.cameraController.camera.position, this.player.position);
        level.grass.update(dt, this.player.position);
        level.water.update(dt);
        level.ambientLife.update(dt);
      }
    }

    // Reset renderer stats manually so EffectComposer reports TRUE full-frame draw calls & tris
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

  private refreshDebugMetrics(): void {
    if (!this.renderer || !this.player) return;
    const info = this.renderer.info;
    const level = this.levelManager.getCurrent();
    const treeLod = level?.vegetation.getTreeLodCounts() ?? { instanced: 0, billboarded: 0 };
    const floraCounts = level?.vegetation.getFloraCounts() ?? { flowers: 0, floraTotal: 0, vines: 0 };
    const grassCounts = level?.grass.getActiveCounts() ?? { grass: 0, flowers: 0 };
    const profile = this.quality.getProfile();

    this.debugMetrics.fps = this.smoothFps;
    this.debugMetrics.frameTimeMs = this.smoothFrameMs;
    this.debugMetrics.drawCalls = this.lastFrameDrawCalls;
    this.debugMetrics.triangles = this.lastFrameTriangles;
    this.debugMetrics.geometries = info.memory.geometries;
    this.debugMetrics.textures = info.memory.textures;
    this.debugMetrics.qualityPreset = this.quality.getPreset();
    this.debugMetrics.resolvedQuality = profile.tier;
    this.debugMetrics.pixelRatio = this.renderer.getPixelRatio();
    this.debugMetrics.bloomEnabled = this.useComposer;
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
    this.debugMetrics.instancedTrees = treeLod.instanced;
    this.debugMetrics.billboardedTrees = treeLod.billboarded;
    this.debugMetrics.activeGrassInstances = grassCounts.grass;
    this.debugMetrics.activeFlowerInstances = floraCounts.flowers + grassCounts.flowers;
    this.debugMetrics.activeFloraInstances = floraCounts.floraTotal;
    this.debugMetrics.activeVines = floraCounts.vines;
    this.debugMetrics.activeParticles = level?.getActiveParticleCount() ?? 0;
    this.debugMetrics.activeShadowCasters = level?.getActiveShadowCasters() ?? 0;
    this.debugMetrics.pointerLocked = this.input.isPointerLocked();
    this.debugMetrics.physicsSteps = this.physics.getLastSteps();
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
    this.levelManager.getCurrent()?.ambientLife.applyQuality(this.quality.getProfile(), dpr);
  };

  private readonly handleVisibilityChange = (): void => {
    this.tabHidden = document.hidden;
    if (document.hidden && this.mode === "playing") {
      this.setMode("paused");
    } else if (!document.hidden) {
      this.lastTimestamp = performance.now();
    }
  };

  private exposeDevHandle(): void {
    const win = window as unknown as { __LUMORA__?: unknown };
    win.__LUMORA__ = {
      getState: () => {
        this.refreshDebugMetrics();
        const level = this.levelManager.getCurrent();
        return {
          mode: this.mode,
          validatedClips: this.player?.getValidatedClipCount() ?? 0,
          missingClips: this.player?.getMissingClips() ?? [],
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
      teleportForTest: (x: number, y: number, z: number) => {
        if (!this.player) return;
        const cap = this.player.getCapsuleParams();
        this.player.position.set(x, y, z);
        this.player.velocity.set(0, 0, 0);
        this.physics.teleportPlayer(this.player.position, cap.radius, cap.halfHeight);
      },
      setQuality: (preset: UserSettings["quality"]) => this.applySettingsPatch({ quality: preset }),
      toggleColliders: () => this.physics.setDebugVisible(!this.physics.isDebugVisible()),
      reloadLevelForLeakTest: () => this.loadLevel(this.currentLevelId),
      restartLevel: () => this.restartLevel(),
    };
  }

  dispose(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("orientationchange", this.handleResize);
    document.removeEventListener("visibilitychange", this.handleVisibilityChange);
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
