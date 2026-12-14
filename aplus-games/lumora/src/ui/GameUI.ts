import { cloneBindings, formatKeyCodeLabel } from "../engine/SaveManager";
import type { InputManager } from "../gameplay/InputManager";
import type {
  CompletionSummary,
  ControlAction,
  DebugMetrics,
  GameMode,
  InteractionPrompt,
  KeyBindings,
  LevelDefinition,
  LevelProgress,
  QualityPreset,
  UserSettings,
} from "../types/game";

export interface GameUICallbacks {
  onStartPlay: () => void;
  onResume: () => void;
  onPause: () => void;
  onRestart: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onResetControls: () => void;
  onRebindingChange: (active: boolean) => void;
  onToggleFullscreen: () => void;
  onToggleColliderDebug: () => void;
  onPlayClickSound: () => void;
}

const ACTION_ROWS: { action: ControlAction; label: string }[] = [
  { action: "moveForward", label: "Move Forward" },
  { action: "moveBackward", label: "Move Backward" },
  { action: "moveLeft", label: "Move Left" },
  { action: "moveRight", label: "Move Right" },
  { action: "jump", label: "Jump" },
  { action: "run", label: "Run / Sprint" },
  { action: "crouch", label: "Crouch / Slide" },
  { action: "interact", label: "Interact" },
  { action: "pause", label: "Pause Menu" },
];

const QUALITY_DESCRIPTIONS: Record<QualityPreset, string> = {
  auto: "Continuously balances FPS, grass density, shadows & bloom for your device.",
  low: "Minimal grass & particles, simple lighting, no bloom — best for older phones.",
  medium: "Lush meadow grass, soft shadows, butterflies, waterfalls & subtle bloom.",
  high: "Maximum grass with player foot-bend, wildflowers, butterflies, sunbeams, AO & bloom.",
};

const COIN_SVG = `<svg class="coin-icon" viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="10" fill="#ffd447" stroke="#f09b13" stroke-width="2"/>
  <path d="M12 6.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff7cc"/>
</svg>`;

const STAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M12 2.4l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.2l-5.8 3.1 1.1-6.5L2.6 9.2l6.5-.9z"/>
</svg>`;

export class GameUI {
  private readonly container: HTMLElement;
  private readonly input: InputManager;
  private readonly callbacks: GameUICallbacks;
  private readonly isDev = import.meta.env.DEV;

  private loadingScreen!: HTMLElement;
  private progressFill!: HTMLElement;
  private loadingStatus!: HTMLElement;
  private titleScreen!: HTMLElement;
  private titleChapter!: HTMLElement;
  private titleStory!: HTMLElement;
  private titleBest!: HTMLElement;
  private titleControlsRow!: HTMLElement;
  private hudTop!: HTMLElement;
  private levelPill!: HTMLElement;
  private coinPill!: HTMLElement;
  private coinText!: HTMLElement;
  private muteBtn!: HTMLButtonElement;
  private fullscreenBtn: HTMLButtonElement | null = null;
  private lockPill!: HTMLElement;
  private toastEl!: HTMLElement;
  private interactPromptEl!: HTMLElement;
  private desktopHintBar!: HTMLElement;
  private touchControls!: HTMLElement;
  private joystickZone!: HTMLElement;
  private joystickKnob!: HTMLElement;
  private touchInteractBtn!: HTMLButtonElement;
  private pauseDialog!: HTMLDialogElement;
  private victoryDialog!: HTMLDialogElement;
  private debugOverlay: HTMLElement | null = null;
  private debugBody: HTMLElement | null = null;

  // Settings elements
  private qualityButtons: HTMLButtonElement[] = [];
  private qualityDescEl!: HTMLElement;
  private sensXSlider!: HTMLInputElement;
  private sensXVal!: HTMLElement;
  private sensYSlider!: HTMLInputElement;
  private sensYVal!: HTMLElement;
  private invertCheck!: HTMLInputElement;
  private muteCheck!: HTMLInputElement;
  private volumeSlider!: HTMLInputElement;

  // Rebind & mobile elements
  private rebindListEl!: HTMLElement;
  private rebindNoticeEl!: HTMLElement;
  private rebindCancelBtn!: HTMLButtonElement;
  private joySizeSlider!: HTMLInputElement;
  private joySizeVal!: HTMLElement;
  private joyOpacitySlider!: HTMLInputElement;
  private joyOpacityVal!: HTMLElement;
  private touchSensSlider!: HTMLInputElement;
  private touchSensVal!: HTMLElement;
  private leftHandedCheck!: HTMLInputElement;
  private showDesktopTouchCheck!: HTMLInputElement;

  private activeSettingsTab: "graphics" | "controls" | "mobile" = "graphics";
  private capturingAction: ControlAction | null = null;
  private currentSettings: UserSettings | null = null;

  private toastTimer: number | null = null;
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private joyMaxRadius = 46;
  private lastMode: GameMode = "loading";

  constructor(container: HTMLElement, input: InputManager, callbacks: GameUICallbacks) {
    this.container = container;
    this.input = input;
    this.callbacks = callbacks;
    this.buildDOM();
    this.bindEvents();
  }

  private buildDOM(): void {
    const canFullscreen = Boolean(document.documentElement.requestFullscreen);
    const rebindRowsHtml = ACTION_ROWS.map(
      ({ action, label }) => `
        <div class="rebind-row" data-action="${action}">
          <span class="rebind-label">${label}</span>
          <div class="rebind-keys">
            <button type="button" class="rebind-btn" data-rebind-action="${action}" aria-label="Rebind ${label}">—</button>
            <span class="rebind-secondary" data-secondary-for="${action}"></span>
          </div>
        </div>
      `,
    ).join("");

    this.container.innerHTML = `
      <div class="loading-screen" id="lumora-loading">
        <div class="loading-card">
          <span class="brand-pill">A Plus TV · Kids Zone</span>
          <h1 class="lumora-wordmark">LUMORA</h1>
          <p class="loading-sub">Floating Sky Isles Adventure</p>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="progress-fill" id="lumora-progress-fill"></div>
          </div>
          <p class="loading-status" id="lumora-loading-status">Waking the islands...</p>
        </div>
      </div>

      <div class="title-screen is-hidden" id="lumora-title">
        <div class="title-card">
          <span class="brand-pill">A Plus TV · Kids Zone · Level 1 of 20</span>
          <h1 class="lumora-wordmark">LUMORA</h1>
          <p class="title-chapter" id="lumora-title-chapter">Chapter 1 · Sunlit Skyway</p>
          <p class="title-story" id="lumora-title-story"></p>
          <div class="title-best" id="lumora-title-best" hidden></div>
          <div class="title-actions">
            <button type="button" class="btn btn-primary" id="lumora-play-btn">Play Level 1</button>
            <button type="button" class="btn btn-secondary" id="lumora-title-settings-btn">Settings</button>
          </div>
          <div class="controls-strip" id="lumora-title-controls"></div>
        </div>
      </div>

      <div class="hud-top is-hidden" id="lumora-hud-top">
        <div class="hud-cluster">
          <div class="hud-pill hud-coin-pill" id="lumora-coin-pill" aria-live="polite">
            ${COIN_SVG}
            <span id="lumora-coin-text">0 / 24</span>
          </div>
          <div class="hud-pill hud-level-pill" id="lumora-level-pill">Level 1 · Sunlit Skyway</div>
        </div>
        <div class="hud-cluster">
          ${this.isDev ? `<button type="button" class="btn hud-icon-btn" id="lumora-debug-toggle" aria-label="Toggle debug overlay" title="Toggle Debug (F3)">DBG</button>` : ""}
          <button type="button" class="btn hud-icon-btn" id="lumora-mute-btn" aria-label="Toggle sound" title="Sound">🔊</button>
          ${canFullscreen ? `<button type="button" class="btn hud-icon-btn" id="lumora-fs-btn" aria-label="Toggle fullscreen" title="Fullscreen">⛶</button>` : ""}
          <button type="button" class="btn hud-icon-btn" id="lumora-pause-btn" aria-label="Pause game" title="Pause (Esc)">❚❚</button>
        </div>
      </div>

      <div class="lock-pill is-hidden" id="lumora-lock-pill">Click game to lock mouse camera · Esc Pause</div>
      <div class="hud-toast" id="lumora-toast" role="status" aria-live="polite"></div>
      <div class="interact-prompt" id="lumora-interact-prompt" aria-live="polite"></div>

      <div class="desktop-hint-bar is-hidden" id="lumora-desktop-hints"></div>

      <div class="touch-controls" id="lumora-touch-controls">
        <div class="joystick-zone" id="lumora-joystick" aria-label="Move Kiro">
          <div class="joystick-knob" id="lumora-joystick-knob"></div>
        </div>
        <div class="touch-action-pad">
          <div class="touch-sub-stack">
            <button type="button" class="touch-btn touch-interact" id="lumora-touch-interact" aria-label="Interact">USE</button>
            <button type="button" class="touch-btn touch-crouch" id="lumora-touch-crouch" aria-label="Crouch or slide">DUCK</button>
          </div>
          <button type="button" class="touch-btn touch-jump" id="lumora-touch-jump" aria-label="Jump">JUMP</button>
        </div>
      </div>

      <dialog class="lumora-dialog" id="lumora-pause-dialog" aria-labelledby="lumora-pause-title">
        <div class="dialog-card dialog-card-wide">
          <h2 class="dialog-title" id="lumora-pause-title">Game Paused</h2>
          <p class="dialog-subtitle">Customize graphics, camera, keyboard bindings, and mobile touch controls.</p>

          <div class="settings-tabs" role="tablist" aria-label="Settings sections">
            <button type="button" class="tab-btn is-active" role="tab" aria-selected="true" data-tab="graphics">Graphics & Audio</button>
            <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="controls">Controls</button>
            <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="mobile">Mobile</button>
          </div>

          <div class="settings-panel" data-panel="graphics">
            <div class="settings-group">
              <div>
                <div class="setting-row" style="margin-bottom:8px;"><span>Graphics Quality</span></div>
                <div class="preset-group" role="group" aria-label="Graphics quality">
                  <button type="button" class="preset-btn" data-quality="auto">Auto</button>
                  <button type="button" class="preset-btn" data-quality="low">Low</button>
                  <button type="button" class="preset-btn" data-quality="medium">Medium</button>
                  <button type="button" class="preset-btn" data-quality="high">High</button>
                </div>
                <p class="setting-help" id="lumora-quality-desc"></p>
              </div>
              <label class="setting-row">
                <span>Horizontal Camera (<span id="lumora-sens-x-val">1.0x</span>)</span>
                <input type="range" id="lumora-sens-x-slider" min="0.4" max="2.4" step="0.1" value="1.0" />
              </label>
              <label class="setting-row">
                <span>Vertical Camera (<span id="lumora-sens-y-val">0.9x</span>)</span>
                <input type="range" id="lumora-sens-y-slider" min="0.4" max="2.4" step="0.1" value="0.85" />
              </label>
              <label class="setting-row">
                <span>Invert Camera Up/Down</span>
                <input type="checkbox" id="lumora-invert-y" />
              </label>
              <label class="setting-row">
                <span>Mute Sound</span>
                <input type="checkbox" id="lumora-mute-check" />
              </label>
              <label class="setting-row">
                <span>Sound Volume</span>
                <input type="range" id="lumora-vol-slider" min="0" max="1" step="0.05" value="0.75" />
              </label>
            </div>
          </div>

          <div class="settings-panel is-hidden" data-panel="controls">
            <div class="settings-group">
              <div class="rebind-notice-bar">
                <span class="rebind-notice" id="lumora-rebind-notice">Click any key to rebind. Press Esc to cancel.</span>
                <button type="button" class="rebind-cancel-btn is-hidden" id="lumora-rebind-cancel">Cancel</button>
              </div>
              <div class="rebind-list" id="lumora-rebind-list">
                ${rebindRowsHtml}
              </div>
              <div class="rebind-footer">
                <button type="button" class="btn btn-secondary btn-compact" id="lumora-reset-controls-btn">Reset Controls to Defaults</button>
              </div>
            </div>
          </div>

          <div class="settings-panel is-hidden" data-panel="mobile">
            <div class="settings-group">
              <label class="setting-row">
                <span>Joystick Size (<span id="lumora-joy-size-val">100%</span>)</span>
                <input type="range" id="lumora-joy-size-slider" min="0.75" max="1.35" step="0.05" value="1.0" />
              </label>
              <label class="setting-row">
                <span>Controls Opacity (<span id="lumora-joy-opacity-val">85%</span>)</span>
                <input type="range" id="lumora-joy-opacity-slider" min="0.35" max="1.0" step="0.05" value="0.85" />
              </label>
              <label class="setting-row">
                <span>Touch Camera Speed (<span id="lumora-touch-sens-val">1.0x</span>)</span>
                <input type="range" id="lumora-touch-sens-slider" min="0.4" max="2.2" step="0.1" value="1.0" />
              </label>
              <label class="setting-row">
                <span>Left-Handed Touch Layout</span>
                <input type="checkbox" id="lumora-left-handed-check" />
              </label>
              <label class="setting-row">
                <span>Show Touch Controls on Desktop</span>
                <input type="checkbox" id="lumora-desktop-touch-check" />
              </label>
            </div>
          </div>

          <div class="dialog-actions">
            <button type="button" class="btn btn-primary" id="lumora-resume-btn" autofocus>Resume Adventure</button>
            <div class="dialog-actions-row">
              <button type="button" class="btn btn-secondary" id="lumora-restart-btn">Restart Level</button>
              <button type="button" class="btn btn-secondary" id="lumora-close-settings-btn">Close</button>
            </div>
          </div>
        </div>
      </dialog>

      <dialog class="lumora-dialog" id="lumora-victory-dialog" aria-labelledby="lumora-victory-title">
        <div class="dialog-card">
          <span class="brand-pill" style="margin:0 auto 10px;display:table;">Portal Awakened!</span>
          <h1 class="dialog-title" id="lumora-victory-title">Level 1 Complete!</h1>
          <div class="stars-row" id="lumora-victory-stars" aria-label="Stars earned">
            <span class="victory-star">${STAR_SVG}</span>
            <span class="victory-star">${STAR_SVG}</span>
            <span class="victory-star">${STAR_SVG}</span>
          </div>
          <p class="dialog-subtitle" id="lumora-victory-story"></p>
          <div class="victory-stats">
            <div class="stat-tile">
              <span class="stat-label">Lumora Coins</span>
              <span class="stat-value" id="lumora-victory-coins">0 / 24</span>
            </div>
            <div class="stat-tile">
              <span class="stat-label">Adventure Time</span>
              <span class="stat-value" id="lumora-victory-time">0:00</span>
            </div>
          </div>
          <p class="dialog-subtitle" style="font-size:12.5px;margin-bottom:16px;color:#8ee9ff;">
            Levels 2–20 are planned for the full A Plus TV Kids Zone release!
          </p>
          <div class="dialog-actions">
            <button type="button" class="btn btn-primary" id="lumora-replay-btn" autofocus>Play Level 1 Again</button>
          </div>
        </div>
      </dialog>

      ${
        this.isDev
          ? `<div class="debug-overlay is-hidden" id="lumora-debug">
               <div class="debug-overlay-head">
                 <span>LUMORA DEV PERF</span>
                 <button type="button" class="debug-mini-btn" id="lumora-col-btn">Colliders</button>
               </div>
               <div id="lumora-debug-body"></div>
             </div>`
          : ""
      }
    `;

    this.loadingScreen = this.container.querySelector("#lumora-loading")!;
    this.progressFill = this.container.querySelector("#lumora-progress-fill")!;
    this.loadingStatus = this.container.querySelector("#lumora-loading-status")!;
    this.titleScreen = this.container.querySelector("#lumora-title")!;
    this.titleChapter = this.container.querySelector("#lumora-title-chapter")!;
    this.titleStory = this.container.querySelector("#lumora-title-story")!;
    this.titleBest = this.container.querySelector("#lumora-title-best")!;
    this.titleControlsRow = this.container.querySelector("#lumora-title-controls")!;
    this.hudTop = this.container.querySelector("#lumora-hud-top")!;
    this.levelPill = this.container.querySelector("#lumora-level-pill")!;
    this.coinPill = this.container.querySelector("#lumora-coin-pill")!;
    this.coinText = this.container.querySelector("#lumora-coin-text")!;
    this.muteBtn = this.container.querySelector("#lumora-mute-btn")!;
    this.fullscreenBtn = this.container.querySelector("#lumora-fs-btn");
    this.lockPill = this.container.querySelector("#lumora-lock-pill")!;
    this.toastEl = this.container.querySelector("#lumora-toast")!;
    this.interactPromptEl = this.container.querySelector("#lumora-interact-prompt")!;
    this.desktopHintBar = this.container.querySelector("#lumora-desktop-hints")!;
    this.touchControls = this.container.querySelector("#lumora-touch-controls")!;
    this.joystickZone = this.container.querySelector("#lumora-joystick")!;
    this.joystickKnob = this.container.querySelector("#lumora-joystick-knob")!;
    this.touchInteractBtn = this.container.querySelector("#lumora-touch-interact")!;
    this.pauseDialog = this.container.querySelector("#lumora-pause-dialog")!;
    this.victoryDialog = this.container.querySelector("#lumora-victory-dialog")!;
    this.debugOverlay = this.container.querySelector("#lumora-debug");
    this.debugBody = this.container.querySelector("#lumora-debug-body");

    this.qualityButtons = Array.from(
      this.pauseDialog.querySelectorAll<HTMLButtonElement>(".preset-btn"),
    );
    this.qualityDescEl = this.pauseDialog.querySelector("#lumora-quality-desc")!;
    this.sensXSlider = this.pauseDialog.querySelector("#lumora-sens-x-slider")!;
    this.sensXVal = this.pauseDialog.querySelector("#lumora-sens-x-val")!;
    this.sensYSlider = this.pauseDialog.querySelector("#lumora-sens-y-slider")!;
    this.sensYVal = this.pauseDialog.querySelector("#lumora-sens-y-val")!;
    this.invertCheck = this.pauseDialog.querySelector("#lumora-invert-y")!;
    this.muteCheck = this.pauseDialog.querySelector("#lumora-mute-check")!;
    this.volumeSlider = this.pauseDialog.querySelector("#lumora-vol-slider")!;

    this.rebindListEl = this.pauseDialog.querySelector("#lumora-rebind-list")!;
    this.rebindNoticeEl = this.pauseDialog.querySelector("#lumora-rebind-notice")!;
    this.rebindCancelBtn = this.pauseDialog.querySelector("#lumora-rebind-cancel")!;
    this.joySizeSlider = this.pauseDialog.querySelector("#lumora-joy-size-slider")!;
    this.joySizeVal = this.pauseDialog.querySelector("#lumora-joy-size-val")!;
    this.joyOpacitySlider = this.pauseDialog.querySelector("#lumora-joy-opacity-slider")!;
    this.joyOpacityVal = this.pauseDialog.querySelector("#lumora-joy-opacity-val")!;
    this.touchSensSlider = this.pauseDialog.querySelector("#lumora-touch-sens-slider")!;
    this.touchSensVal = this.pauseDialog.querySelector("#lumora-touch-sens-val")!;
    this.leftHandedCheck = this.pauseDialog.querySelector("#lumora-left-handed-check")!;
    this.showDesktopTouchCheck = this.pauseDialog.querySelector("#lumora-desktop-touch-check")!;
  }

  private bindEvents(): void {
    this.container.querySelector("#lumora-play-btn")?.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onStartPlay();
    });

    this.container.querySelector("#lumora-title-settings-btn")?.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.openSettingsModal(false);
    });

    this.container.querySelector("#lumora-pause-btn")?.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onPause();
    });

    this.muteBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onUpdateSettings({ muted: !this.muteCheck.checked });
    });

    this.fullscreenBtn?.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onToggleFullscreen();
    });

    // Settings tabs
    const tabBtns = Array.from(this.pauseDialog.querySelectorAll<HTMLButtonElement>(".tab-btn"));
    for (const btn of tabBtns) {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab as "graphics" | "controls" | "mobile";
        this.callbacks.onPlayClickSound();
        this.switchSettingsTab(tab);
      });
    }

    this.pauseDialog.querySelector("#lumora-resume-btn")?.addEventListener("click", () => {
      this.cancelRebind();
      this.callbacks.onPlayClickSound();
      this.pauseDialog.close();
      if (this.lastMode === "paused") {
        this.callbacks.onResume();
      }
    });

    this.pauseDialog.querySelector("#lumora-close-settings-btn")?.addEventListener("click", () => {
      this.cancelRebind();
      this.callbacks.onPlayClickSound();
      this.pauseDialog.close();
      if (this.lastMode === "paused") {
        this.callbacks.onResume();
      }
    });

    this.pauseDialog.querySelector("#lumora-restart-btn")?.addEventListener("click", () => {
      this.cancelRebind();
      this.callbacks.onPlayClickSound();
      this.pauseDialog.close();
      this.callbacks.onRestart();
    });

    // Intercept Escape while capturing a keybind so it cancels rebinding instead of closing dialog
    this.pauseDialog.addEventListener("cancel", (e) => {
      if (this.capturingAction) {
        e.preventDefault();
        this.cancelRebind();
      }
    });

    this.pauseDialog.addEventListener("close", () => {
      this.cancelRebind();
      if (this.lastMode === "paused") {
        this.callbacks.onResume();
      }
    });

    this.pauseDialog.addEventListener("click", (e) => {
      if (e.target === this.pauseDialog) {
        this.cancelRebind();
        this.pauseDialog.close();
      }
    });

    this.victoryDialog.querySelector("#lumora-replay-btn")?.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.victoryDialog.close();
      this.callbacks.onRestart();
    });

    // Graphics & Audio controls
    for (const btn of this.qualityButtons) {
      btn.addEventListener("click", () => {
        const quality = btn.dataset.quality as QualityPreset;
        this.callbacks.onPlayClickSound();
        this.callbacks.onUpdateSettings({ quality });
      });
    }

    this.sensXSlider.addEventListener("input", () => {
      const value = Number(this.sensXSlider.value);
      this.sensXVal.textContent = `${value.toFixed(1)}x`;
      this.callbacks.onUpdateSettings({ cameraSensitivityX: value, cameraSensitivity: value });
    });

    this.sensYSlider.addEventListener("input", () => {
      const value = Number(this.sensYSlider.value);
      this.sensYVal.textContent = `${value.toFixed(1)}x`;
      this.callbacks.onUpdateSettings({ cameraSensitivityY: value });
    });

    this.invertCheck.addEventListener("change", () => {
      this.callbacks.onUpdateSettings({ invertY: this.invertCheck.checked });
    });

    this.muteCheck.addEventListener("change", () => {
      this.callbacks.onUpdateSettings({ muted: this.muteCheck.checked });
    });

    this.volumeSlider.addEventListener("input", () => {
      this.callbacks.onUpdateSettings({ volume: Number(this.volumeSlider.value) });
    });

    // Keyboard rebinding buttons
    this.rebindListEl.addEventListener("click", (e) => {
      const target = (e.target as HTMLElement).closest<HTMLButtonElement>(".rebind-btn");
      if (!target) return;
      const action = target.dataset.rebindAction as ControlAction | undefined;
      if (!action) return;
      this.callbacks.onPlayClickSound();
      if (this.capturingAction === action) {
        this.cancelRebind();
      } else {
        this.beginRebind(action);
      }
    });

    this.rebindCancelBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.cancelRebind();
    });

    this.pauseDialog.querySelector("#lumora-reset-controls-btn")?.addEventListener("click", () => {
      this.cancelRebind();
      this.callbacks.onPlayClickSound();
      this.callbacks.onResetControls();
      this.rebindNoticeEl.textContent = "All keyboard & mobile controls restored to defaults.";
    });

    // Global capture listener while rebinding a key
    window.addEventListener("keydown", this.onRebindKeyDown, { capture: true });

    // Mobile control customization sliders & toggles
    this.joySizeSlider.addEventListener("input", () => {
      const size = Number(this.joySizeSlider.value);
      this.joySizeVal.textContent = `${Math.round(size * 100)}%`;
      this.patchMobileSettings({ joystickSize: size });
    });

    this.joyOpacitySlider.addEventListener("input", () => {
      const opacity = Number(this.joyOpacitySlider.value);
      this.joyOpacityVal.textContent = `${Math.round(opacity * 100)}%`;
      this.patchMobileSettings({ joystickOpacity: opacity });
    });

    this.touchSensSlider.addEventListener("input", () => {
      const sens = Number(this.touchSensSlider.value);
      this.touchSensVal.textContent = `${sens.toFixed(1)}x`;
      this.patchMobileSettings({ touchSensitivity: sens });
    });

    this.leftHandedCheck.addEventListener("change", () => {
      this.patchMobileSettings({ leftHanded: this.leftHandedCheck.checked });
    });

    this.showDesktopTouchCheck.addEventListener("change", () => {
      this.patchMobileSettings({ showOnDesktop: this.showDesktopTouchCheck.checked });
    });

    // Multi-touch virtual joystick (pointer-ID isolated)
    this.joystickZone.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.joyPointerId !== null) return;
      this.joyPointerId = e.pointerId;
      try {
        this.joystickZone.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events in automated browsers may not support setPointerCapture
      }
      const rect = this.joystickZone.getBoundingClientRect();
      this.joyCenterX = rect.left + rect.width / 2;
      this.joyCenterY = rect.top + rect.height / 2;
      this.joyMaxRadius = Math.max(24, rect.width * 0.36);
      this.updateJoystickFromPoint(e.clientX, e.clientY);
    });

    this.joystickZone.addEventListener("pointermove", (e) => {
      if (e.pointerId !== this.joyPointerId) return;
      e.preventDefault();
      e.stopPropagation();
      this.updateJoystickFromPoint(e.clientX, e.clientY);
    });

    const releaseJoystick = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = null;
      this.joystickKnob.style.transform = "translate3d(0, 0, 0)";
      this.joystickZone.classList.remove("is-sprint");
      this.input.setVirtualJoystick(0, 0, false);
    };
    this.joystickZone.addEventListener("pointerup", releaseJoystick);
    this.joystickZone.addEventListener("pointercancel", releaseJoystick);

    const jumpBtn = this.container.querySelector<HTMLButtonElement>("#lumora-touch-jump")!;
    jumpBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerVirtualJumpDown();
    });
    const jumpUp = (e: PointerEvent) => {
      e.stopPropagation();
      this.input.triggerVirtualJumpUp();
    };
    jumpBtn.addEventListener("pointerup", jumpUp);
    jumpBtn.addEventListener("pointercancel", jumpUp);

    this.touchInteractBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerVirtualInteract();
    });

    const crouchBtn = this.container.querySelector<HTMLButtonElement>("#lumora-touch-crouch")!;
    crouchBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerVirtualCrouchOrSlide();
    });

    // Dev debug overlay toggle (` or F3 or DBG button)
    if (this.isDev) {
      this.container.querySelector("#lumora-debug-toggle")?.addEventListener("click", () => {
        this.debugOverlay?.classList.toggle("is-hidden");
      });
      this.container.querySelector("#lumora-col-btn")?.addEventListener("click", () => {
        this.callbacks.onToggleColliderDebug();
      });
      window.addEventListener("keydown", (e) => {
        if (this.capturingAction) return;
        if (e.code === "F3" || e.code === "Backquote") {
          e.preventDefault();
          this.debugOverlay?.classList.toggle("is-hidden");
        }
      });
    }
  }

  private switchSettingsTab(tab: "graphics" | "controls" | "mobile"): void {
    this.cancelRebind();
    this.activeSettingsTab = tab;
    const tabBtns = Array.from(this.pauseDialog.querySelectorAll<HTMLButtonElement>(".tab-btn"));
    for (const btn of tabBtns) {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    }
    const panels = Array.from(this.pauseDialog.querySelectorAll<HTMLElement>(".settings-panel"));
    for (const panel of panels) {
      panel.classList.toggle("is-hidden", panel.dataset.panel !== tab);
    }
  }

  private beginRebind(action: ControlAction): void {
    this.capturingAction = action;
    this.callbacks.onRebindingChange(true);
    const label = ACTION_ROWS.find((r) => r.action === action)?.label ?? action;
    this.rebindNoticeEl.textContent = `Press any key for "${label}" (Esc cancels)...`;
    this.rebindNoticeEl.classList.add("is-capturing");
    this.rebindCancelBtn.classList.remove("is-hidden");
    this.renderRebindButtons();
  }

  private cancelRebind(): void {
    if (!this.capturingAction) return;
    this.capturingAction = null;
    this.callbacks.onRebindingChange(false);
    this.rebindNoticeEl.classList.remove("is-capturing");
    this.rebindCancelBtn.classList.add("is-hidden");
    this.rebindNoticeEl.textContent = "Click any key to rebind. Press Esc to cancel.";
    this.renderRebindButtons();
  }

  private readonly onRebindKeyDown = (event: KeyboardEvent): void => {
    if (!this.capturingAction || !this.currentSettings) return;
    event.preventDefault();
    event.stopPropagation();

    const code = event.code;
    if (code === "Escape" && this.capturingAction !== "pause") {
      this.cancelRebind();
      return;
    }

    // Reject browser/OS reserved keys
    if (code === "MetaLeft" || code === "MetaRight" || code === "F12" || code === "F5") {
      this.rebindNoticeEl.textContent = `Key "${formatKeyCodeLabel(code)}" cannot be bound.`;
      return;
    }

    const targetAction = this.capturingAction;
    const nextBindings = cloneBindings(this.currentSettings.keyBindings);
    const oldPrimary = nextBindings[targetAction].primary;
    let conflictMsg = "";

    // Duplicate detection & clean conflict resolution (swaps primary conflicts so no action is unbound!)
    for (const row of ACTION_ROWS) {
      if (row.action === targetAction) continue;
      const slot = nextBindings[row.action];
      if (slot.primary === code) {
        slot.primary = oldPrimary;
        if (slot.secondary === slot.primary) delete slot.secondary;
        conflictMsg = `Swapped "${formatKeyCodeLabel(code)}" with ${row.label}.`;
      } else if (slot.secondary === code) {
        delete slot.secondary;
        conflictMsg = `Cleared duplicate secondary key from ${row.label}.`;
      }
    }

    nextBindings[targetAction].primary = code;
    if (nextBindings[targetAction].secondary === code) {
      delete nextBindings[targetAction].secondary;
    }

    this.capturingAction = null;
    this.callbacks.onRebindingChange(false);
    this.rebindNoticeEl.classList.remove("is-capturing");
    this.rebindCancelBtn.classList.add("is-hidden");

    const actionLabel = ACTION_ROWS.find((r) => r.action === targetAction)?.label ?? targetAction;
    this.rebindNoticeEl.textContent =
      conflictMsg || `Bound ${actionLabel} to "${formatKeyCodeLabel(code)}".`;

    this.callbacks.onUpdateSettings({ keyBindings: nextBindings });
  };

  private renderRebindButtons(): void {
    if (!this.currentSettings) return;
    const bindings = this.currentSettings.keyBindings;
    for (const { action } of ACTION_ROWS) {
      const btn = this.rebindListEl.querySelector<HTMLButtonElement>(
        `[data-rebind-action="${action}"]`,
      );
      const sec = this.rebindListEl.querySelector<HTMLElement>(`[data-secondary-for="${action}"]`);
      const slot = bindings[action];
      if (btn) {
        const isCap = this.capturingAction === action;
        btn.classList.toggle("is-listening", isCap);
        btn.textContent = isCap ? "Press key..." : formatKeyCodeLabel(slot.primary);
      }
      if (sec) {
        sec.textContent = slot.secondary ? `/ ${formatKeyCodeLabel(slot.secondary)}` : "";
      }
    }
  }

  private renderDynamicHints(bindings: KeyBindings): void {
    const moveKeys = `${formatKeyCodeLabel(bindings.moveForward.primary)}${formatKeyCodeLabel(bindings.moveLeft.primary)}${formatKeyCodeLabel(bindings.moveBackward.primary)}${formatKeyCodeLabel(bindings.moveRight.primary)}`;
    const jumpKey = formatKeyCodeLabel(bindings.jump.primary);
    const runKey = formatKeyCodeLabel(bindings.run.primary);
    const crouchKey = formatKeyCodeLabel(bindings.crouch.primary);
    const interactKey = formatKeyCodeLabel(bindings.interact.primary);
    const pauseKey = formatKeyCodeLabel(bindings.pause.primary);

    this.desktopHintBar.innerHTML = `
      <span>${moveKeys} Move</span> · <span>${runKey} Run</span> · <span>${jumpKey} Jump</span> ·
      <span>${crouchKey} Crouch/Slide</span> · <span>${interactKey} Interact</span> ·
      <span>Mouse Look</span> · <span>${pauseKey} Pause</span>
    `;

    this.titleControlsRow.innerHTML = `
      <span class="key-chip"><kbd>${moveKeys}</kbd> Move</span>
      <span class="key-chip"><kbd>${jumpKey}</kbd> Jump</span>
      <span class="key-chip"><kbd>${runKey}</kbd> Run</span>
      <span class="key-chip"><kbd>Mouse</kbd> Look</span>
      <span class="key-chip"><kbd>Touch</kbd> Joystick + Swipe</span>
    `;
  }

  private patchMobileSettings(patch: Partial<UserSettings["mobile"]>): void {
    if (!this.currentSettings) return;
    this.callbacks.onUpdateSettings({
      mobile: { ...this.currentSettings.mobile, ...patch },
    });
  }

  private applyMobileVisualSettings(mobile: UserSettings["mobile"]): void {
    this.touchControls.style.setProperty("--joy-scale", String(mobile.joystickSize));
    this.touchControls.style.setProperty("--touch-opacity", String(mobile.joystickOpacity));
    this.touchControls.classList.toggle("is-left-handed", mobile.leftHanded);
  }

  private updateJoystickFromPoint(clientX: number, clientY: number): void {
    const dx = clientX - this.joyCenterX;
    const dy = clientY - this.joyCenterY;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(this.joyMaxRadius, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    this.joystickKnob.style.transform = `translate3d(${kx.toFixed(1)}px, ${ky.toFixed(1)}px, 0)`;

    const norm = clamped / this.joyMaxRadius;
    const deadzone = 0.14;
    if (norm < deadzone) {
      this.joystickZone.classList.remove("is-sprint");
      this.input.setVirtualJoystick(0, 0, false);
      return;
    }
    const scaled = (norm - deadzone) / (1 - deadzone);
    const sprint = norm > 0.82;
    this.joystickZone.classList.toggle("is-sprint", sprint);
    this.input.setVirtualJoystick(
      Math.cos(angle) * scaled,
      -Math.sin(angle) * scaled,
      sprint,
    );
  }

  setLoadingProgress(ratio: number, status: string): void {
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    this.progressFill.style.width = `${pct}%`;
    this.loadingScreen
      .querySelector(".progress-track")
      ?.setAttribute("aria-valuenow", String(pct));
    this.loadingStatus.textContent = `${status} (${pct}%)`;
  }

  configureLevelInfo(level: LevelDefinition, progress: LevelProgress | null): void {
    this.titleChapter.textContent = `${level.chapter} — ${level.name}`;
    this.titleStory.textContent = level.storyIntro;
    this.levelPill.textContent = `Level ${level.id} · ${level.name}`;
    this.coinText.textContent = `0 / ${level.coins.length}`;

    if (progress?.completed) {
      const starIcons = "★".repeat(progress.bestStars) + "☆".repeat(3 - progress.bestStars);
      this.titleBest.textContent = `Best: ${starIcons} · ${progress.bestCoins}/${progress.totalCoins} coins`;
      this.titleBest.hidden = false;
    } else {
      this.titleBest.hidden = true;
    }
  }

  syncSettings(settings: UserSettings): void {
    this.currentSettings = settings;
    for (const btn of this.qualityButtons) {
      btn.setAttribute("aria-pressed", String(btn.dataset.quality === settings.quality));
    }
    this.qualityDescEl.textContent = QUALITY_DESCRIPTIONS[settings.quality];
    this.sensXSlider.value = String(settings.cameraSensitivityX);
    this.sensXVal.textContent = `${settings.cameraSensitivityX.toFixed(1)}x`;
    this.sensYSlider.value = String(settings.cameraSensitivityY);
    this.sensYVal.textContent = `${settings.cameraSensitivityY.toFixed(1)}x`;
    this.invertCheck.checked = settings.invertY;
    this.muteCheck.checked = settings.muted;
    this.volumeSlider.value = String(settings.volume);
    this.muteBtn.textContent = settings.muted ? "🔇" : "🔊";

    this.joySizeSlider.value = String(settings.mobile.joystickSize);
    this.joySizeVal.textContent = `${Math.round(settings.mobile.joystickSize * 100)}%`;
    this.joyOpacitySlider.value = String(settings.mobile.joystickOpacity);
    this.joyOpacityVal.textContent = `${Math.round(settings.mobile.joystickOpacity * 100)}%`;
    this.touchSensSlider.value = String(settings.mobile.touchSensitivity);
    this.touchSensVal.textContent = `${settings.mobile.touchSensitivity.toFixed(1)}x`;
    this.leftHandedCheck.checked = settings.mobile.leftHanded;
    this.showDesktopTouchCheck.checked = settings.mobile.showOnDesktop;

    this.applyMobileVisualSettings(settings.mobile);
    this.renderRebindButtons();
    this.renderDynamicHints(settings.keyBindings);
  }

  setPointerLockActive(locked: boolean, showDesktopPrompt: boolean): void {
    this.lockPill.classList.toggle("is-hidden", locked || !showDesktopPrompt);
  }

  setCoins(collected: number, total: number, animate = false): void {
    this.coinText.textContent = `${collected} / ${total}`;
    if (animate) {
      this.coinPill.classList.remove("pop");
      void this.coinPill.offsetWidth;
      this.coinPill.classList.add("pop");
    }
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add("is-visible");
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove("is-visible");
    }, 2400);
  }

  setInteractionPrompt(prompt: InteractionPrompt | null, usingTouch: boolean): void {
    if (!prompt) {
      this.interactPromptEl.classList.remove("is-visible");
      this.touchInteractBtn.classList.remove("is-visible");
      return;
    }
    if (usingTouch) {
      this.interactPromptEl.classList.remove("is-visible");
      this.touchInteractBtn.textContent = prompt.kind === "portal" ? "ENTER" : "LIGHT";
      this.touchInteractBtn.classList.add("is-visible");
    } else {
      this.touchInteractBtn.classList.remove("is-visible");
      this.interactPromptEl.innerHTML = `<kbd>${prompt.actionHint}</kbd><span>${prompt.label}</span>`;
      this.interactPromptEl.classList.add("is-visible");
    }
  }

  setMode(mode: GameMode, usingTouch: boolean): void {
    this.lastMode = mode;
    this.loadingScreen.classList.toggle("is-hidden", mode !== "loading");
    this.titleScreen.classList.toggle("is-hidden", mode !== "title");
    this.hudTop.classList.toggle("is-hidden", mode !== "playing" && mode !== "paused");
    this.desktopHintBar.classList.toggle("is-hidden", mode !== "playing" || usingTouch);
    this.touchControls.classList.toggle("is-active", mode === "playing" && usingTouch);

    if (mode !== "playing") {
      this.setInteractionPrompt(null, usingTouch);
      this.lockPill.classList.add("is-hidden");
    }

    if (mode === "paused") {
      this.openSettingsModal(true);
    } else if (this.pauseDialog.open && mode === "playing") {
      this.pauseDialog.close();
    }

    if (mode !== "completed" && this.victoryDialog.open) {
      this.victoryDialog.close();
    }
  }

  private openSettingsModal(isPausedGameplay: boolean): void {
    const title = this.pauseDialog.querySelector("#lumora-pause-title");
    const resumeBtn = this.pauseDialog.querySelector<HTMLButtonElement>("#lumora-resume-btn");
    const restartBtn = this.pauseDialog.querySelector<HTMLButtonElement>("#lumora-restart-btn");
    if (title) title.textContent = isPausedGameplay ? "Game Paused" : "Lumora Settings";
    if (resumeBtn) resumeBtn.textContent = isPausedGameplay ? "Resume Adventure" : "Back to Title";
    if (restartBtn) restartBtn.hidden = !isPausedGameplay;
    this.switchSettingsTab(this.activeSettingsTab);
    if (!this.pauseDialog.open) {
      this.pauseDialog.showModal();
    }
  }

  showCompletion(summary: CompletionSummary): void {
    const title = this.victoryDialog.querySelector("#lumora-victory-title");
    const story = this.victoryDialog.querySelector("#lumora-victory-story");
    const coins = this.victoryDialog.querySelector("#lumora-victory-coins");
    const time = this.victoryDialog.querySelector("#lumora-victory-time");
    const stars = Array.from(this.victoryDialog.querySelectorAll(".victory-star"));

    if (title) title.textContent = `Level ${summary.levelId} Complete!`;
    if (story) story.textContent = summary.storyComplete;
    if (coins) coins.textContent = `${summary.coinsCollected} / ${summary.totalCoins}`;
    if (time) {
      const mins = Math.floor(summary.elapsedSeconds / 60);
      const secs = Math.floor(summary.elapsedSeconds % 60);
      time.textContent = `${mins}:${String(secs).padStart(2, "0")}`;
    }
    stars.forEach((el, idx) => el.classList.toggle("earned", idx < summary.stars));

    if (!this.victoryDialog.open) {
      this.victoryDialog.showModal();
    }
  }

  showUnsupported(reason: string): void {
    this.container.innerHTML = `
      <div class="unsupported-screen">
        <div class="loading-card">
          <span class="brand-pill">A Plus TV · Kids Zone</span>
          <h1 class="lumora-wordmark">LUMORA</h1>
          <p class="loading-sub">${reason}</p>
          <p style="font-size:13px;color:#9fc9f5;line-height:1.5;">
            Please open LUMORA in an up-to-date browser with WebGL 2 hardware acceleration enabled (Chrome, Safari, Edge, or Firefox).
          </p>
        </div>
      </div>
    `;
  }

  updateDebug(metrics: DebugMetrics): void {
    if (!this.isDev || !this.debugOverlay || !this.debugBody) return;
    if (this.debugOverlay.classList.contains("is-hidden")) return;
    this.debugBody.innerHTML = `
      <div>FPS: <b>${metrics.fps.toFixed(0)}</b> (${metrics.frameTimeMs.toFixed(1)} ms)</div>
      <div>Quality: <b>${metrics.resolvedQuality}</b> (${metrics.qualityPreset}) · DPR ${metrics.pixelRatio.toFixed(2)} · Bloom ${metrics.bloomEnabled ? "ON" : "OFF"}</div>
      <div>Draw Calls: <b>${metrics.drawCalls}</b> · Tris: <b>${metrics.triangles.toLocaleString()}</b></div>
      <div>Grass: <b>${metrics.activeGrassInstances}</b> · 3D Flora: <b>${metrics.activeFloraInstances}</b> (${metrics.activeFlowerInstances} flw · ${metrics.activeVines} vines)</div>
      <div>Particles: <b>${metrics.activeParticles}</b> · Shadow Casters: <b>${metrics.activeShadowCasters}</b></div>
      <div>GPU Mem: ${metrics.geometries} geo · ${metrics.textures} tex</div>
      <div>State: <b>${metrics.playerState}</b> · Clip: <b>${metrics.activeClip}</b> (${metrics.locomotionPlaybackRate.toFixed(2)}x)</div>
      <div>Speed: <b>${metrics.achievedSpeed.toFixed(2)}</b> / ${metrics.requestedSpeed.toFixed(2)} m/s · FootY ${(metrics.footGroundOffset * 1000).toFixed(0)}mm</div>
      <div>Grounded: ${metrics.grounded ? "YES" : "NO"} · PtrLock: ${metrics.pointerLocked ? "LOCKED" : "FREE"}</div>
      <div>Pos: ${metrics.position.map((n) => n.toFixed(2)).join(", ")}</div>
      <div>Physics: ${metrics.colliderCount} cols · ${metrics.physicsSteps} steps · Trees ${metrics.instancedTrees} 3D / ${metrics.billboardedTrees} BB</div>
    `;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onRebindKeyDown, { capture: true });
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
  }
}
