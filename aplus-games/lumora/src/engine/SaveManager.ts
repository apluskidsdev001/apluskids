import type {
  ControlAction,
  GraphicsAdvancedSettings,
  HintTextSize,
  KeyBindings,
  LevelProgress,
  Mission01Flags,
  Mission01SaveState,
  MobileControlSettings,
  ObjectiveStatus,
  QualityPreset,
  SaveData,
  ShadowQualityOption,
  StorageWriteResult,
  UserSettings,
  Vec3Tuple,
} from "../types/game";
import { DEFAULT_GRAPHICS_SETTINGS } from "./QualityManager";

const STORAGE_KEY = "lumora_save_v3";
const LEGACY_KEYS = ["lumora_save_v2", "lumora_save_v1"] as const;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveForward: { primary: "KeyW", secondary: "ArrowUp" },
  moveBackward: { primary: "KeyS", secondary: "ArrowDown" },
  moveLeft: { primary: "KeyA", secondary: "ArrowLeft" },
  moveRight: { primary: "KeyD", secondary: "ArrowRight" },
  jump: { primary: "Space" },
  run: { primary: "ShiftLeft", secondary: "ShiftRight" },
  crouch: { primary: "ControlLeft", secondary: "KeyC" },
  interact: { primary: "KeyE" },
  pause: { primary: "Escape" },
};

export const DEFAULT_MOBILE_SETTINGS: MobileControlSettings = {
  joystickSize: 1.0,
  joystickOpacity: 0.85,
  touchSensitivity: 1.0,
  leftHanded: false,
  showOnDesktop: false,
};

function detectSystemReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );
}

export const DEFAULT_SETTINGS: UserSettings = {
  quality: "auto",
  graphics: {
    ...DEFAULT_GRAPHICS_SETTINGS,
    reducedMotion: false,
  },
  cameraSensitivity: 1.0,
  cameraSensitivityX: 1.0,
  cameraSensitivityY: 0.85,
  invertY: false,
  muted: false,
  volume: 0.72,
  hintTextSize: "normal",
  companionHints: true,
  keyBindings: cloneBindings(DEFAULT_KEY_BINDINGS),
  mobile: { ...DEFAULT_MOBILE_SETTINGS },
};

export function cloneBindings(src: KeyBindings): KeyBindings {
  const out = {} as KeyBindings;
  for (const key of Object.keys(DEFAULT_KEY_BINDINGS) as ControlAction[]) {
    const slot = src[key] ?? DEFAULT_KEY_BINDINGS[key];
    out[key] = slot.secondary
      ? { primary: slot.primary, secondary: slot.secondary }
      : { primary: slot.primary };
  }
  return out;
}

export function formatKeyCodeLabel(code: string | undefined): string {
  if (!code) return "—";
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  switch (code) {
    case "Space":
      return "Space";
    case "ShiftLeft":
    case "ShiftRight":
      return "Shift";
    case "ControlLeft":
    case "ControlRight":
      return "Ctrl";
    case "AltLeft":
    case "AltRight":
      return "Alt";
    case "ArrowUp":
      return "↑";
    case "ArrowDown":
      return "↓";
    case "ArrowLeft":
      return "←";
    case "ArrowRight":
      return "→";
    case "Escape":
      return "Esc";
    case "Tab":
      return "Tab";
    case "Enter":
      return "Enter";
    case "Backspace":
      return "Bksp";
    default:
      return code;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isQualityPreset(value: unknown): value is QualityPreset {
  return (
    value === "auto" ||
    value === "low" ||
    value === "medium" ||
    value === "high" ||
    value === "ultra"
  );
}

function isShadowOption(value: unknown): value is ShadowQualityOption {
  return (
    value === "auto" ||
    value === "off" ||
    value === "low" ||
    value === "medium" ||
    value === "high"
  );
}

function isHintSize(value: unknown): value is HintTextSize {
  return value === "normal" || value === "large";
}

function isObjectiveStatus(value: unknown): value is ObjectiveStatus {
  return (
    value === "available" ||
    value === "active" ||
    value === "objective_complete" ||
    value === "ready_to_resolve" ||
    value === "complete"
  );
}

function sanitizeKeyBindings(raw: unknown): KeyBindings {
  const result = cloneBindings(DEFAULT_KEY_BINDINGS);
  if (!raw || typeof raw !== "object") return result;
  const obj = raw as Partial<Record<ControlAction, { primary?: unknown; secondary?: unknown }>>;
  for (const action of Object.keys(DEFAULT_KEY_BINDINGS) as ControlAction[]) {
    const slot = obj[action];
    if (!slot || typeof slot !== "object") continue;
    if (typeof slot.primary === "string" && slot.primary.length > 0 && slot.primary.length <= 24) {
      result[action] = {
        primary: slot.primary,
        ...(typeof slot.secondary === "string" &&
        slot.secondary.length > 0 &&
        slot.secondary.length <= 24
          ? { secondary: slot.secondary }
          : {}),
      };
    }
  }
  if (result.pause.secondary === "KeyP") {
    delete result.pause.secondary;
  }
  return result;
}

function sanitizeMobile(raw: unknown): MobileControlSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_MOBILE_SETTINGS };
  const m = raw as Partial<MobileControlSettings>;
  return {
    joystickSize:
      typeof m.joystickSize === "number" && Number.isFinite(m.joystickSize)
        ? clamp(m.joystickSize, 0.75, 1.35)
        : DEFAULT_MOBILE_SETTINGS.joystickSize,
    joystickOpacity:
      typeof m.joystickOpacity === "number" && Number.isFinite(m.joystickOpacity)
        ? clamp(m.joystickOpacity, 0.35, 1.0)
        : DEFAULT_MOBILE_SETTINGS.joystickOpacity,
    touchSensitivity:
      typeof m.touchSensitivity === "number" && Number.isFinite(m.touchSensitivity)
        ? clamp(m.touchSensitivity, 0.4, 2.2)
        : DEFAULT_MOBILE_SETTINGS.touchSensitivity,
    leftHanded: typeof m.leftHanded === "boolean" ? m.leftHanded : DEFAULT_MOBILE_SETTINGS.leftHanded,
    showOnDesktop:
      typeof m.showOnDesktop === "boolean" ? m.showOnDesktop : DEFAULT_MOBILE_SETTINGS.showOnDesktop,
  };
}

function sanitizeGraphics(raw: unknown): GraphicsAdvancedSettings {
  const sysReduced = detectSystemReducedMotion();
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_GRAPHICS_SETTINGS, reducedMotion: sysReduced };
  }
  const g = raw as Partial<GraphicsAdvancedSettings>;
  return {
    renderScale:
      typeof g.renderScale === "number" && Number.isFinite(g.renderScale)
        ? clamp(g.renderScale, 0.65, 1.25)
        : DEFAULT_GRAPHICS_SETTINGS.renderScale,
    shadowQuality: isShadowOption(g.shadowQuality)
      ? g.shadowQuality
      : DEFAULT_GRAPHICS_SETTINGS.shadowQuality,
    vegetationDensity:
      typeof g.vegetationDensity === "number" && Number.isFinite(g.vegetationDensity)
        ? clamp(g.vegetationDensity, 0.25, 1.35)
        : DEFAULT_GRAPHICS_SETTINGS.vegetationDensity,
    viewDistance:
      typeof g.viewDistance === "number" && Number.isFinite(g.viewDistance)
        ? clamp(g.viewDistance, 0.65, 1.35)
        : DEFAULT_GRAPHICS_SETTINGS.viewDistance,
    fogEnabled: typeof g.fogEnabled === "boolean" ? g.fogEnabled : DEFAULT_GRAPHICS_SETTINGS.fogEnabled,
    bloomEnabled:
      typeof g.bloomEnabled === "boolean" ? g.bloomEnabled : DEFAULT_GRAPHICS_SETTINGS.bloomEnabled,
    dofEnabled: typeof g.dofEnabled === "boolean" ? g.dofEnabled : DEFAULT_GRAPHICS_SETTINGS.dofEnabled,
    motionBlurEnabled:
      typeof g.motionBlurEnabled === "boolean" ? g.motionBlurEnabled : false,
    reducedMotion: typeof g.reducedMotion === "boolean" ? g.reducedMotion : sysReduced,
  };
}

function sanitizeMission01(raw: unknown): Mission01SaveState | null {
  if (!raw || typeof raw !== "object") return null;
  const m = raw as Partial<Mission01SaveState>;
  if (m.missionId !== "mission_01_a_new_beginning") return null;

  const rawPos = m.lastValidSpawn?.position;
  const validPos =
    Array.isArray(rawPos) &&
    rawPos.length === 3 &&
    rawPos.every((v) => typeof v === "number" && Number.isFinite(v)) &&
    Math.abs(rawPos[0]) <= 55 &&
    rawPos[2] >= -96 &&
    rawPos[2] <= 40 &&
    rawPos[1] >= -5 &&
    rawPos[1] <= 30;

  const spawnPos: Vec3Tuple = validPos
    ? [rawPos[0], rawPos[1], rawPos[2]]
    : [0, 0.3, 24.0];
  const facingY =
    typeof m.lastValidSpawn?.facingY === "number" && Number.isFinite(m.lastValidSpawn.facingY)
      ? m.lastValidSpawn.facingY
      : Math.PI;

  const rawFlags = (m.flags ?? {}) as Partial<Mission01Flags>;
  const flags: Mission01Flags = {
    enteredVillageSquare: Boolean(rawFlags.enteredVillageSquare),
    visitedOverlook: Boolean(rawFlags.visitedOverlook),
    glimmerDiscovered: Boolean(rawFlags.glimmerDiscovered),
    glimmerInspected: Boolean(rawFlags.glimmerInspected),
    part01Complete: Boolean(rawFlags.part01Complete),
    trailLandmark1Reached: Boolean(rawFlags.trailLandmark1Reached),
    trailObstaclePassed: Boolean(rawFlags.trailObstaclePassed),
    clearingEntered: Boolean(rawFlags.clearingEntered),
    lanternShellExamined: Boolean(rawFlags.lanternShellExamined),
    lanternPulseTriggered: Boolean(rawFlags.lanternPulseTriggered),
    lumiAwakened: Boolean(rawFlags.lumiAwakened),
    lumiCompanionActive: Boolean(rawFlags.lumiCompanionActive),
    returnedToVillage: Boolean(rawFlags.returnedToVillage),
    rowanSpoken: Boolean(rawFlags.rowanSpoken),
    mapExamined: Boolean(rawFlags.mapExamined),
    journalUnlocked: Boolean(rawFlags.journalUnlocked),
    officialCheckpointActivated: Boolean(rawFlags.officialCheckpointActivated),
    mission01Complete: Boolean(rawFlags.mission01Complete),
    bridgeVisited: Boolean(rawFlags.bridgeVisited),
    tutorialDismissed: Boolean(rawFlags.tutorialDismissed),
  };

  // Enforce strict causal consistency on load
  if (flags.mission01Complete) flags.officialCheckpointActivated = true;
  if (flags.officialCheckpointActivated) flags.mapExamined = true;
  if (flags.mapExamined) {
    flags.journalUnlocked = true;
    flags.rowanSpoken = true;
  }
  if (flags.rowanSpoken) flags.returnedToVillage = true;
  if (flags.returnedToVillage) flags.lumiAwakened = true;
  if (flags.lumiAwakened) {
    flags.lumiCompanionActive = true;
    flags.lanternPulseTriggered = true;
  }
  if (flags.lanternPulseTriggered) flags.lanternShellExamined = true;
  if (flags.lanternShellExamined) flags.clearingEntered = true;
  if (flags.clearingEntered) flags.glimmerInspected = true;
  if (flags.glimmerInspected) {
    flags.glimmerDiscovered = true;
    flags.part01Complete = true;
  }

  const objectives: Record<string, ObjectiveStatus> = {};
  if (m.objectives && typeof m.objectives === "object") {
    for (const [id, st] of Object.entries(m.objectives)) {
      if (typeof id === "string" && isObjectiveStatus(st)) {
        objectives[id] = st;
      }
    }
  }

  return {
    missionId: "mission_01_a_new_beginning",
    activePart:
      typeof m.activePart === "number" && Number.isInteger(m.activePart)
        ? clamp(m.activePart, 1, 6)
        : 1,
    currentObjectiveId:
      typeof m.currentObjectiveId === "string" && m.currentObjectiveId.length > 0
        ? m.currentObjectiveId
        : flags.glimmerDiscovered
          ? "m01_p01_inspect_glimmer"
          : "m01_p01_explore_village",
    objectives,
    flags,
    activeLightstoneId:
      typeof m.activeLightstoneId === "string" && m.activeLightstoneId.length > 0
        ? m.activeLightstoneId
        : "ls_willowbrook_outskirts",
    lastValidSpawn: {
      position: spawnPos,
      facingY,
    },
    playTimeSeconds:
      typeof m.playTimeSeconds === "number" && Number.isFinite(m.playTimeSeconds)
        ? Math.max(0, m.playTimeSeconds)
        : 0,
    updatedAtIso:
      typeof m.updatedAtIso === "string" ? m.updatedAtIso : new Date().toISOString(),
  };
}

function createDefaultSave(): SaveData {
  return {
    version: 3,
    unlockedLevel: 1,
    settings: {
      ...DEFAULT_SETTINGS,
      graphics: {
        ...DEFAULT_GRAPHICS_SETTINGS,
        reducedMotion: detectSystemReducedMotion(),
      },
      keyBindings: cloneBindings(DEFAULT_KEY_BINDINGS),
      mobile: { ...DEFAULT_MOBILE_SETTINGS },
    },
    levels: {},
    mission01: null,
  };
}

export class SaveManager {
  private data: SaveData;
  private corruptRecovered = false;

  constructor() {
    this.data = this.load();
  }

  wasCorruptSaveRecovered(): boolean {
    return this.corruptRecovered;
  }

  private load(): SaveData {
    try {
      let raw: string | null = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        for (const legacyKey of LEGACY_KEYS) {
          raw = window.localStorage.getItem(legacyKey);
          if (raw) break;
        }
      }
      if (!raw) return createDefaultSave();

      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (!parsed || typeof parsed !== "object") {
        this.corruptRecovered = true;
        return createDefaultSave();
      }

      const s = parsed.settings as Partial<UserSettings> | undefined;
      const baseSens =
        typeof s?.cameraSensitivity === "number" && Number.isFinite(s.cameraSensitivity)
          ? clamp(s.cameraSensitivity, 0.35, 2.2)
          : DEFAULT_SETTINGS.cameraSensitivity;

      const settings: UserSettings = {
        quality: isQualityPreset(s?.quality) ? s.quality : DEFAULT_SETTINGS.quality,
        graphics: sanitizeGraphics(s?.graphics),
        cameraSensitivity: baseSens,
        cameraSensitivityX:
          typeof s?.cameraSensitivityX === "number" && Number.isFinite(s.cameraSensitivityX)
            ? clamp(s.cameraSensitivityX, 0.35, 2.4)
            : baseSens,
        cameraSensitivityY:
          typeof s?.cameraSensitivityY === "number" && Number.isFinite(s.cameraSensitivityY)
            ? clamp(s.cameraSensitivityY, 0.35, 2.4)
            : clamp(baseSens * 0.85, 0.35, 2.4),
        invertY: typeof s?.invertY === "boolean" ? s.invertY : DEFAULT_SETTINGS.invertY,
        muted: typeof s?.muted === "boolean" ? s.muted : DEFAULT_SETTINGS.muted,
        volume:
          typeof s?.volume === "number" && Number.isFinite(s.volume)
            ? clamp(s.volume, 0, 1)
            : DEFAULT_SETTINGS.volume,
        hintTextSize: isHintSize(s?.hintTextSize) ? s.hintTextSize : DEFAULT_SETTINGS.hintTextSize,
        companionHints: typeof s?.companionHints === "boolean" ? s.companionHints : true,
        keyBindings: sanitizeKeyBindings(s?.keyBindings),
        mobile: sanitizeMobile(s?.mobile),
      };

      const levels: Record<number, LevelProgress> = {};
      if (parsed.levels && typeof parsed.levels === "object") {
        for (const [k, v] of Object.entries(parsed.levels)) {
          const id = Number(k);
          if (!Number.isInteger(id) || id < 1 || id > 20 || !v || typeof v !== "object") continue;
          const lp = v as Partial<LevelProgress>;
          levels[id] = {
            completed: Boolean(lp.completed),
            bestCoins: typeof lp.bestCoins === "number" ? Math.max(0, Math.floor(lp.bestCoins)) : 0,
            totalCoins: typeof lp.totalCoins === "number" ? Math.max(0, Math.floor(lp.totalCoins)) : 0,
            bestStars: typeof lp.bestStars === "number" ? clamp(Math.floor(lp.bestStars), 0, 3) : 0,
            bestTimeSeconds:
              typeof lp.bestTimeSeconds === "number" && Number.isFinite(lp.bestTimeSeconds)
                ? Math.max(0, lp.bestTimeSeconds)
                : null,
          };
        }
      }

      const unlockedLevel =
        typeof parsed.unlockedLevel === "number" && Number.isInteger(parsed.unlockedLevel)
          ? clamp(parsed.unlockedLevel, 1, 20)
          : 1;

      const mission01 = sanitizeMission01(parsed.mission01);
      return { version: 3, unlockedLevel, settings, levels, mission01 };
    } catch {
      this.corruptRecovered = true;
      return createDefaultSave();
    }
  }

  private persist(): StorageWriteResult {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      return { ok: true };
    } catch (err) {
      const reason =
        err instanceof Error ? err.message : "Browser storage unavailable or quota exceeded.";
      return { ok: false, error: reason };
    }
  }

  getSettings(): UserSettings {
    return {
      ...this.data.settings,
      graphics: { ...this.data.settings.graphics },
      keyBindings: cloneBindings(this.data.settings.keyBindings),
      mobile: { ...this.data.settings.mobile },
    };
  }

  updateSettings(patch: Partial<UserSettings>): UserSettings {
    this.data.settings = {
      ...this.data.settings,
      ...patch,
      graphics: patch.graphics
        ? { ...this.data.settings.graphics, ...patch.graphics }
        : { ...this.data.settings.graphics },
      keyBindings: patch.keyBindings
        ? cloneBindings(patch.keyBindings)
        : cloneBindings(this.data.settings.keyBindings),
      mobile: patch.mobile
        ? { ...this.data.settings.mobile, ...patch.mobile }
        : { ...this.data.settings.mobile },
    };
    this.persist();
    return this.getSettings();
  }

  resetControlsToDefaults(): UserSettings {
    return this.updateSettings({
      keyBindings: cloneBindings(DEFAULT_KEY_BINDINGS),
      mobile: { ...DEFAULT_MOBILE_SETTINGS },
    });
  }

  hasValidMission01Save(): boolean {
    return this.data.mission01 !== null;
  }

  getMission01Save(): Mission01SaveState | null {
    if (!this.data.mission01) return null;
    return {
      ...this.data.mission01,
      objectives: { ...this.data.mission01.objectives },
      flags: { ...this.data.mission01.flags },
      lastValidSpawn: {
        position: [...this.data.mission01.lastValidSpawn.position] as Vec3Tuple,
        facingY: this.data.mission01.lastValidSpawn.facingY,
      },
    };
  }

  saveMission01State(state: Mission01SaveState): StorageWriteResult {
    this.data.mission01 = {
      ...state,
      objectives: { ...state.objectives },
      flags: { ...state.flags },
      lastValidSpawn: {
        position: [...state.lastValidSpawn.position] as Vec3Tuple,
        facingY: state.lastValidSpawn.facingY,
      },
      updatedAtIso: new Date().toISOString(),
    };
    return this.persist();
  }

  clearMission01Save(): StorageWriteResult {
    this.data.mission01 = null;
    return this.persist();
  }

  getLevelProgress(levelId: number): LevelProgress | null {
    return this.data.levels[levelId] ? { ...this.data.levels[levelId] } : null;
  }

  recordCompletion(
    levelId: number,
    coinsCollected: number,
    totalCoins: number,
    stars: number,
    elapsedSeconds: number,
  ): { isNewBest: boolean; progress: LevelProgress } {
    const existing = this.data.levels[levelId];
    const isNewBest =
      !existing ||
      !existing.completed ||
      stars > existing.bestStars ||
      coinsCollected > existing.bestCoins ||
      (existing.bestTimeSeconds !== null && elapsedSeconds < existing.bestTimeSeconds);

    const next: LevelProgress = {
      completed: true,
      bestCoins: Math.max(existing?.bestCoins ?? 0, coinsCollected),
      totalCoins,
      bestStars: Math.max(existing?.bestStars ?? 0, stars),
      bestTimeSeconds:
        existing?.bestTimeSeconds != null
          ? Math.min(existing.bestTimeSeconds, elapsedSeconds)
          : elapsedSeconds,
    };
    this.data.levels[levelId] = next;
    if (levelId >= this.data.unlockedLevel && levelId < 20) {
      this.data.unlockedLevel = levelId + 1;
    }
    this.persist();
    return { isNewBest, progress: { ...next } };
  }
}
