import type {
  ControlAction,
  KeyBindings,
  LevelProgress,
  MobileControlSettings,
  QualityPreset,
  SaveData,
  UserSettings,
} from "../types/game";

const STORAGE_KEY = "lumora_save_v2";
const LEGACY_STORAGE_KEY = "lumora_save_v1";

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveForward: { primary: "KeyW", secondary: "ArrowUp" },
  moveBackward: { primary: "KeyS", secondary: "ArrowDown" },
  moveLeft: { primary: "KeyA", secondary: "ArrowLeft" },
  moveRight: { primary: "KeyD", secondary: "ArrowRight" },
  jump: { primary: "Space" },
  run: { primary: "ShiftLeft", secondary: "ShiftRight" },
  crouch: { primary: "ControlLeft", secondary: "KeyC" },
  interact: { primary: "KeyE" },
  pause: { primary: "Escape", secondary: "KeyP" },
};

export const DEFAULT_MOBILE_SETTINGS: MobileControlSettings = {
  joystickSize: 1.0,
  joystickOpacity: 0.85,
  touchSensitivity: 1.0,
  leftHanded: false,
  showOnDesktop: false,
};

export const DEFAULT_SETTINGS: UserSettings = {
  quality: "auto",
  cameraSensitivity: 1.0,
  cameraSensitivityX: 1.0,
  cameraSensitivityY: 0.85,
  invertY: false,
  muted: false,
  volume: 0.75,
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

function createDefaultSave(): SaveData {
  return {
    version: 2,
    unlockedLevel: 1,
    settings: {
      ...DEFAULT_SETTINGS,
      keyBindings: cloneBindings(DEFAULT_KEY_BINDINGS),
      mobile: { ...DEFAULT_MOBILE_SETTINGS },
    },
    levels: {},
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isQualityPreset(value: unknown): value is QualityPreset {
  return value === "auto" || value === "low" || value === "medium" || value === "high";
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
        ...(typeof slot.secondary === "string" && slot.secondary.length > 0 && slot.secondary.length <= 24
          ? { secondary: slot.secondary }
          : {}),
      };
    }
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

export class SaveManager {
  private data: SaveData;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw =
        window.localStorage.getItem(STORAGE_KEY) ??
        window.localStorage.getItem(LEGACY_STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const s = parsed.settings as Partial<UserSettings> | undefined;
      const baseSens =
        typeof s?.cameraSensitivity === "number" && Number.isFinite(s.cameraSensitivity)
          ? clamp(s.cameraSensitivity, 0.35, 2.2)
          : DEFAULT_SETTINGS.cameraSensitivity;

      const settings: UserSettings = {
        quality: isQualityPreset(s?.quality) ? s.quality : DEFAULT_SETTINGS.quality,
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
      return { version: 2, unlockedLevel, settings, levels };
    } catch {
      return createDefaultSave();
    }
  }

  private persist(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota or private-browsing errors cleanly.
    }
  }

  getSettings(): UserSettings {
    return {
      ...this.data.settings,
      keyBindings: cloneBindings(this.data.settings.keyBindings),
      mobile: { ...this.data.settings.mobile },
    };
  }

  updateSettings(patch: Partial<UserSettings>): UserSettings {
    this.data.settings = {
      ...this.data.settings,
      ...patch,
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
