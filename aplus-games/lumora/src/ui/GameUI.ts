import type { MapLandmarkSpec } from "../config/missions/mission01";
import { presetDefaultsForGraphics } from "../engine/QualityManager";
import { cloneBindings, formatKeyCodeLabel } from "../engine/SaveManager";
import type { InputManager } from "../gameplay/InputManager";
import type {
  ActiveWorldMode,
  CompletionSummary,
  ControlAction,
  DebugMetrics,
  DialogueLine,
  GameMode,
  HintTextSize,
  InteractionPrompt,
  JournalEntry,
  KeyBindings,
  LevelDefinition,
  LevelProgress,
  Mission01Flags,
  MissionObjectiveState,
  QualityPreset,
  ShadowQualityOption,
  TutorialHint,
  UserSettings,
  Vec3Tuple,
} from "../types/game";
import { RIVER_CENTERLINE } from "../world/WillowbrookTerrain";

export interface GameUICallbacks {
  onStartNewGame: () => void;
  onContinueGame: () => void;
  onResume: () => void;
  onPause: () => void;
  onReturnToTitle: () => void;
  onRestartSkyway: () => void;
  onRetryLoad: () => void;
  onDismissTutorial: () => void;
  onReplayTutorial: () => void;
  onOpenMapJournal: (initialTab?: "map" | "journal") => void;
  onCloseMapJournal: () => void;
  onExamineLanternShell: () => void;
  onTouchLanternCrystal: () => void;
  onCloseLanternInspect: () => void;
  onContinueExploringMissionComplete: () => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onResetControls: () => void;
  onRebindingChange: (active: boolean) => void;
  onToggleFullscreen: () => void;
  onToggleColliderDebug: () => void;
  onSwitchDevScene: () => void;
  onPlayClickSound: () => void;
}

interface MapRenderSnapshot {
  landmarks: MapLandmarkSpec[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  playerPos: Vec3Tuple;
  playerYaw: number;
  lumiPos: Vec3Tuple | null;
  flags: Mission01Flags;
}

const ACTION_ROWS: { action: ControlAction; label: string }[] = [
  { action: "moveForward", label: "Move Forward" },
  { action: "moveBackward", label: "Move Backward" },
  { action: "moveLeft", label: "Move Left" },
  { action: "moveRight", label: "Move Right" },
  { action: "jump", label: "Jump" },
  { action: "run", label: "Run / Sprint" },
  { action: "crouch", label: "Crouch / Slide" },
  { action: "interact", label: "Interact / Inspect" },
  { action: "pause", label: "Pause Menu" },
];

const QUALITY_DESCRIPTIONS: Record<QualityPreset, string> = {
  auto: "Adapts resolution and quality gradually with hysteresis for smooth frame pacing.",
  low: "Fast mobile preset: simple dawn lighting, minimal vegetation, no shadows/bloom/DOF.",
  medium: "Balanced preset: soft shadows, moderate foliage, subtle bloom, mist & ambient wildlife (LOD1).",
  high: "Living fantasy world: Bokeh DOF, bloom, drifting mist, fog, wind-swept grass, flowers, 2048px shadows & 6 wildlife species.",
  ultra: "Real-look flagship graphics: wide 2048px shadows, warm-dawn filmic grading, sky IBL, full mist, hearth smoke, bokeh DOF & maximum flora.",
};

const COIN_SVG = `<svg class="coin-icon" viewBox="0 0 24 24" aria-hidden="true">
  <circle cx="12" cy="12" r="10" fill="#ffd447" stroke="#f09b13" stroke-width="2"/>
  <path d="M12 6.5l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#fff7cc"/>
</svg>`;

const STAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true">
  <path d="M12 2.4l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.2l-5.8 3.1 1.1-6.5L2.6 9.2l6.5-.9z"/>
</svg>`;

const PORTRAITS: Record<"kiro" | "lumi" | "rowan", string> = {
  kiro: `<svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="#21465c"/>
    <path d="M11 40c2-8 7-12 13-12s11 4 13 12" fill="#d9893d"/>
    <circle cx="24" cy="20" r="9.5" fill="#f6cfa9"/>
    <path d="M13 18c1-7 6-11 11-11s10 4 11 11c-3-3-7-4-11-4s-8 1-11 4z" fill="#3a281d"/>
    <circle cx="20.5" cy="20.5" r="1.4" fill="#1b262e"/>
    <circle cx="27.5" cy="20.5" r="1.4" fill="#1b262e"/>
    <path d="M21 24.5c1.8 1.5 4.2 1.5 6 0" stroke="#7d4a31" stroke-width="1.6" fill="none" stroke-linecap="round"/>
  </svg>`,
  lumi: `<svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="#163c4d"/>
    <circle cx="24" cy="24" r="15" fill="#63f0ff" opacity="0.26"/>
    <circle cx="24" cy="24" r="10.5" fill="#aef9ff"/>
    <circle cx="20.5" cy="23" r="1.8" fill="#143a4d"/>
    <circle cx="27.5" cy="23" r="1.8" fill="#143a4d"/>
    <path d="M21.5 27.5c1.5 1.2 3.5 1.2 5 0" stroke="#143a4d" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M12 14l2.5 2.5M36 14l-2.5 2.5M24 9v3" stroke="#9cf8ff" stroke-width="2" stroke-linecap="round"/>
  </svg>`,
  rowan: `<svg viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="22" fill="#2b3d3a"/>
    <path d="M11 41c2-8 7-12 13-12s11 4 13 12" fill="#5e6b54"/>
    <circle cx="24" cy="19.5" r="9.2" fill="#efc39b"/>
    <path d="M14 17c1-6 5-9.5 10-9.5s9 3.5 10 9.5c-3-2-6-3-10-3s-7 1-10 3z" fill="#d9e0e4"/>
    <path d="M16 23c1.5 6.5 4.5 9.5 8 9.5s6.5-3 8-9.5c-2.5 1.5-5 2-8 2s-5.5-.5-8-2z" fill="#e1e7ea"/>
    <circle cx="20.5" cy="19.5" r="1.3" fill="#232c2f"/>
    <circle cx="27.5" cy="19.5" r="1.3" fill="#232c2f"/>
  </svg>`,
};

// Map trail polylines matching WillowbrookTerrain.ts authored coordinates
const MAP_ROADS: [number, number][][] = [
  [
    [0, 29], [0.4, 24], [1.6, 15], [0.6, 7], [0, -1], [-1.2, -11.5], [0, -21.5], [0.2, -30.5],
    [-3.6, -40.5], [-0.4, -49.2], [1.6, -54], [2.0, -58.5], [-1.6, -66], [0, -76], [0, -81.5],
  ],
  [[5.8, 3], [13.8, 2.2], [18.8, -5.5], [15.4, -15.2], [6.5, -20.5], [1, -22]],
  [[-0.4, -47.5], [6.8, -49.5], [8.2, -53.8], [5.8, -57.2], [2.0, -58.5]],
  [[-3.6, -40.5], [-11.8, -46.5], [-12.6, -56.5], [-8.5, -63], [-1.6, -66]],
  [[-0.5, 19.5], [-8.5, 22], [-15.8, 24.4], [-19.5, 24.8]],
  [[-24.8, 25], [-34, 26.5]],
];

export class GameUI {
  private readonly container: HTMLElement;
  private readonly input: InputManager;
  private readonly callbacks: GameUICallbacks;
  private readonly isDev = import.meta.env.DEV;
  private readonly worldMode: ActiveWorldMode;

  private loadingScreen!: HTMLElement;
  private progressFill!: HTMLElement;
  private loadingStatus!: HTMLElement;
  private retryLoadBtn!: HTMLButtonElement;

  private titleScreen!: HTMLElement;
  private titleChapter!: HTMLElement;
  private titleStory!: HTMLElement;
  private titleSaveSummary!: HTMLElement;
  private titleControlsRow!: HTMLElement;
  private continueBtn!: HTMLButtonElement;
  private newGameBtn!: HTMLButtonElement;
  private titleSettingsBtn!: HTMLButtonElement;

  private hudTop!: HTMLElement;
  private objectiveCard!: HTMLElement;
  private objectiveEyebrow!: HTMLElement;
  private objectiveTitleEl!: HTMLElement;
  private objectiveDetailEl!: HTMLElement;
  private tutorialCard!: HTMLElement;
  private tutorialTitleEl!: HTMLElement;
  private tutorialBodyEl!: HTMLElement;
  private skywayPillsWrap!: HTMLElement;
  private levelPill!: HTMLElement;
  private coinPill!: HTMLElement;
  private coinText!: HTMLElement;
  private mapHudBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;
  private fullscreenBtn: HTMLButtonElement | null = null;
  private lockPill!: HTMLElement;
  private orientationPill!: HTMLElement;
  private toastEl!: HTMLElement;
  private interactPromptEl!: HTMLElement;
  private desktopHintBar!: HTMLElement;

  private touchControls!: HTMLElement;
  private joystickZone!: HTMLElement;
  private joystickKnob!: HTMLElement;
  private touchInteractBtn!: HTMLButtonElement;

  // Story UI: Dialogue Overlay, Lantern Inspect Dialog, Map & Journal Dialog, Mission Complete Dialog
  private dialogueBar!: HTMLElement;
  private dialoguePortrait!: HTMLElement;
  private dialogueSpeaker!: HTMLElement;
  private dialogueText!: HTMLElement;
  private dialogueProgress!: HTMLElement;
  private dialogueNextBtn!: HTMLButtonElement;
  private dialogueSkipBtn!: HTMLButtonElement;
  private dialogueLines: DialogueLine[] = [];
  private dialogueIdx = 0;
  private dialogueOnLine: ((line: DialogueLine) => void) | null = null;
  private dialogueOnFinish: (() => void) | null = null;

  private lanternDialog!: HTMLDialogElement;
  private lanternStep1Box!: HTMLElement;
  private lanternStep2Box!: HTMLElement;
  private lanternShellBtn!: HTMLButtonElement;
  private lanternCrystalBtn!: HTMLButtonElement;

  private mapDialog!: HTMLDialogElement;
  private mapCanvas!: HTMLCanvasElement;
  private mapSelectedNote!: HTMLElement;
  private journalListEl!: HTMLElement;
  private mapSnapshot: MapRenderSnapshot | null = null;
  private mapZoom = 1.0;
  private mapPanX = 0;
  private mapPanY = 0;
  private mapDragging = false;
  private mapLastDragX = 0;
  private mapLastDragY = 0;
  private mapUnlocked = false;

  private pauseDialog!: HTMLDialogElement;
  private pauseResumeBtn!: HTMLButtonElement;
  private pauseSecondaryBtn!: HTMLButtonElement;
  private pauseTitleBtn!: HTMLButtonElement;
  private confirmNewGameDialog!: HTMLDialogElement;
  private missionCompleteDialog!: HTMLDialogElement;
  private victoryDialog!: HTMLDialogElement;
  private debugOverlay: HTMLElement | null = null;
  private debugBody: HTMLElement | null = null;

  // Settings elements
  private qualityButtons: HTMLButtonElement[] = [];
  private qualityDescEl!: HTMLElement;
  private renderScaleSlider!: HTMLInputElement;
  private renderScaleVal!: HTMLElement;
  private shadowSelect!: HTMLSelectElement;
  private vegDensitySlider!: HTMLInputElement;
  private vegDensityVal!: HTMLElement;
  private viewDistSlider!: HTMLInputElement;
  private viewDistVal!: HTMLElement;
  private fogCheck!: HTMLInputElement;
  private bloomCheck!: HTMLInputElement;
  private dofCheck!: HTMLInputElement;
  private motionBlurCheck!: HTMLInputElement;

  private sensXSlider!: HTMLInputElement;
  private sensXVal!: HTMLElement;
  private sensYSlider!: HTMLInputElement;
  private sensYVal!: HTMLElement;
  private invertCheck!: HTMLInputElement;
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

  private muteCheck!: HTMLInputElement;
  private volumeSlider!: HTMLInputElement;
  private volumeVal!: HTMLElement;
  private reducedMotionCheck!: HTMLInputElement;
  private companionHintsCheck!: HTMLInputElement;
  private hintSizeSelect!: HTMLSelectElement;

  private activeSettingsTab: "graphics" | "controls" | "mobile" | "audio" = "graphics";
  private capturingAction: ControlAction | null = null;
  private currentSettings: UserSettings | null = null;
  private hasMissionSave = false;
  private settingsOpenedFromTitle = false;
  private orientationDismissed = false;

  private toastTimer: number | null = null;
  private joyPointerId: number | null = null;
  private joyCenterX = 0;
  private joyCenterY = 0;
  private joyMaxRadius = 46;
  private lastMode: GameMode = "loading";

  constructor(
    container: HTMLElement,
    input: InputManager,
    worldMode: ActiveWorldMode,
    callbacks: GameUICallbacks,
  ) {
    this.container = container;
    this.input = input;
    this.worldMode = worldMode;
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

    const subtitle =
      this.worldMode === "willowbrook"
        ? "The Forgotten Light"
        : "Skyway Prototype (Mission 11 Dev Scene)";

    this.container.innerHTML = `
      <div class="loading-screen" id="lumora-loading">
        <div class="loading-card">
          <span class="brand-pill">A Plus TV · Kids Zone</span>
          <h1 class="lumora-wordmark">LUMORA</h1>
          <p class="loading-sub">${subtitle}</p>
          <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="progress-fill" id="lumora-progress-fill"></div>
          </div>
          <p class="loading-status" id="lumora-loading-status">Preparing Willowbrook...</p>
          <button type="button" class="btn-primary is-hidden" id="btn-retry-load" style="margin-top:16px;width:100%;">Retry Loading</button>
        </div>
      </div>

      <div class="title-screen is-hidden" id="lumora-title">
        <div class="title-card">
          <span class="brand-pill">A Plus TV · Kids Zone</span>
          <h1 class="lumora-wordmark">LUMORA</h1>
          <div class="chapter-badge" id="lumora-title-chapter">Mission 01 · A New Beginning</div>
          <p class="story-copy" id="lumora-title-story">
            Misty dawn breaks over Willowbrook. Explore the village paths and follow any mysterious light near the northern woodland edge.
          </p>
          <div class="save-summary-pill is-hidden" id="lumora-title-save-summary"></div>
          <div class="controls-summary" id="lumora-title-controls"></div>
          <div class="title-actions">
            <button type="button" class="btn-primary is-hidden" id="btn-continue-game">Continue</button>
            <div class="title-actions-row">
              <button type="button" class="btn-primary" id="btn-new-game">Play</button>
              <button type="button" class="btn-secondary" id="btn-title-settings">Settings</button>
            </div>
          </div>
        </div>
      </div>

      <div class="hud-top is-hidden" id="lumora-hud-top">
        <div class="hud-left-stack">
          <div class="objective-card ${this.worldMode === "skyway" ? "is-hidden" : ""}" id="lumora-objective-card" aria-live="polite">
            <div class="objective-eyebrow">
              <span class="objective-dot" aria-hidden="true"></span>
              <span id="lumora-objective-eyebrow">Current Objective</span>
            </div>
            <div class="objective-title" id="lumora-objective-title">Explore Willowbrook</div>
            <div class="objective-detail" id="lumora-objective-detail">Follow the dawn lane through the village.</div>
          </div>

          <div class="tutorial-hint-card is-hidden" id="lumora-tutorial-card" role="status">
            <div class="tutorial-hint-text">
              <span class="tutorial-hint-title" id="lumora-tutorial-title">Tip</span>
              <span class="tutorial-hint-body" id="lumora-tutorial-body"></span>
            </div>
            <button type="button" class="hint-dismiss-btn" id="btn-dismiss-tutorial" aria-label="Dismiss tutorial hints">Dismiss</button>
          </div>

          <div class="hud-group ${this.worldMode === "willowbrook" ? "is-hidden" : ""}" id="lumora-skyway-pills">
            <div class="hud-pill" id="lumora-level-pill">Skyway Dev Prototype</div>
            <div class="hud-pill coin-pill" id="lumora-coin-pill">
              ${COIN_SVG}
              <span id="lumora-coin-text">0 / 0</span>
            </div>
          </div>
        </div>

        <div class="hud-group">
          <button type="button" class="hud-btn hud-btn-map is-hidden" id="btn-map" aria-label="Open Regional Map and Journal">Map</button>
          <button type="button" class="hud-btn" id="btn-mute" aria-label="Toggle Sound">SFX</button>
          ${canFullscreen ? '<button type="button" class="hud-btn" id="btn-fullscreen" aria-label="Toggle Fullscreen">Full</button>' : ""}
          ${this.isDev ? '<button type="button" class="hud-btn" id="btn-debug-toggle" aria-label="Toggle Debug Overlay">DBG</button>' : ""}
          <button type="button" class="hud-btn" id="btn-pause" aria-label="Pause and Settings">Menu</button>
        </div>
      </div>

      <div class="lock-pill is-hidden" id="lumora-lock-pill">Click view to lock mouse · Drag to orbit</div>

      <div class="orientation-pill is-hidden" id="lumora-orientation-pill">
        <span>Tip: Rotate to landscape for a wider view</span>
        <button type="button" class="hint-dismiss-btn" id="btn-dismiss-orientation" style="min-height:28px;min-width:28px;padding:2px 8px;">OK</button>
      </div>

      <div class="toast" id="lumora-toast" role="status" aria-live="polite"></div>

      <div class="interact-prompt is-hidden" id="lumora-interact-prompt">
        <span class="interact-key" id="lumora-interact-key">E</span>
        <span id="lumora-interact-label">Inspect</span>
      </div>

      <div class="desktop-hint-bar is-hidden" id="lumora-desktop-hint"></div>

      <!-- Accessible Story Dialogue Overlay (Lumi Awakening & Elder Rowan) -->
      <section class="dialogue-bar is-hidden" id="lumora-dialogue-bar" role="region" aria-label="Story Dialogue" aria-live="polite">
        <div class="dialogue-top">
          <div class="dialogue-portrait" id="lumora-dialogue-portrait"></div>
          <div class="dialogue-content">
            <div class="dialogue-speaker" id="lumora-dialogue-speaker">Kiro</div>
            <p class="dialogue-text" id="lumora-dialogue-text"></p>
          </div>
        </div>
        <div class="dialogue-footer">
          <span class="dialogue-progress" id="lumora-dialogue-progress">1 / 4</span>
          <div class="dialogue-actions">
            <button type="button" class="btn-secondary" id="btn-dialogue-skip">Skip</button>
            <button type="button" class="btn-primary" id="btn-dialogue-next">Next</button>
          </div>
        </div>
      </section>

      <div class="touch-controls is-hidden" id="lumora-touch-controls">
        <div class="joystick-zone" id="lumora-joystick" aria-label="Movement Joystick">
          <div class="joystick-knob" id="lumora-joystick-knob"></div>
        </div>
        <div class="touch-actions">
          <button type="button" class="touch-btn touch-btn-interact is-hidden" id="touch-interact">INSPECT</button>
          <button type="button" class="touch-btn touch-btn-jump" id="touch-jump">JUMP</button>
        </div>
      </div>

      <!-- Part 03: Calm 2-Step Damaged Lantern Inspection Dialog -->
      <dialog class="lumora-dialog" id="lumora-lantern-dialog" aria-labelledby="lantern-dialog-title">
        <span class="milestone-badge">Part 03 · The Forgotten Lantern</span>
        <h1 id="lantern-dialog-title">Damaged Ancient Lantern</h1>
        <p class="dialog-sub">
          Nestled within the mossy roots of the Ancient Tree lies a weathered bronze lantern. Pale turquoise light flickers softly inside its cracked glass.
        </p>
        <div class="inspect-card-stage">
          <div class="inspect-step-box" id="lantern-step1-box">
            <div class="inspect-step-label">Step 1 · Tarnished Brass Shell</div>
            <p class="inspect-step-note" id="lantern-step1-note">
              Fine carvings wrap the battered metal casing, partially hidden beneath woodland moss.
            </p>
          </div>
          <div class="inspect-step-box" id="lantern-step2-box">
            <div class="inspect-step-label">Step 2 · Remaining Turquoise Crystal</div>
            <p class="inspect-step-note" id="lantern-step2-note">
              Examine the brass shell carefully before reaching into the glowing crystal heart.
            </p>
          </div>
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn-primary" id="btn-lantern-shell" autofocus>Examine Shell</button>
          <button type="button" class="btn-primary is-hidden" id="btn-lantern-crystal">Touch Crystal</button>
          <button type="button" class="btn-secondary" id="btn-lantern-close">Step Back</button>
        </div>
      </dialog>

      <!-- Part 06: Interactive Top-Down Willowbrook Regional Map & Adventure Journal -->
      <dialog class="lumora-dialog lumora-dialog-wide" id="lumora-map-dialog" aria-labelledby="map-dialog-title">
        <h1 id="map-dialog-title">Willowbrook Regional Map &amp; Journal</h1>
        <p class="dialog-sub">Drag to pan, tap any landmark for notes, or read Kiro's story log.</p>
        <div class="map-tabs" role="tablist">
          <button type="button" class="tab-btn is-active" role="tab" aria-selected="true" data-map-tab="map" autofocus>Regional Map</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-map-tab="journal">Adventure Journal</button>
        </div>

        <div id="map-panel-map">
          <div class="map-viewport-wrap">
            <canvas class="map-canvas" id="lumora-map-canvas" width="620" height="310"></canvas>
            <div class="map-zoom-bar">
              <button type="button" class="map-zoom-btn" id="btn-map-zoom-in" aria-label="Zoom In">+</button>
              <button type="button" class="map-zoom-btn" id="btn-map-zoom-out" aria-label="Zoom Out">−</button>
              <button type="button" class="map-zoom-btn" id="btn-map-reset" aria-label="Reset Map View">Reset</button>
            </div>
          </div>
          <div class="map-legend">
            <span class="map-legend-item"><span class="map-dot" style="background:#ffe07a;"></span>Kiro</span>
            <span class="map-legend-item"><span class="map-dot" style="background:#74f0ff;"></span>Lumi / Lantern</span>
            <span class="map-legend-item"><span class="map-dot" style="background:#56d89e;"></span>Lightstone</span>
            <span class="map-legend-item"><span class="map-dot" style="background:#f08866;"></span>Damaged Bridge</span>
          </div>
          <div class="map-selected-note" id="lumora-map-note">
            Damaged River Bridge (Southwest) — Washed-out crossing leading toward the wider Lumora lands.
          </div>
        </div>

        <div id="map-panel-journal" class="is-hidden">
          <div class="journal-list" id="lumora-journal-list"></div>
        </div>

        <div class="dialog-actions">
          <button type="button" class="btn-primary" id="btn-map-close">Close Map</button>
        </div>
      </dialog>

      <!-- Settings & Pause Dialog -->
      <dialog class="lumora-dialog" id="lumora-pause-dialog" aria-labelledby="pause-title">
        <h1 id="pause-title">Settings &amp; Pause</h1>
        <p class="dialog-sub" id="pause-sub">Adjust graphics, controls, touch layout and audio anytime.</p>

        <div class="settings-tabs" role="tablist" aria-label="Settings Categories">
          <button type="button" class="tab-btn is-active" role="tab" aria-selected="true" data-settings-tab="graphics" autofocus>Graphics</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-settings-tab="controls">Controls</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-settings-tab="mobile">Mobile</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-settings-tab="audio">Audio</button>
        </div>

        <!-- GRAPHICS TAB -->
        <div class="settings-panel" data-tab-panel="graphics">
          <div class="setting-row">
            <span class="setting-title">Graphics Preset</span>
            <div class="preset-group" id="quality-presets">
              <button type="button" class="preset-btn" data-quality="auto">Auto</button>
              <button type="button" class="preset-btn" data-quality="low">Low</button>
              <button type="button" class="preset-btn" data-quality="medium">Medium</button>
              <button type="button" class="preset-btn" data-quality="high">High</button>
              <button type="button" class="preset-btn" data-quality="ultra">Ultra</button>
            </div>
            <p class="setting-help" id="quality-desc"></p>
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-render-scale">Render Scale</label>
              <span class="setting-value" id="opt-render-scale-val">100%</span>
            </div>
            <input type="range" id="opt-render-scale" min="0.65" max="1.25" step="0.05" value="1.0" />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-shadow-quality">Shadow Quality</label>
            <select class="setting-select" id="opt-shadow-quality">
              <option value="auto">Preset Default</option>
              <option value="off">Off (Contact Shadows Only)</option>
              <option value="low">Low (512px)</option>
              <option value="medium">Medium (1024px)</option>
              <option value="high">High (2048px)</option>
            </select>
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-veg-density">Vegetation Density</label>
              <span class="setting-value" id="opt-veg-density-val">100%</span>
            </div>
            <input type="range" id="opt-veg-density" min="0.25" max="1.35" step="0.05" value="1.0" />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-view-dist">View &amp; LOD Distance</label>
              <span class="setting-value" id="opt-view-dist-val">100%</span>
            </div>
            <input type="range" id="opt-view-dist" min="0.65" max="1.35" step="0.05" value="1.0" />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-fog">Atmospheric Fog &amp; Ground Mist</label>
            <input type="checkbox" id="opt-fog" checked />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-bloom">Selective Bloom</label>
            <input type="checkbox" id="opt-bloom" checked />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-dof">Depth of Field (Bokeh Horizon)</label>
            <input type="checkbox" id="opt-dof" checked />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-motion-blur">Camera Motion Blur (Optional)</label>
            <input type="checkbox" id="opt-motion-blur" />
          </div>
        </div>

        <!-- CONTROLS TAB -->
        <div class="settings-panel is-hidden" data-tab-panel="controls">
          <div class="rebind-notice is-hidden" id="rebind-notice">
            <span id="rebind-notice-text">Press any key...</span>
            <button type="button" class="debug-mini-btn" id="btn-rebind-cancel">Cancel</button>
          </div>

          <div class="rebind-list" id="rebind-list">${rebindRowsHtml}</div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-sens-x">Camera Sensitivity (Horizontal)</label>
              <span class="setting-value" id="opt-sens-x-val">1.00</span>
            </div>
            <input type="range" id="opt-sens-x" min="0.35" max="2.4" step="0.05" value="1.0" />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-sens-y">Camera Sensitivity (Vertical)</label>
              <span class="setting-value" id="opt-sens-y-val">0.85</span>
            </div>
            <input type="range" id="opt-sens-y" min="0.35" max="2.4" step="0.05" value="0.85" />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-invert-y">Invert Camera Y</label>
            <input type="checkbox" id="opt-invert-y" />
          </div>

          <button type="button" class="btn-secondary" id="btn-reset-controls" style="width:100%;">
            Reset Controls to Defaults
          </button>
        </div>

        <!-- MOBILE TAB -->
        <div class="settings-panel is-hidden" data-tab-panel="mobile">
          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-joy-size">Virtual Joystick Size</label>
              <span class="setting-value" id="opt-joy-size-val">100%</span>
            </div>
            <input type="range" id="opt-joy-size" min="0.75" max="1.35" step="0.05" value="1.0" />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-joy-opacity">Touch Controls Opacity</label>
              <span class="setting-value" id="opt-joy-opacity-val">85%</span>
            </div>
            <input type="range" id="opt-joy-opacity" min="0.35" max="1.0" step="0.05" value="0.85" />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-touch-sens">Touch Camera Sensitivity</label>
              <span class="setting-value" id="opt-touch-sens-val">1.00</span>
            </div>
            <input type="range" id="opt-touch-sens" min="0.4" max="2.2" step="0.05" value="1.0" />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-left-handed">Left-Handed Touch Layout</label>
            <input type="checkbox" id="opt-left-handed" />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-desktop-touch">Show Touch Controls on Desktop</label>
            <input type="checkbox" id="opt-desktop-touch" />
          </div>
        </div>

        <!-- AUDIO & ACCESSIBILITY TAB -->
        <div class="settings-panel is-hidden" data-tab-panel="audio">
          <div class="setting-row setting-row-inline">
            <label for="opt-mute">Mute All Audio</label>
            <input type="checkbox" id="opt-mute" />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="opt-volume">Master Volume</label>
              <span class="setting-value" id="opt-volume-val">72%</span>
            </div>
            <input type="range" id="opt-volume" min="0" max="1" step="0.05" value="0.72" />
          </div>

          <div class="setting-row setting-row-inline">
            <div>
              <label for="opt-reduced-motion">Reduced Motion</label>
              <p class="setting-help">Keeps Lightstone emblem static, calms wind &amp; disables DOF/motion blur.</p>
            </div>
            <input type="checkbox" id="opt-reduced-motion" />
          </div>

          <div class="setting-row setting-row-inline">
            <div>
              <label for="opt-companion-hints">Companion &amp; Story Hints</label>
              <p class="setting-help">Show gentle guidance tips from Lumi during exploration.</p>
            </div>
            <input type="checkbox" id="opt-companion-hints" checked />
          </div>

          <div class="setting-row setting-row-inline">
            <label for="opt-hint-size">Hint &amp; Dialogue Text Size</label>
            <select class="setting-select" id="opt-hint-size">
              <option value="normal">Normal</option>
              <option value="large">Large (High Readability)</option>
            </select>
          </div>

          <button type="button" class="btn-secondary" id="btn-replay-hints" style="width:100%;">
            Replay Tutorial Hints
          </button>
        </div>

        <div class="dialog-actions">
          <button type="button" class="btn-primary" id="btn-resume">Resume</button>
          <button type="button" class="btn-secondary" id="btn-pause-secondary">
            ${this.worldMode === "willowbrook" ? "New Game" : "Restart Level"}
          </button>
          <button type="button" class="btn-secondary" id="btn-pause-title">Title</button>
        </div>
      </dialog>

      <!-- Safe Native Confirmation Dialog for Overwriting Existing Progress -->
      <dialog class="lumora-dialog" id="lumora-confirm-newgame" aria-labelledby="confirm-newgame-title">
        <h1 id="confirm-newgame-title">Start a New Game?</h1>
        <p class="dialog-sub">
          This will reset your saved Willowbrook Mission 01 progress and return Kiro to the village outskirts. Your graphics, audio and control settings will be kept.
        </p>
        <div class="dialog-actions">
          <button type="button" class="btn-secondary" id="btn-cancel-newgame" autofocus>Keep Progress</button>
          <button type="button" class="btn-danger" id="btn-confirm-newgame">Start Fresh</button>
        </div>
      </dialog>

      <!-- Mission 01 Complete Card (Part 06 — The Journey Begins) -->
      <dialog class="lumora-dialog" id="lumora-mission-complete" aria-labelledby="mission-complete-title" style="text-align:center;">
        <span class="milestone-badge">Mission 01 · A New Beginning</span>
        <h1 id="mission-complete-title">A New Beginning — Complete</h1>
        <p class="dialog-sub">
          Lumi has awakened, Elder Rowan has shared his map, and Willowbrook's Village Lightstone shines brightly. The damaged river bridge to the southwest awaits the next chapter.
        </p>
        <div class="reward-list">
          <div class="reward-item"><span class="reward-check">✓</span><span>Companion Lumi joined your journey</span></div>
          <div class="reward-item"><span class="reward-check">✓</span><span>Willowbrook Regional Map &amp; Adventure Journal unlocked</span></div>
          <div class="reward-item"><span class="reward-check">✓</span><span>Official Village Square Lightstone checkpoint activated</span></div>
          <div class="reward-item"><span class="reward-check">✓</span><span>Damaged River Bridge destination revealed to the southwest</span></div>
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn-primary" id="btn-mission-explore" autofocus>Continue Exploring</button>
          <button type="button" class="btn-secondary" id="btn-mission-open-map">Open Regional Map</button>
        </div>
      </dialog>

      <!-- Skyway Prototype Completion Dialog (used ONLY in ?scene=skyway dev mode) -->
      <dialog class="lumora-dialog" id="lumora-victory-dialog" aria-labelledby="victory-title" style="text-align:center;">
        <span class="brand-pill">Skyway Prototype Complete</span>
        <h1 id="victory-title" style="margin-top:8px;">Sunlit Skyway Cleared</h1>
        <div class="stars-row" id="victory-stars">
          <span class="star-icon">${STAR_SVG}</span>
          <span class="star-icon">${STAR_SVG}</span>
          <span class="star-icon">${STAR_SVG}</span>
        </div>
        <p class="dialog-sub" id="victory-story"></p>
        <div class="stats-grid">
          <div class="stat-tile"><span>Lumora Coins</span><strong id="victory-coins">0 / 0</strong></div>
          <div class="stat-tile"><span>Clear Time</span><strong id="victory-time">0:00</strong></div>
        </div>
        <div class="dialog-actions">
          <button type="button" class="btn-primary" id="btn-play-again">Play Again</button>
        </div>
      </dialog>

      ${
        this.isDev
          ? `
        <aside class="debug-overlay is-hidden" id="lumora-debug">
          <div class="debug-header">
            <span>LUMORA DEV PROFILER</span>
            <div class="debug-btn-row">
              <button type="button" class="debug-mini-btn" id="btn-debug-colliders">Colliders</button>
              <button type="button" class="debug-mini-btn" id="btn-debug-scene">${this.worldMode === "willowbrook" ? "Skyway" : "Willowbrook"}</button>
            </div>
          </div>
          <div id="lumora-debug-body"></div>
        </aside>
      `
          : ""
      }
    `;

    this.loadingScreen = this.q("#lumora-loading");
    this.progressFill = this.q("#lumora-progress-fill");
    this.loadingStatus = this.q("#lumora-loading-status");
    this.retryLoadBtn = this.q<HTMLButtonElement>("#btn-retry-load");

    this.titleScreen = this.q("#lumora-title");
    this.titleChapter = this.q("#lumora-title-chapter");
    this.titleStory = this.q("#lumora-title-story");
    this.titleSaveSummary = this.q("#lumora-title-save-summary");
    this.titleControlsRow = this.q("#lumora-title-controls");
    this.continueBtn = this.q<HTMLButtonElement>("#btn-continue-game");
    this.newGameBtn = this.q<HTMLButtonElement>("#btn-new-game");
    this.titleSettingsBtn = this.q<HTMLButtonElement>("#btn-title-settings");

    this.hudTop = this.q("#lumora-hud-top");
    this.objectiveCard = this.q("#lumora-objective-card");
    this.objectiveEyebrow = this.q("#lumora-objective-eyebrow");
    this.objectiveTitleEl = this.q("#lumora-objective-title");
    this.objectiveDetailEl = this.q("#lumora-objective-detail");
    this.tutorialCard = this.q("#lumora-tutorial-card");
    this.tutorialTitleEl = this.q("#lumora-tutorial-title");
    this.tutorialBodyEl = this.q("#lumora-tutorial-body");
    this.skywayPillsWrap = this.q("#lumora-skyway-pills");
    this.levelPill = this.q("#lumora-level-pill");
    this.coinPill = this.q("#lumora-coin-pill");
    this.coinText = this.q("#lumora-coin-text");
    this.mapHudBtn = this.q<HTMLButtonElement>("#btn-map");
    this.muteBtn = this.q<HTMLButtonElement>("#btn-mute");
    this.fullscreenBtn = this.container.querySelector<HTMLButtonElement>("#btn-fullscreen");
    this.lockPill = this.q("#lumora-lock-pill");
    this.orientationPill = this.q("#lumora-orientation-pill");
    this.toastEl = this.q("#lumora-toast");
    this.interactPromptEl = this.q("#lumora-interact-prompt");
    this.desktopHintBar = this.q("#lumora-desktop-hint");

    this.touchControls = this.q("#lumora-touch-controls");
    this.joystickZone = this.q("#lumora-joystick");
    this.joystickKnob = this.q("#lumora-joystick-knob");
    this.touchInteractBtn = this.q<HTMLButtonElement>("#touch-interact");

    this.dialogueBar = this.q("#lumora-dialogue-bar");
    this.dialoguePortrait = this.q("#lumora-dialogue-portrait");
    this.dialogueSpeaker = this.q("#lumora-dialogue-speaker");
    this.dialogueText = this.q("#lumora-dialogue-text");
    this.dialogueProgress = this.q("#lumora-dialogue-progress");
    this.dialogueNextBtn = this.q<HTMLButtonElement>("#btn-dialogue-next");
    this.dialogueSkipBtn = this.q<HTMLButtonElement>("#btn-dialogue-skip");

    this.lanternDialog = this.q<HTMLDialogElement>("#lumora-lantern-dialog");
    this.lanternStep1Box = this.q("#lantern-step1-box");
    this.lanternStep2Box = this.q("#lantern-step2-box");
    this.lanternShellBtn = this.q<HTMLButtonElement>("#btn-lantern-shell");
    this.lanternCrystalBtn = this.q<HTMLButtonElement>("#btn-lantern-crystal");

    this.mapDialog = this.q<HTMLDialogElement>("#lumora-map-dialog");
    this.mapCanvas = this.q<HTMLCanvasElement>("#lumora-map-canvas");
    this.mapSelectedNote = this.q("#lumora-map-note");
    this.journalListEl = this.q("#lumora-journal-list");

    this.pauseDialog = this.q<HTMLDialogElement>("#lumora-pause-dialog");
    this.pauseResumeBtn = this.q<HTMLButtonElement>("#btn-resume");
    this.pauseSecondaryBtn = this.q<HTMLButtonElement>("#btn-pause-secondary");
    this.pauseTitleBtn = this.q<HTMLButtonElement>("#btn-pause-title");
    this.confirmNewGameDialog = this.q<HTMLDialogElement>("#lumora-confirm-newgame");
    this.missionCompleteDialog = this.q<HTMLDialogElement>("#lumora-mission-complete");
    this.victoryDialog = this.q<HTMLDialogElement>("#lumora-victory-dialog");
    this.debugOverlay = this.container.querySelector<HTMLElement>("#lumora-debug");
    this.debugBody = this.container.querySelector<HTMLElement>("#lumora-debug-body");

    this.qualityButtons = Array.from(
      this.container.querySelectorAll<HTMLButtonElement>("#quality-presets .preset-btn"),
    );
    this.qualityDescEl = this.q("#quality-desc");
    this.renderScaleSlider = this.q<HTMLInputElement>("#opt-render-scale");
    this.renderScaleVal = this.q("#opt-render-scale-val");
    this.shadowSelect = this.q<HTMLSelectElement>("#opt-shadow-quality");
    this.vegDensitySlider = this.q<HTMLInputElement>("#opt-veg-density");
    this.vegDensityVal = this.q("#opt-veg-density-val");
    this.viewDistSlider = this.q<HTMLInputElement>("#opt-view-dist");
    this.viewDistVal = this.q("#opt-view-dist-val");
    this.fogCheck = this.q<HTMLInputElement>("#opt-fog");
    this.bloomCheck = this.q<HTMLInputElement>("#opt-bloom");
    this.dofCheck = this.q<HTMLInputElement>("#opt-dof");
    this.motionBlurCheck = this.q<HTMLInputElement>("#opt-motion-blur");

    this.sensXSlider = this.q<HTMLInputElement>("#opt-sens-x");
    this.sensXVal = this.q("#opt-sens-x-val");
    this.sensYSlider = this.q<HTMLInputElement>("#opt-sens-y");
    this.sensYVal = this.q("#opt-sens-y-val");
    this.invertCheck = this.q<HTMLInputElement>("#opt-invert-y");
    this.rebindListEl = this.q("#rebind-list");
    this.rebindNoticeEl = this.q("#rebind-notice");
    this.rebindCancelBtn = this.q<HTMLButtonElement>("#btn-rebind-cancel");

    this.joySizeSlider = this.q<HTMLInputElement>("#opt-joy-size");
    this.joySizeVal = this.q("#opt-joy-size-val");
    this.joyOpacitySlider = this.q<HTMLInputElement>("#opt-joy-opacity");
    this.joyOpacityVal = this.q("#opt-joy-opacity-val");
    this.touchSensSlider = this.q<HTMLInputElement>("#opt-touch-sens");
    this.touchSensVal = this.q("#opt-touch-sens-val");
    this.leftHandedCheck = this.q<HTMLInputElement>("#opt-left-handed");
    this.showDesktopTouchCheck = this.q<HTMLInputElement>("#opt-desktop-touch");

    this.muteCheck = this.q<HTMLInputElement>("#opt-mute");
    this.volumeSlider = this.q<HTMLInputElement>("#opt-volume");
    this.volumeVal = this.q("#opt-volume-val");
    this.reducedMotionCheck = this.q<HTMLInputElement>("#opt-reduced-motion");
    this.companionHintsCheck = this.q<HTMLInputElement>("#opt-companion-hints");
    this.hintSizeSelect = this.q<HTMLSelectElement>("#opt-hint-size");
  }

  private q<T extends HTMLElement = HTMLElement>(selector: string): T {
    const el = this.container.querySelector<T>(selector);
    if (!el) throw new Error(`UI element missing: ${selector}`);
    return el;
  }

  private bindEvents(): void {
    this.retryLoadBtn.addEventListener("click", () => {
      this.retryLoadBtn.classList.add("is-hidden");
      this.callbacks.onRetryLoad();
    });

    this.continueBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onContinueGame();
    });

    this.newGameBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      if (this.worldMode === "willowbrook" && this.hasMissionSave) {
        this.openConfirmNewGame();
      } else {
        this.callbacks.onStartNewGame();
      }
    });

    this.titleSettingsBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.openSettingsFromTitle();
    });

    this.q("#btn-dismiss-tutorial").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onDismissTutorial();
      this.tutorialCard.classList.add("is-hidden");
    });

    this.q("#btn-dismiss-orientation").addEventListener("click", () => {
      this.orientationDismissed = true;
      this.orientationPill.classList.add("is-hidden");
    });

    this.mapHudBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onOpenMapJournal("map");
    });

    this.q("#btn-pause").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.settingsOpenedFromTitle = false;
      this.callbacks.onPause();
    });

    this.pauseResumeBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.cancelRebindCapture();
      if (this.settingsOpenedFromTitle) {
        this.settingsOpenedFromTitle = false;
        if (this.pauseDialog.open) this.pauseDialog.close();
      } else {
        this.callbacks.onResume();
      }
    });

    this.pauseSecondaryBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.cancelRebindCapture();
      if (this.worldMode === "willowbrook") {
        if (this.pauseDialog.open) this.pauseDialog.close();
        this.openConfirmNewGame();
      } else {
        this.callbacks.onRestartSkyway();
      }
    });

    this.pauseTitleBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.cancelRebindCapture();
      this.settingsOpenedFromTitle = false;
      if (this.pauseDialog.open) this.pauseDialog.close();
      this.callbacks.onReturnToTitle();
    });

    // Confirmation dialog
    this.q("#btn-cancel-newgame").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.confirmNewGameDialog.close("cancel");
    });
    this.q("#btn-confirm-newgame").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.confirmNewGameDialog.close("confirm");
      this.callbacks.onStartNewGame();
    });
    this.confirmNewGameDialog.addEventListener("close", () => {
      this.confirmNewGameDialog.returnValue = "";
    });

    // Dialogue controls
    this.dialogueNextBtn.addEventListener("click", () => {
      this.advanceDialogue();
    });
    this.dialogueSkipBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.finishDialogue();
    });

    // Part 03 Lantern 2-Step Inspection Dialog
    this.lanternShellBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onExamineLanternShell();
    });
    this.lanternCrystalBtn.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      if (this.lanternDialog.open) this.lanternDialog.close("pulse");
      this.callbacks.onTouchLanternCrystal();
    });
    this.q("#btn-lantern-close").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      if (this.lanternDialog.open) this.lanternDialog.close("cancel");
      this.callbacks.onCloseLanternInspect();
    });
    this.lanternDialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (this.lanternDialog.open) this.lanternDialog.close("cancel");
      this.callbacks.onCloseLanternInspect();
    });

    // Part 06 Interactive Regional Map & Journal Dialog
    this.container.querySelectorAll<HTMLButtonElement>("[data-map-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.mapTab as "map" | "journal" | undefined;
        if (!tab) return;
        this.callbacks.onPlayClickSound();
        this.switchMapTab(tab);
      });
    });
    this.q("#btn-map-zoom-in").addEventListener("click", () => {
      this.mapZoom = Math.min(2.2, this.mapZoom + 0.35);
      this.renderMapCanvas();
    });
    this.q("#btn-map-zoom-out").addEventListener("click", () => {
      this.mapZoom = Math.max(1.0, this.mapZoom - 0.35);
      if (this.mapZoom === 1.0) {
        this.mapPanX = 0;
        this.mapPanY = 0;
      }
      this.renderMapCanvas();
    });
    this.q("#btn-map-reset").addEventListener("click", () => {
      this.mapZoom = 1.0;
      this.mapPanX = 0;
      this.mapPanY = 0;
      this.renderMapCanvas();
    });
    this.q("#btn-map-close").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      if (this.mapDialog.open) this.mapDialog.close();
      this.callbacks.onCloseMapJournal();
    });
    this.mapDialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (this.mapDialog.open) this.mapDialog.close();
      this.callbacks.onCloseMapJournal();
    });

    // Map canvas pan & landmark click inspection
    this.mapCanvas.addEventListener("pointerdown", (e) => {
      this.mapDragging = true;
      this.mapLastDragX = e.clientX;
      this.mapLastDragY = e.clientY;
      this.mapCanvas.setPointerCapture(e.pointerId);
      this.pickMapLandmarkAt(e.clientX, e.clientY);
    });
    this.mapCanvas.addEventListener("pointermove", (e) => {
      if (!this.mapDragging) return;
      const dx = e.clientX - this.mapLastDragX;
      const dy = e.clientY - this.mapLastDragY;
      this.mapLastDragX = e.clientX;
      this.mapLastDragY = e.clientY;
      if (this.mapZoom > 1.01) {
        const limit = 160 * (this.mapZoom - 1);
        this.mapPanX = Math.max(-limit, Math.min(limit, this.mapPanX + dx));
        this.mapPanY = Math.max(-limit, Math.min(limit, this.mapPanY + dy));
        this.renderMapCanvas();
      }
    });
    const endMapDrag = () => {
      this.mapDragging = false;
    };
    this.mapCanvas.addEventListener("pointerup", endMapDrag);
    this.mapCanvas.addEventListener("pointercancel", endMapDrag);

    // Mission 01 Complete dialog
    this.q("#btn-mission-explore").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      if (this.missionCompleteDialog.open) this.missionCompleteDialog.close("explore");
      this.callbacks.onContinueExploringMissionComplete();
    });
    this.q("#btn-mission-open-map").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      if (this.missionCompleteDialog.open) this.missionCompleteDialog.close("map");
      this.callbacks.onOpenMapJournal("map");
    });
    this.missionCompleteDialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (this.missionCompleteDialog.open) this.missionCompleteDialog.close("explore");
      this.callbacks.onContinueExploringMissionComplete();
    });

    // Skyway Play Again
    this.q("#btn-play-again").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onRestartSkyway();
    });

    this.muteBtn.addEventListener("click", () => {
      const nextMuted = !this.muteCheck.checked;
      this.muteCheck.checked = nextMuted;
      this.callbacks.onUpdateSettings({ muted: nextMuted });
      if (!nextMuted) this.callbacks.onPlayClickSound();
    });

    this.fullscreenBtn?.addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onToggleFullscreen();
    });

    // Settings Tabs
    this.container.querySelectorAll<HTMLButtonElement>(".settings-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.settingsTab as "graphics" | "controls" | "mobile" | "audio" | undefined;
        if (!tab) return;
        this.callbacks.onPlayClickSound();
        this.switchSettingsTab(tab);
      });
    });

    // Graphics preset buttons
    this.qualityButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.dataset.quality as QualityPreset | undefined;
        if (!preset || !this.currentSettings) return;
        this.callbacks.onPlayClickSound();
        const nextGraphics = presetDefaultsForGraphics(
          preset,
          this.currentSettings.graphics.reducedMotion,
        );
        this.callbacks.onUpdateSettings({ quality: preset, graphics: nextGraphics });
      });
    });

    this.renderScaleSlider.addEventListener("input", () => {
      if (!this.currentSettings) return;
      const val = Number(this.renderScaleSlider.value);
      this.renderScaleVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, renderScale: val },
      });
    });

    this.shadowSelect.addEventListener("change", () => {
      if (!this.currentSettings) return;
      const val = this.shadowSelect.value as ShadowQualityOption;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, shadowQuality: val },
      });
    });

    this.vegDensitySlider.addEventListener("input", () => {
      if (!this.currentSettings) return;
      const val = Number(this.vegDensitySlider.value);
      this.vegDensityVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, vegetationDensity: val },
      });
    });

    this.viewDistSlider.addEventListener("input", () => {
      if (!this.currentSettings) return;
      const val = Number(this.viewDistSlider.value);
      this.viewDistVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, viewDistance: val },
      });
    });

    this.fogCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, fogEnabled: this.fogCheck.checked },
      });
    });

    this.bloomCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, bloomEnabled: this.bloomCheck.checked },
      });
    });

    this.dofCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        graphics: { ...this.currentSettings.graphics, dofEnabled: this.dofCheck.checked },
      });
    });

    this.motionBlurCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        graphics: {
          ...this.currentSettings.graphics,
          motionBlurEnabled: this.motionBlurCheck.checked,
        },
      });
    });

    // Controls & Audio & Access
    this.sensXSlider.addEventListener("input", () => {
      const val = Number(this.sensXSlider.value);
      this.sensXVal.textContent = val.toFixed(2);
      this.callbacks.onUpdateSettings({ cameraSensitivityX: val, cameraSensitivity: val });
    });

    this.sensYSlider.addEventListener("input", () => {
      const val = Number(this.sensYSlider.value);
      this.sensYVal.textContent = val.toFixed(2);
      this.callbacks.onUpdateSettings({ cameraSensitivityY: val });
    });

    this.invertCheck.addEventListener("change", () => {
      this.callbacks.onUpdateSettings({ invertY: this.invertCheck.checked });
    });

    this.muteCheck.addEventListener("change", () => {
      this.callbacks.onUpdateSettings({ muted: this.muteCheck.checked });
    });

    this.volumeSlider.addEventListener("input", () => {
      const v = Number(this.volumeSlider.value);
      this.volumeVal.textContent = `${Math.round(v * 100)}%`;
      this.callbacks.onUpdateSettings({ volume: v });
    });

    this.reducedMotionCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        graphics: {
          ...this.currentSettings.graphics,
          reducedMotion: this.reducedMotionCheck.checked,
        },
      });
    });

    this.companionHintsCheck.addEventListener("change", () => {
      this.callbacks.onUpdateSettings({ companionHints: this.companionHintsCheck.checked });
    });

    this.hintSizeSelect.addEventListener("change", () => {
      this.callbacks.onUpdateSettings({
        hintTextSize: this.hintSizeSelect.value as HintTextSize,
      });
    });

    this.q("#btn-replay-hints").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.callbacks.onReplayTutorial();
      this.showToast("Tutorial hints re-enabled");
    });

    // Rebinding
    this.rebindListEl.addEventListener("click", (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-rebind-action]");
      if (!btn) return;
      const action = btn.dataset.rebindAction as ControlAction | undefined;
      if (!action) return;
      this.callbacks.onPlayClickSound();
      this.startRebindCapture(action);
    });
    this.rebindCancelBtn.addEventListener("click", () => this.cancelRebindCapture());
    this.q("#btn-reset-controls").addEventListener("click", () => {
      this.callbacks.onPlayClickSound();
      this.cancelRebindCapture();
      this.callbacks.onResetControls();
    });

    window.addEventListener("keydown", this.handleGlobalKeyDown, { capture: true });

    // Mobile settings
    this.joySizeSlider.addEventListener("input", () => {
      if (!this.currentSettings) return;
      const val = Number(this.joySizeSlider.value);
      this.joySizeVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onUpdateSettings({
        mobile: { ...this.currentSettings.mobile, joystickSize: val },
      });
    });
    this.joyOpacitySlider.addEventListener("input", () => {
      if (!this.currentSettings) return;
      const val = Number(this.joyOpacitySlider.value);
      this.joyOpacityVal.textContent = `${Math.round(val * 100)}%`;
      this.callbacks.onUpdateSettings({
        mobile: { ...this.currentSettings.mobile, joystickOpacity: val },
      });
    });
    this.touchSensSlider.addEventListener("input", () => {
      if (!this.currentSettings) return;
      const val = Number(this.touchSensSlider.value);
      this.touchSensVal.textContent = val.toFixed(2);
      this.callbacks.onUpdateSettings({
        mobile: { ...this.currentSettings.mobile, touchSensitivity: val },
      });
    });
    this.leftHandedCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        mobile: { ...this.currentSettings.mobile, leftHanded: this.leftHandedCheck.checked },
      });
    });
    this.showDesktopTouchCheck.addEventListener("change", () => {
      if (!this.currentSettings) return;
      this.callbacks.onUpdateSettings({
        mobile: { ...this.currentSettings.mobile, showOnDesktop: this.showDesktopTouchCheck.checked },
      });
    });

    // Pause dialog Escape cancel
    this.pauseDialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      if (this.capturingAction) {
        this.cancelRebindCapture();
        return;
      }
      if (this.settingsOpenedFromTitle) {
        this.settingsOpenedFromTitle = false;
        this.pauseDialog.close();
      } else {
        this.callbacks.onResume();
      }
    });
    this.pauseDialog.addEventListener("close", () => {
      this.pauseDialog.returnValue = "";
    });

    if (this.isDev) {
      this.container.querySelector("#btn-debug-toggle")?.addEventListener("click", () => {
        this.debugOverlay?.classList.toggle("is-hidden");
      });
      this.container.querySelector("#btn-debug-colliders")?.addEventListener("click", () => {
        this.callbacks.onToggleColliderDebug();
      });
      this.container.querySelector("#btn-debug-scene")?.addEventListener("click", () => {
        this.callbacks.onSwitchDevScene();
      });
    }

    this.bindTouchControls();
  }

  // --- Story Modals (Parts 03–06) ---
  openLanternInspect(shellExamined: boolean): void {
    this.updateLanternInspectState(shellExamined);
    if (!this.lanternDialog.open) {
      this.lanternDialog.showModal();
      this.lanternDialog.scrollTop = 0;
    }
  }

  updateLanternInspectState(shellExamined: boolean): void {
    this.lanternStep1Box.classList.toggle("is-done", shellExamined);
    this.q("#lantern-step1-note").textContent = shellExamined
      ? "Brushing away the moss reveals an ancient Guardian Emblem — the mark of old Lumora lightkeepers."
      : "Fine carvings wrap the battered metal casing, partially hidden beneath woodland moss.";

    this.lanternStep2Box.classList.toggle("is-done", false);
    this.q("#lantern-step2-note").textContent = shellExamined
      ? "The turquoise crystal hums warmly inside the cracked frame. It feels safe to gently touch."
      : "Examine the brass shell carefully before reaching into the glowing crystal heart.";

    this.lanternShellBtn.classList.toggle("is-hidden", shellExamined);
    this.lanternCrystalBtn.classList.toggle("is-hidden", !shellExamined);
    if (shellExamined) {
      this.lanternCrystalBtn.focus();
    }
  }

  openDialogue(
    lines: DialogueLine[],
    onLineChange: (line: DialogueLine) => void,
    onFinish: () => void,
  ): void {
    if (lines.length === 0) {
      onFinish();
      return;
    }
    this.dialogueLines = lines;
    this.dialogueIdx = 0;
    this.dialogueOnLine = onLineChange;
    this.dialogueOnFinish = onFinish;
    this.dialogueBar.classList.remove("is-hidden");
    this.renderCurrentDialogueLine();
    this.dialogueNextBtn.focus();
  }

  private renderCurrentDialogueLine(): void {
    const line = this.dialogueLines[this.dialogueIdx];
    if (!line) return;
    this.dialoguePortrait.innerHTML = PORTRAITS[line.portrait];
    this.dialogueSpeaker.textContent = line.speaker;
    this.dialogueSpeaker.classList.toggle("is-lumi", line.speaker === "Lumi");
    this.dialogueText.textContent = line.text;
    this.dialogueProgress.textContent = `${this.dialogueIdx + 1} / ${this.dialogueLines.length}`;
    this.dialogueNextBtn.textContent =
      this.dialogueIdx >= this.dialogueLines.length - 1 ? "Continue" : "Next";
    this.dialogueOnLine?.(line);
  }

  private advanceDialogue(): void {
    if (this.dialogueIdx < this.dialogueLines.length - 1) {
      this.dialogueIdx += 1;
      this.renderCurrentDialogueLine();
    } else {
      this.finishDialogue();
    }
  }

  private finishDialogue(): void {
    const cb = this.dialogueOnFinish;
    this.dialogueLines = [];
    this.dialogueOnLine = null;
    this.dialogueOnFinish = null;
    this.dialogueBar.classList.add("is-hidden");
    cb?.();
  }

  setMapUnlocked(unlocked: boolean): void {
    this.mapUnlocked = unlocked && this.worldMode === "willowbrook";
    this.mapHudBtn.classList.toggle("is-hidden", !this.mapUnlocked);
  }

  openMapJournal(
    snapshot: MapRenderSnapshot,
    entries: JournalEntry[],
    initialTab: "map" | "journal" = "map",
  ): void {
    this.mapSnapshot = snapshot;
    this.mapZoom = 1.0;
    this.mapPanX = 0;
    this.mapPanY = 0;
    this.renderJournalEntries(entries);
    this.switchMapTab(initialTab);

    if (!this.mapDialog.open) {
      this.mapDialog.showModal();
      this.mapDialog.scrollTop = 0;
    }
    this.renderMapCanvas();
  }

  private switchMapTab(tab: "map" | "journal"): void {
    this.container.querySelectorAll<HTMLButtonElement>("[data-map-tab]").forEach((b) => {
      const active = b.dataset.mapTab === tab;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    this.q("#map-panel-map").classList.toggle("is-hidden", tab !== "map");
    this.q("#map-panel-journal").classList.toggle("is-hidden", tab !== "journal");
    if (tab === "map") this.renderMapCanvas();
  }

  private renderJournalEntries(entries: JournalEntry[]): void {
    const unlocked = entries.filter((e) => e.unlocked);
    this.journalListEl.innerHTML = unlocked
      .map(
        (e) => `
        <article class="journal-entry">
          <h2>${e.title}</h2>
          <p>${e.body}</p>
        </article>
      `,
      )
      .join("");
  }

  private worldToMapCanvas(wx: number, wz: number): [number, number] {
    const snap = this.mapSnapshot!;
    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;
    const padY = 24;
    const spanX = snap.bounds.maxX - snap.bounds.minX;
    const spanZ = snap.bounds.maxZ - snap.bounds.minZ;
    // Slight horizontal breathing room (1.35x X spread) keeps village landmarks crisp & non-overlapping!
    const baseScaleY = (h - padY * 2) / spanZ;
    const baseScaleX = Math.min((w - 190) / spanX, baseScaleY * 1.48);
    const scaleX = baseScaleX * this.mapZoom;
    const scaleY = baseScaleY * this.mapZoom;
    const cx = (snap.bounds.minX + snap.bounds.maxX) * 0.5;
    const cz = (snap.bounds.minZ + snap.bounds.maxZ) * 0.5;
    const px = w * 0.5 + (wx - cx) * scaleX + this.mapPanX;
    const py = h * 0.5 + (wz - cz) * scaleY + this.mapPanY;
    return [px, py];
  }

  private renderMapCanvas(): void {
    if (!this.mapSnapshot) return;
    const ctx = this.mapCanvas.getContext("2d");
    if (!ctx) return;

    const w = this.mapCanvas.width;
    const h = this.mapCanvas.height;
    const snap = this.mapSnapshot;

    // 1. Hand-tinted parchment valley background
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, "#243b3e");
    bg.addColorStop(1, "#16262c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle compass rose & subtle north label
    ctx.save();
    ctx.strokeStyle = "rgba(233, 196, 120, 0.28)";
    ctx.fillStyle = "rgba(233, 196, 120, 0.72)";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N", 26, 22);
    ctx.beginPath();
    ctx.moveTo(26, 26);
    ctx.lineTo(26, 44);
    ctx.moveTo(20, 35);
    ctx.lineTo(32, 35);
    ctx.stroke();
    ctx.restore();

    // 2. Woodland zone & Village Square shading
    const [cx, cy] = this.worldToMapCanvas(0, -81.5);
    ctx.fillStyle = "rgba(74, 152, 114, 0.24)";
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * this.mapZoom, 0, Math.PI * 2);
    ctx.fill();

    const [sqx, sqy] = this.worldToMapCanvas(0, -1);
    ctx.fillStyle = "rgba(186, 192, 178, 0.22)";
    ctx.beginPath();
    ctx.arc(sqx, sqy, 17 * this.mapZoom, 0, Math.PI * 2);
    ctx.fill();

    // 3. Willowbrook Creek & River ribbon
    ctx.save();
    ctx.strokeStyle = "#48b6cc";
    ctx.lineWidth = Math.max(4, 5.5 * this.mapZoom);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    RIVER_CENTERLINE.forEach(([rx, rz], idx) => {
      const [px, py] = this.worldToMapCanvas(rx, rz);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.restore();

    // 4. Village Roads & Woodland Trails
    ctx.save();
    ctx.strokeStyle = "rgba(222, 194, 144, 0.68)";
    ctx.lineWidth = Math.max(2.5, 3.4 * this.mapZoom);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const poly of MAP_ROADS) {
      ctx.beginPath();
      poly.forEach(([rx, rz], idx) => {
        const [px, py] = this.worldToMapCanvas(rx, rz);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    ctx.restore();

    // 5. Landmarks
    const kindColors: Record<MapLandmarkSpec["kind"], string> = {
      village: "#d7c99f",
      lightstone: "#56d89e",
      npc: "#f5c76b",
      woodland: "#7ae6ff",
      lantern: "#74f0ff",
      bridge: "#f08866",
      overlook: "#98d98e",
    };

    ctx.font = "600 11px sans-serif";
    ctx.textBaseline = "middle";
    for (const lm of snap.landmarks) {
      const [lx, ly] = this.worldToMapCanvas(lm.x, lm.z);
      const col = kindColors[lm.kind];
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(lx, ly, lm.kind === "bridge" || lm.kind === "lantern" ? 5.8 : 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#102029";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Clean non-overlapping dark pill label placed on explicit left/right side
      const dy = lm.labelDy ?? 0;
      const isLeft = lm.labelSide === "left";
      const tw = ctx.measureText(lm.label).width;
      const pillPadX = 6;
      const pillH = 16;
      const pillW = tw + pillPadX * 2;
      const pillX = isLeft ? lx - 10 - pillW : lx + 10;
      const pillY = ly + dy - pillH / 2;

      ctx.fillStyle = "rgba(12, 24, 34, 0.82)";
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 5);
      ctx.fill();
      ctx.strokeStyle = "rgba(233, 196, 120, 0.25)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = lm.kind === "bridge" ? "#ffbe9e" : "#eef6fa";
      ctx.textAlign = "left";
      ctx.fillText(lm.label, pillX + pillPadX, ly + dy + 0.5);
    }

    // 6. Companion Lumi live marker (if active)
    if (snap.lumiPos) {
      const [lx, ly] = this.worldToMapCanvas(snap.lumiPos[0], snap.lumiPos[2]);
      ctx.fillStyle = "#88f7ff";
      ctx.beginPath();
      ctx.arc(lx, ly, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Live Kiro directional arrow
    const [kx, ky] = this.worldToMapCanvas(snap.playerPos[0], snap.playerPos[2]);
    ctx.save();
    ctx.translate(kx, ky);
    // In top-down map: +X is right, +Z is down; facingYaw=0 faces +Z (down), PI faces -Z (up)
    const angle = Math.atan2(Math.cos(snap.playerYaw), Math.sin(snap.playerYaw));
    ctx.rotate(angle);
    ctx.fillStyle = "#ffe07a";
    ctx.strokeStyle = "#142029";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6, -5.5);
    ctx.lineTo(-3.5, 0);
    ctx.lineTo(-6, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private pickMapLandmarkAt(clientX: number, clientY: number): void {
    if (!this.mapSnapshot) return;
    const rect = this.mapCanvas.getBoundingClientRect();
    const mx = ((clientX - rect.left) / rect.width) * this.mapCanvas.width;
    const my = ((clientY - rect.top) / rect.height) * this.mapCanvas.height;

    let best: MapLandmarkSpec | null = null;
    let bestD = 26;
    for (const lm of this.mapSnapshot.landmarks) {
      const [lx, ly] = this.worldToMapCanvas(lm.x, lm.z);
      const d = Math.hypot(mx - lx, my - ly);
      if (d < bestD) {
        bestD = d;
        best = lm;
      }
    }
    if (best) {
      this.mapSelectedNote.textContent = `${best.label} — ${best.note}`;
    }
  }

  showMission01Complete(): void {
    if (this.pauseDialog.open) this.pauseDialog.close();
    if (!this.missionCompleteDialog.open) {
      this.missionCompleteDialog.showModal();
      this.missionCompleteDialog.scrollTop = 0;
    }
  }

  private openConfirmNewGame(): void {
    if (!this.confirmNewGameDialog.open) {
      this.confirmNewGameDialog.showModal();
    }
  }

  private openSettingsFromTitle(): void {
    this.settingsOpenedFromTitle = true;
    this.pauseResumeBtn.textContent = "Done";
    this.pauseSecondaryBtn.classList.add("is-hidden");
    this.pauseTitleBtn.classList.add("is-hidden");
    if (!this.pauseDialog.open) {
      this.pauseDialog.showModal();
      this.pauseDialog.scrollTop = 0;
    }
  }

  private switchSettingsTab(tab: "graphics" | "controls" | "mobile" | "audio"): void {
    this.activeSettingsTab = tab;
    if (tab !== "controls") this.cancelRebindCapture();

    this.container.querySelectorAll<HTMLButtonElement>(".settings-tabs .tab-btn").forEach((b) => {
      const active = b.dataset.settingsTab === tab;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });
    this.container.querySelectorAll<HTMLElement>("[data-tab-panel]").forEach((panel) => {
      panel.classList.toggle("is-hidden", panel.dataset.tabPanel !== tab);
    });
  }

  private startRebindCapture(action: ControlAction): void {
    this.capturingAction = action;
    this.callbacks.onRebindingChange(true);
    const label = ACTION_ROWS.find((r) => r.action === action)?.label ?? action;
    this.q("#rebind-notice-text").textContent = `Press a key for "${label}" (Esc cancels)...`;
    this.rebindNoticeEl.classList.remove("is-hidden");
    this.refreshRebindUI();
  }

  private cancelRebindCapture(): void {
    if (!this.capturingAction) return;
    this.capturingAction = null;
    this.callbacks.onRebindingChange(false);
    this.rebindNoticeEl.classList.add("is-hidden");
    this.refreshRebindUI();
  }

  private readonly handleGlobalKeyDown = (e: KeyboardEvent): void => {
    if (this.capturingAction) {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        this.cancelRebindCapture();
        return;
      }
      if (e.code === "MetaLeft" || e.code === "MetaRight" || !e.code) return;
      this.applyReboundKey(this.capturingAction, e.code);
      return;
    }

    // Story dialogue quick keyboard advance (Space / Enter / E)
    if (this.lastMode === "dialogue" && !this.dialogueBar.classList.contains("is-hidden")) {
      if (e.code === "Space" || e.code === "Enter" || e.code === "KeyE") {
        e.preventDefault();
        this.advanceDialogue();
        return;
      }
    }

    // M shortcut to toggle Regional Map & Journal once unlocked
    if (e.code === "KeyM" && this.mapUnlocked) {
      if (this.lastMode === "playing") {
        e.preventDefault();
        this.callbacks.onOpenMapJournal("map");
        return;
      } else if (this.lastMode === "map" && this.mapDialog.open) {
        e.preventDefault();
        this.mapDialog.close();
        this.callbacks.onCloseMapJournal();
        return;
      }
    }

    if (this.isDev && (e.code === "F3" || e.code === "Backquote")) {
      e.preventDefault();
      this.debugOverlay?.classList.toggle("is-hidden");
    }
  };

  private applyReboundKey(targetAction: ControlAction, newCode: string): void {
    if (!this.currentSettings) return;
    const next = cloneBindings(this.currentSettings.keyBindings);
    const previousPrimary = next[targetAction].primary;

    let swappedWith: string | null = null;
    for (const row of ACTION_ROWS) {
      if (row.action === targetAction) continue;
      if (next[row.action].primary === newCode) {
        next[row.action].primary = previousPrimary;
        swappedWith = row.label;
      } else if (next[row.action].secondary === newCode) {
        delete next[row.action].secondary;
      }
    }

    if (next[targetAction].secondary === newCode) {
      delete next[targetAction].secondary;
    }
    next[targetAction].primary = newCode;

    this.cancelRebindCapture();
    this.callbacks.onUpdateSettings({ keyBindings: next });

    const label = ACTION_ROWS.find((r) => r.action === targetAction)?.label ?? targetAction;
    if (swappedWith) {
      this.showToast(`${label} -> ${formatKeyCodeLabel(newCode)} (swapped with ${swappedWith})`);
    } else {
      this.showToast(`${label} bound to ${formatKeyCodeLabel(newCode)}`);
    }
  }

  private bindTouchControls(): void {
    const updateJoyMetrics = () => {
      const rect = this.joystickZone.getBoundingClientRect();
      this.joyCenterX = rect.left + rect.width / 2;
      this.joyCenterY = rect.top + rect.height / 2;
      this.joyMaxRadius = Math.max(28, rect.width * 0.36);
    };

    const setKnob = (dx: number, dy: number) => {
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, this.joyMaxRadius);
      const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
      const kx = Math.cos(angle) * clamped;
      const ky = Math.sin(angle) * clamped;
      this.joystickKnob.style.transform = `translate(${kx}px, ${ky}px)`;
      const nx = kx / this.joyMaxRadius;
      const ny = -ky / this.joyMaxRadius;
      const mag = Math.hypot(nx, ny);
      this.input.setVirtualJoystick(nx, ny, mag > 0.8);
    };

    this.joystickZone.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joystickZone.setPointerCapture(e.pointerId);
      updateJoyMetrics();
      setKnob(e.clientX - this.joyCenterX, e.clientY - this.joyCenterY);
    });

    this.joystickZone.addEventListener("pointermove", (e) => {
      if (this.joyPointerId !== e.pointerId) return;
      e.preventDefault();
      setKnob(e.clientX - this.joyCenterX, e.clientY - this.joyCenterY);
    });

    const releaseJoy = (e: PointerEvent) => {
      if (this.joyPointerId !== e.pointerId) return;
      this.joyPointerId = null;
      this.joystickKnob.style.transform = "translate(0px, 0px)";
      this.input.setVirtualJoystick(0, 0, false);
    };
    this.joystickZone.addEventListener("pointerup", releaseJoy);
    this.joystickZone.addEventListener("pointercancel", releaseJoy);

    const jumpBtn = this.q("#touch-jump");
    jumpBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerVirtualJumpDown();
    });
    const endJump = (e: PointerEvent) => {
      e.preventDefault();
      this.input.triggerVirtualJumpUp();
    };
    jumpBtn.addEventListener("pointerup", endJump);
    jumpBtn.addEventListener("pointercancel", endJump);
    jumpBtn.addEventListener("pointerleave", endJump);

    this.touchInteractBtn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.input.triggerVirtualInteract();
    });
  }

  setLoadingProgress(ratio: number, statusText: string): void {
    const pct = Math.max(4, Math.min(100, Math.round(ratio * 100)));
    this.progressFill.style.width = `${pct}%`;
    this.loadingStatus.textContent = statusText;
    this.retryLoadBtn.classList.add("is-hidden");
    this.loadingScreen.querySelector(".progress-track")?.setAttribute("aria-valuenow", String(pct));
  }

  showLoadError(message: string): void {
    this.loadingScreen.classList.remove("is-hidden");
    this.loadingStatus.textContent = message;
    this.retryLoadBtn.classList.remove("is-hidden");
  }

  showUnsupported(message: string): void {
    this.loadingScreen.classList.remove("is-hidden");
    this.progressFill.style.width = "100%";
    this.loadingStatus.textContent = message;
    this.retryLoadBtn.classList.remove("is-hidden");
    this.retryLoadBtn.textContent = "Reload Page";
  }

  configureMission01Title(
    chapterLabel: string,
    storyIntro: string,
    hasSave: boolean,
    saveSummaryText: string | null,
  ): void {
    this.hasMissionSave = hasSave;
    this.titleChapter.textContent = chapterLabel;
    this.titleStory.textContent = storyIntro;

    if (hasSave) {
      this.continueBtn.classList.remove("is-hidden");
      this.newGameBtn.textContent = "New Game";
      this.newGameBtn.classList.remove("btn-primary");
      this.newGameBtn.classList.add("btn-secondary");
      if (saveSummaryText) {
        this.titleSaveSummary.textContent = saveSummaryText;
        this.titleSaveSummary.classList.remove("is-hidden");
      } else {
        this.titleSaveSummary.classList.add("is-hidden");
      }
    } else {
      this.continueBtn.classList.add("is-hidden");
      this.newGameBtn.textContent = "Play";
      this.newGameBtn.classList.add("btn-primary");
      this.newGameBtn.classList.remove("btn-secondary");
      this.titleSaveSummary.classList.add("is-hidden");
    }
  }

  configureLevelInfo(level: LevelDefinition, progress: LevelProgress | null): void {
    this.hasMissionSave = false;
    this.continueBtn.classList.add("is-hidden");
    this.newGameBtn.textContent = "Play Prototype";
    this.newGameBtn.classList.add("btn-primary");
    this.newGameBtn.classList.remove("btn-secondary");
    this.titleChapter.textContent = `${level.chapter} · ${level.name}`;
    this.titleStory.textContent = level.storyIntro;
    this.levelPill.textContent = level.name;
    if (progress?.completed) {
      this.titleSaveSummary.textContent = `Best: ${"★".repeat(progress.bestStars)} · ${progress.bestCoins}/${progress.totalCoins} coins`;
      this.titleSaveSummary.classList.remove("is-hidden");
    } else {
      this.titleSaveSummary.classList.add("is-hidden");
    }
  }

  setObjective(objective: MissionObjectiveState, missionComplete: boolean, activePart: number): void {
    if (this.worldMode !== "willowbrook") return;
    this.objectiveEyebrow.textContent = missionComplete
      ? "Mission 01 Complete"
      : `Mission 01 · Part 0${activePart}`;
    this.objectiveTitleEl.textContent = objective.title;
    this.objectiveDetailEl.textContent = objective.detail;
  }

  setTutorialHint(hint: TutorialHint | null): void {
    if (!hint || this.worldMode !== "willowbrook") {
      this.tutorialCard.classList.add("is-hidden");
      return;
    }
    this.tutorialTitleEl.textContent = hint.title;
    this.tutorialBodyEl.textContent = hint.body;
    this.tutorialCard.classList.remove("is-hidden");
  }

  syncSettings(settings: UserSettings): void {
    this.currentSettings = settings;

    this.qualityButtons.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.quality === settings.quality);
    });
    this.qualityDescEl.textContent = QUALITY_DESCRIPTIONS[settings.quality];

    this.renderScaleSlider.value = String(settings.graphics.renderScale);
    this.renderScaleVal.textContent = `${Math.round(settings.graphics.renderScale * 100)}%`;
    this.shadowSelect.value = settings.graphics.shadowQuality;
    this.vegDensitySlider.value = String(settings.graphics.vegetationDensity);
    this.vegDensityVal.textContent = `${Math.round(settings.graphics.vegetationDensity * 100)}%`;
    this.viewDistSlider.value = String(settings.graphics.viewDistance);
    this.viewDistVal.textContent = `${Math.round(settings.graphics.viewDistance * 100)}%`;
    this.fogCheck.checked = settings.graphics.fogEnabled;
    this.bloomCheck.checked = settings.graphics.bloomEnabled;
    this.dofCheck.checked = settings.graphics.dofEnabled;
    this.motionBlurCheck.checked = settings.graphics.motionBlurEnabled;

    this.sensXSlider.value = String(settings.cameraSensitivityX);
    this.sensXVal.textContent = settings.cameraSensitivityX.toFixed(2);
    this.sensYSlider.value = String(settings.cameraSensitivityY);
    this.sensYVal.textContent = settings.cameraSensitivityY.toFixed(2);
    this.invertCheck.checked = settings.invertY;

    this.muteCheck.checked = settings.muted;
    this.volumeSlider.value = String(settings.volume);
    this.volumeVal.textContent = `${Math.round(settings.volume * 100)}%`;
    this.muteBtn.textContent = settings.muted ? "Mute" : "SFX";

    this.reducedMotionCheck.checked = settings.graphics.reducedMotion;
    this.companionHintsCheck.checked = settings.companionHints;
    this.hintSizeSelect.value = settings.hintTextSize;
    document.body.classList.toggle("reduced-motion", settings.graphics.reducedMotion);
    document.body.classList.toggle("hint-large", settings.hintTextSize === "large");

    this.joySizeSlider.value = String(settings.mobile.joystickSize);
    this.joySizeVal.textContent = `${Math.round(settings.mobile.joystickSize * 100)}%`;
    this.joyOpacitySlider.value = String(settings.mobile.joystickOpacity);
    this.joyOpacityVal.textContent = `${Math.round(settings.mobile.joystickOpacity * 100)}%`;
    this.touchSensSlider.value = String(settings.mobile.touchSensitivity);
    this.touchSensVal.textContent = settings.mobile.touchSensitivity.toFixed(2);
    this.leftHandedCheck.checked = settings.mobile.leftHanded;
    this.showDesktopTouchCheck.checked = settings.mobile.showOnDesktop;

    this.touchControls.style.setProperty("--joy-scale", String(settings.mobile.joystickSize));
    this.touchControls.style.setProperty("--joy-opacity", String(settings.mobile.joystickOpacity));
    this.touchControls.classList.toggle("is-left-handed", settings.mobile.leftHanded);

    this.refreshRebindUI();
    this.refreshControlHints(settings.keyBindings);
  }

  private refreshRebindUI(): void {
    if (!this.currentSettings) return;
    const kb = this.currentSettings.keyBindings;
    for (const { action } of ACTION_ROWS) {
      const btn = this.rebindListEl.querySelector<HTMLButtonElement>(
        `[data-rebind-action="${action}"]`,
      );
      const sec = this.rebindListEl.querySelector<HTMLElement>(`[data-secondary-for="${action}"]`);
      if (btn) {
        const isListening = this.capturingAction === action;
        btn.classList.toggle("is-listening", isListening);
        btn.textContent = isListening ? "Press key..." : formatKeyCodeLabel(kb[action].primary);
      }
      if (sec) {
        sec.textContent = kb[action].secondary ? `/ ${formatKeyCodeLabel(kb[action].secondary)}` : "";
      }
    }
  }

  private refreshControlHints(kb: KeyBindings): void {
    const fwd = formatKeyCodeLabel(kb.moveForward.primary);
    const left = formatKeyCodeLabel(kb.moveLeft.primary);
    const back = formatKeyCodeLabel(kb.moveBackward.primary);
    const right = formatKeyCodeLabel(kb.moveRight.primary);
    const jump = formatKeyCodeLabel(kb.jump.primary);
    const run = formatKeyCodeLabel(kb.run.primary);
    const interact = formatKeyCodeLabel(kb.interact.primary);
    const pause = formatKeyCodeLabel(kb.pause.primary);

    this.titleControlsRow.innerHTML = `
      <span class="control-chip">Move: ${fwd}${left}${back}${right}</span>
      <span class="control-chip">Jump: ${jump}</span>
      <span class="control-chip">Run: ${run}</span>
      <span class="control-chip">Interact: ${interact}</span>
      <span class="control-chip">Mouse Look / Touch</span>
    `;

    const mapHint = this.mapUnlocked ? " · M Map" : "";
    const devHint = this.isDev ? " · P Free Cam" : "";
    this.desktopHintBar.textContent =
      `${fwd}${left}${back}${right} Move · ${run} Run · ${jump} Jump · ${interact} Interact${mapHint}${devHint} · ${pause} Menu`;
  }

  setFreeCamBanner(active: boolean): void {
    if (active) {
      this.desktopHintBar.textContent =
        "DEV FREE CAM [P Exit] · WASD Fly · Space/E Up · Ctrl/Q Down · Shift Fast · Scroll Speed";
      if (this.isDev && this.debugOverlay) {
        this.debugOverlay.classList.remove("is-hidden");
      }
    } else if (this.currentSettings) {
      this.refreshControlHints(this.currentSettings.keyBindings);
    }
  }

  setMode(mode: GameMode, isTouchDevice: boolean): void {
    this.lastMode = mode;
    this.loadingScreen.classList.toggle("is-hidden", mode !== "loading" && mode !== "unsupported");
    this.titleScreen.classList.toggle("is-hidden", mode !== "title");
    this.hudTop.classList.toggle(
      "is-hidden",
      mode !== "playing" && mode !== "paused" && mode !== "dialogue",
    );
    this.objectiveCard.classList.toggle("is-hidden", this.worldMode !== "willowbrook");
    this.skywayPillsWrap.classList.toggle("is-hidden", this.worldMode !== "skyway");
    this.desktopHintBar.classList.toggle("is-hidden", mode !== "playing" || isTouchDevice);
    this.touchControls.classList.toggle("is-hidden", mode !== "playing" || !isTouchDevice);
    this.orientationPill.classList.toggle(
      "is-hidden",
      mode !== "playing" || !isTouchDevice || this.orientationDismissed,
    );

    if (mode !== "playing") {
      this.interactPromptEl.classList.add("is-hidden");
      this.lockPill.classList.add("is-hidden");
      this.touchInteractBtn.classList.add("is-hidden");
    }

    if (mode !== "dialogue") {
      this.dialogueBar.classList.add("is-hidden");
    }

    if (mode === "paused") {
      this.settingsOpenedFromTitle = false;
      this.pauseResumeBtn.textContent = "Resume";
      this.pauseSecondaryBtn.classList.remove("is-hidden");
      this.pauseTitleBtn.classList.remove("is-hidden");
      if (!this.pauseDialog.open) {
        this.switchSettingsTab(this.activeSettingsTab);
        this.pauseDialog.showModal();
        this.pauseDialog.scrollTop = 0;
      }
    } else if (this.pauseDialog.open && !this.settingsOpenedFromTitle) {
      this.cancelRebindCapture();
      this.pauseDialog.close();
    }

    if (mode !== "inspect" && this.lanternDialog.open) {
      this.lanternDialog.close();
    }
    if (mode !== "map" && this.mapDialog.open) {
      this.mapDialog.close();
    }
    if (mode !== "completed" && this.victoryDialog.open) {
      this.victoryDialog.close();
    }
  }

  setPointerLockActive(locked: boolean, canShowHint: boolean): void {
    if (!canShowHint || this.lastMode !== "playing") {
      this.lockPill.classList.add("is-hidden");
      return;
    }
    this.lockPill.classList.remove("is-hidden");
    this.lockPill.textContent = locked
      ? "Mouse Locked · Press Esc to Pause"
      : "Click view to lock mouse · Drag to orbit";
  }

  setCoins(collected: number, total: number, animate = false): void {
    this.coinText.textContent = `${collected} / ${total}`;
    if (animate) {
      this.coinPill.classList.remove("is-pop");
      void this.coinPill.offsetWidth;
      this.coinPill.classList.add("is-pop");
    }
  }

  setInteractionPrompt(prompt: InteractionPrompt | null, usingTouch: boolean): void {
    if (!prompt) {
      this.interactPromptEl.classList.add("is-hidden");
      this.touchInteractBtn.classList.add("is-hidden");
      return;
    }
    this.q("#lumora-interact-key").textContent =
      usingTouch && prompt.kind !== "boundary" ? "TAP" : prompt.actionHint;
    this.q("#lumora-interact-label").textContent = prompt.label;
    this.interactPromptEl.classList.remove("is-hidden");

    const canTapAction = prompt.kind !== "boundary" && prompt.kind !== "climb";
    if (usingTouch && canTapAction) {
      const labelMap: Partial<Record<InteractionPrompt["kind"], string>> = {
        glimmer: "INSPECT",
        lantern: "EXAMINE",
        lumi: "TALK",
        rowan: "TALK",
        map: "MAP",
        checkpoint: "SAVE",
        portal: "ENTER",
      };
      this.touchInteractBtn.textContent = labelMap[prompt.kind] ?? "ACT";
      this.touchInteractBtn.classList.remove("is-hidden");
    } else {
      this.touchInteractBtn.classList.add("is-hidden");
    }
  }

  showToast(message: string, isError = false): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.toggle("is-error", isError);
    this.toastEl.classList.add("is-visible");
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove("is-visible");
      this.toastTimer = null;
    }, isError ? 4200 : 3200);
  }

  showCompletion(summary: CompletionSummary): void {
    this.q("#victory-title").textContent = `${summary.levelName} Cleared!`;
    this.q("#victory-story").textContent = summary.storyComplete;
    this.q("#victory-coins").textContent = `${summary.coinsCollected} / ${summary.totalCoins}`;
    const mins = Math.floor(summary.elapsedSeconds / 60);
    const secs = Math.floor(summary.elapsedSeconds % 60);
    this.q("#victory-time").textContent = `${mins}:${secs.toString().padStart(2, "0")}`;

    const starEls = this.victoryDialog.querySelectorAll(".star-icon");
    starEls.forEach((el, idx) => {
      el.classList.toggle("is-earned", idx < summary.stars);
    });
    if (!this.victoryDialog.open) this.victoryDialog.showModal();
  }

  updateDebug(m: DebugMetrics): void {
    if (!this.debugBody || this.debugOverlay?.classList.contains("is-hidden")) return;
    const loadedMb = (m.loadedBytes / (1024 * 1024)).toFixed(2);
    this.debugBody.innerHTML = `
      <div>Scene: <b>${m.worldMode}</b> | Cam: <b>${m.freeCamActive ? `FREE (${m.freeCamSpeed.toFixed(0)} m/s)` : "3rd-Person"}</b> | Obj: <b>${m.objectiveId}</b></div>
      <div>FPS: <b>${m.fps.toFixed(0)}</b> | Frame: <b>${m.frameTimeMs.toFixed(1)} ms</b> (p50 ${m.p50FrameMs.toFixed(1)} / p95 ${m.p95FrameMs.toFixed(1)})</div>
      <div>Draws: <b>${m.drawCalls}</b> | Tris: <b>${m.triangles.toLocaleString()}</b> | Shadows: <b>${m.activeShadowCasters}</b></div>
      <div>GPU Geo/Tex: <b>${m.geometries} / ${m.textures}</b> | Assets: <b>${loadedMb} MB</b></div>
      <div>Tier: <b>${m.qualityPreset} (${m.resolvedQuality})</b> | DPR: <b>${m.pixelRatio.toFixed(2)}</b></div>
      <div>Post: Bloom <b>${m.bloomEnabled ? "ON" : "OFF"}</b> · DOF <b>${m.dofEnabled ? "ON" : "OFF"}</b> · MB <b>${m.motionBlurEnabled ? "ON" : "OFF"}</b></div>
      <div>LOD Trees 3D/BB: <b>${m.instancedTrees} / ${m.billboardedTrees}</b> | Bldgs 0/1: <b>${m.buildingsLod0} / ${m.buildingsLod1}</b></div>
      <div>LOD Wildlife Near/Far: <b>${m.wildlifeNearLod} / ${m.wildlifeFarLod}</b> | Grass: <b>${m.activeGrassInstances}</b> | Flora: <b>${m.activeFloraInstances}</b></div>
      <div>Particles: <b>${m.activeParticles}</b> | Lock: <b>${m.pointerLocked ? "YES" : "NO"}</b> | CamXYZ: <b>${m.cameraPos.map((v) => v.toFixed(1)).join(", ")}</b></div>
      <div>State: <b>${m.playerState}</b> | Clip: <b>${m.activeClip}</b> (${m.locomotionPlaybackRate.toFixed(2)}x)</div>
      <div>Speed: <b>${m.achievedSpeed.toFixed(2)}</b> / ${m.requestedSpeed.toFixed(2)} m/s | FootY: <b>${m.footGroundOffset.toFixed(3)}m</b></div>
      <div>KiroPos: <b>${m.position.map((v) => v.toFixed(1)).join(", ")}</b> | Cols: <b>${m.colliderCount}</b></div>
    `;
  }

  dispose(): void {
    window.removeEventListener("keydown", this.handleGlobalKeyDown, { capture: true });
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.container.innerHTML = "";
  }
}
