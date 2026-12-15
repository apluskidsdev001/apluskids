import type {
  DialogueLine,
  JournalEntry,
  KeyBindings,
  Mission01Flags,
  Mission01SaveState,
  MissionObjectiveState,
  ObjectiveStatus,
  TutorialHint,
  Vec3Tuple,
} from "../types/game";
import { formatKeyCodeLabel } from "../engine/SaveManager";

export const M01_ID = "mission_01_a_new_beginning" as const;

export const OBJ_EXPLORE_VILLAGE = "m01_p01_explore_village";
export const OBJ_INSPECT_GLIMMER = "m01_p01_inspect_glimmer";
export const OBJ_FOLLOW_GLIMMERS = "m01_p02_follow_glimmers";
export const OBJ_EXAMINE_LANTERN = "m01_p03_examine_lantern";
export const OBJ_AWAKEN_LUMI = "m01_p04_awaken_lumi";
export const OBJ_RETURN_VILLAGE = "m01_p04_return_village";
export const OBJ_SPEAK_ROWAN = "m01_p05_speak_rowan";
export const OBJ_EXAMINE_MAP = "m01_p06_examine_map";
export const OBJ_ACTIVATE_CHECKPOINT = "m01_p06_activate_checkpoint";

export interface MissionEventResult {
  changed: boolean;
  objectiveUpdated: boolean;
  missionJustCompleted: boolean;
  toast?: string;
}

export const LUMI_AWAKENING_DIALOGUE: DialogueLine[] = [
  {
    speaker: "Kiro",
    portrait: "kiro",
    text: "Hello? Are you lost?",
    lumiAnim: "Hover",
  },
  {
    speaker: "Lumi",
    portrait: "lumi",
    text: "I think so. I can't remember where I belong.",
    lumiAnim: "Talk",
  },
  {
    speaker: "Kiro",
    portrait: "kiro",
    text: "Then we'll find out together.",
    lumiAnim: "Excited",
  },
  {
    speaker: "Lumi",
    portrait: "lumi",
    text: "Wait... one word still glows softly inside the lantern's light... Lumora. Maybe someone in your village knows it?",
    lumiAnim: "Talk",
  },
];

export const ELDER_ROWAN_DIALOGUE: DialogueLine[] = [
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Morning, Kiro! Wait now—what is that gentle blue light hovering right beside your shoulder?",
    rowanAnim: "Wave",
    lumiAnim: "Excited",
  },
  {
    speaker: "Kiro",
    portrait: "kiro",
    text: "This is Lumi! We found this damaged lantern beneath the Ancient Tree in the north woods. Lumi only remembers one word: Lumora.",
    rowanAnim: "Idle",
    lumiAnim: "Hover",
  },
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Set the lantern gently on my table... ah, that carved Guardian Emblem. I have not seen its like in many quiet seasons.",
    rowanAnim: "Interact",
    lumiAnim: "Hover",
  },
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "The old lights have been quiet for years. Perhaps yours is asking for help.",
    rowanAnim: "Talk",
    lumiAnim: "Talk",
  },
  {
    speaker: "Kiro",
    portrait: "kiro",
    text: "Where should we look first?",
    rowanAnim: "Idle",
    lumiAnim: "Hover",
  },
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Study my old regional map here on the porch table. The southwestern river bridge leads out toward the valley beyond—though the last flood washed out its center. And before you go, awaken the Village Square Lightstone so your journey is safely anchored.",
    rowanAnim: "Talk",
    lumiAnim: "Excited",
  },
];

export const ROWAN_EARLY_BARK: DialogueLine[] = [
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Good morning, Kiro! Misty dawn over Willowbrook today. I thought I spotted a strange pale blue glimmer flickering near the northern woodland edge.",
    rowanAnim: "Wave",
  },
];

export const ROWAN_AFTER_DIALOGUE_MAP_REMINDER: DialogueLine[] = [
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Go ahead and examine the old regional map right here on my porch table, Kiro. You'll want to mark the valley roads in your journal.",
    rowanAnim: "Interact",
  },
];

export const ROWAN_AFTER_MAP_CHECKPOINT_REMINDER: DialogueLine[] = [
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Step over to the Village Square Lightstone and awaken it, Kiro. Every true traveler sets a safe anchor before heading toward the damaged river bridge.",
    rowanAnim: "Talk",
  },
];

export const ROWAN_POST_MISSION_BARK: DialogueLine[] = [
  {
    speaker: "Elder Rowan",
    portrait: "rowan",
    text: "Look after Lumi, Kiro. You can open your Regional Map anytime, and visit the damaged river bridge down the southwest lane whenever you're ready to see where the road leads next.",
    rowanAnim: "Wave",
  },
];

export function createDefaultMission01Flags(): Mission01Flags {
  return {
    enteredVillageSquare: false,
    visitedOverlook: false,
    glimmerDiscovered: false,
    glimmerInspected: false,
    part01Complete: false,
    trailLandmark1Reached: false,
    trailObstaclePassed: false,
    clearingEntered: false,
    lanternShellExamined: false,
    lanternPulseTriggered: false,
    lumiAwakened: false,
    lumiCompanionActive: false,
    returnedToVillage: false,
    rowanSpoken: false,
    mapExamined: false,
    journalUnlocked: false,
    officialCheckpointActivated: false,
    mission01Complete: false,
    bridgeVisited: false,
    tutorialDismissed: false,
  };
}

/**
 * Complete, strictly prerequisite-guarded, idempotent Mission 01 State Machine (Parts 01–06).
 * Enforces canonical story order from "Welcome to Willowbrook" through "The Journey Begins".
 */
export class MissionStateMachine {
  private readonly objectives: MissionObjectiveState[];
  private flags: Mission01Flags;
  private activePart = 1;
  private activeLightstoneId = "ls_willowbrook_outskirts";
  private lastValidSpawn: { position: Vec3Tuple; facingY: number };
  private playTimeSeconds = 0;

  constructor(defaultSpawn: { position: Vec3Tuple; facingY: number }, saved?: Mission01SaveState | null) {
    this.objectives = [
      {
        id: OBJ_EXPLORE_VILLAGE,
        title: "Explore Willowbrook",
        detail: "Follow the dawn lane through Willowbrook toward the northern woodland edge.",
        status: "active",
      },
      {
        id: OBJ_INSPECT_GLIMMER,
        title: "Investigate the mysterious light",
        detail: "Approach the pale blue glimmer beyond the last cottage and inspect it.",
        status: "available",
      },
      {
        id: OBJ_FOLLOW_GLIMMERS,
        title: "Follow the blue glimmers",
        detail: "Follow the floating blue glimmers up the woodland trail into the Ancient Tree Clearing.",
        status: "available",
      },
      {
        id: OBJ_EXAMINE_LANTERN,
        title: "Examine the damaged lantern",
        detail: "Inspect the weathered lantern nestled beneath the roots of the Ancient Tree.",
        status: "available",
      },
      {
        id: OBJ_AWAKEN_LUMI,
        title: "Meet the light inside the lantern",
        detail: "Speak with the tiny glowing creature emerging from the lantern.",
        status: "available",
      },
      {
        id: OBJ_RETURN_VILLAGE,
        title: "Return to Willowbrook with Lumi",
        detail: "Follow the woodland trail back down to Willowbrook with Lumi at your side.",
        status: "available",
      },
      {
        id: OBJ_SPEAK_ROWAN,
        title: "Speak with Elder Rowan",
        detail: "Find Elder Rowan by his cottage porch on the west side of the northern village lane.",
        status: "available",
      },
      {
        id: OBJ_EXAMINE_MAP,
        title: "Examine the old regional map",
        detail: "Inspect the unrolled regional map on Elder Rowan's porch table.",
        status: "available",
      },
      {
        id: OBJ_ACTIVATE_CHECKPOINT,
        title: "Activate the Village Lightstone",
        detail: "Awaken the A Plus TV Lightstone in Willowbrook Square to anchor your journey.",
        status: "available",
      },
    ];

    this.flags = createDefaultMission01Flags();
    this.lastValidSpawn = {
      position: [...defaultSpawn.position] as Vec3Tuple,
      facingY: defaultSpawn.facingY,
    };

    if (saved) {
      this.hydrateFromSave(saved);
    }
    this.reconcileObjectivesAndPart();
  }

  private hydrateFromSave(saved: Mission01SaveState): void {
    this.activeLightstoneId = saved.activeLightstoneId;
    this.playTimeSeconds = saved.playTimeSeconds;
    this.lastValidSpawn = {
      position: [...saved.lastValidSpawn.position] as Vec3Tuple,
      facingY: saved.lastValidSpawn.facingY,
    };
    this.flags = {
      ...createDefaultMission01Flags(),
      ...saved.flags,
    };
    this.enforceCausalFlagIntegrity();
  }

  private enforceCausalFlagIntegrity(): void {
    const f = this.flags;
    if (f.mission01Complete) f.officialCheckpointActivated = true;
    if (f.officialCheckpointActivated) f.mapExamined = true;
    if (f.mapExamined) {
      f.journalUnlocked = true;
      f.rowanSpoken = true;
    }
    if (f.rowanSpoken) f.returnedToVillage = true;
    if (f.returnedToVillage) f.lumiAwakened = true;
    if (f.lumiAwakened) {
      f.lumiCompanionActive = true;
      f.lanternPulseTriggered = true;
    }
    if (f.lanternPulseTriggered) f.lanternShellExamined = true;
    if (f.lanternShellExamined) f.clearingEntered = true;
    if (f.clearingEntered) f.glimmerInspected = true;
    if (f.glimmerInspected) {
      f.glimmerDiscovered = true;
      f.part01Complete = true;
    }
  }

  private reconcileObjectivesAndPart(): void {
    const f = this.flags;
    const set = (id: string, status: ObjectiveStatus) => {
      const o = this.objectives.find((item) => item.id === id);
      if (o) o.status = status;
    };

    for (const o of this.objectives) o.status = "available";

    if (!f.glimmerDiscovered) {
      set(OBJ_EXPLORE_VILLAGE, "active");
      this.activePart = 1;
      return;
    }
    set(OBJ_EXPLORE_VILLAGE, "complete");

    if (!f.glimmerInspected) {
      set(OBJ_INSPECT_GLIMMER, "active");
      this.activePart = 1;
      return;
    }
    set(OBJ_INSPECT_GLIMMER, "complete");

    if (!f.clearingEntered) {
      set(OBJ_FOLLOW_GLIMMERS, "active");
      this.activePart = 2;
      return;
    }
    set(OBJ_FOLLOW_GLIMMERS, "complete");

    if (!f.lanternPulseTriggered) {
      set(OBJ_EXAMINE_LANTERN, "active");
      this.activePart = 3;
      return;
    }
    set(OBJ_EXAMINE_LANTERN, "complete");

    if (!f.lumiAwakened) {
      set(OBJ_AWAKEN_LUMI, "active");
      this.activePart = 4;
      return;
    }
    set(OBJ_AWAKEN_LUMI, "complete");

    if (!f.returnedToVillage) {
      set(OBJ_RETURN_VILLAGE, "active");
      this.activePart = 4;
      return;
    }
    set(OBJ_RETURN_VILLAGE, "complete");

    if (!f.rowanSpoken) {
      set(OBJ_SPEAK_ROWAN, "active");
      this.activePart = 5;
      return;
    }
    set(OBJ_SPEAK_ROWAN, "complete");

    if (!f.mapExamined) {
      set(OBJ_EXAMINE_MAP, "active");
      this.activePart = 6;
      return;
    }
    set(OBJ_EXAMINE_MAP, "complete");

    if (!f.officialCheckpointActivated) {
      set(OBJ_ACTIVATE_CHECKPOINT, "active");
      this.activePart = 6;
      return;
    }
    set(OBJ_ACTIVATE_CHECKPOINT, "complete");
    this.activePart = 6;
  }

  private noop(): MissionEventResult {
    return { changed: false, objectiveUpdated: false, missionJustCompleted: false };
  }

  addPlayTime(dt: number): void {
    if (dt > 0 && dt < 1) {
      this.playTimeSeconds += dt;
    }
  }

  getActivePart(): number {
    return this.activePart;
  }

  getFlags(): Mission01Flags {
    return { ...this.flags };
  }

  getObjectives(): MissionObjectiveState[] {
    return this.objectives.map((o) => ({ ...o }));
  }

  getActiveObjective(): MissionObjectiveState {
    if (this.flags.mission01Complete) {
      return {
        id: "m01_free_explore",
        title: "Mission 01 Complete · Explore Willowbrook",
        detail: "Visit the damaged southwestern river bridge or explore Willowbrook with Lumi.",
        status: "complete",
      };
    }
    const active = this.objectives.find((o) => o.status === "active");
    if (active) return { ...active };
    return { ...this.objectives[this.objectives.length - 1] };
  }

  getActiveLightstoneId(): string {
    return this.activeLightstoneId;
  }

  getLastValidSpawn(): { position: Vec3Tuple; facingY: number } {
    return {
      position: [...this.lastValidSpawn.position] as Vec3Tuple,
      facingY: this.lastValidSpawn.facingY,
    };
  }

  updateLastValidSpawn(position: Vec3Tuple, facingY: number, lightstoneId?: string): void {
    this.lastValidSpawn = {
      position: [position[0], position[1], position[2]],
      facingY,
    };
    if (lightstoneId) {
      this.activeLightstoneId = lightstoneId;
    }
  }

  // --- Part 01 Events ---
  markEnteredVillageSquare(): MissionEventResult {
    if (this.flags.enteredVillageSquare) return this.noop();
    this.flags.enteredVillageSquare = true;
    return { changed: true, objectiveUpdated: false, missionJustCompleted: false };
  }

  markVisitedOverlook(): MissionEventResult {
    if (this.flags.visitedOverlook) return this.noop();
    this.flags.visitedOverlook = true;
    return {
      changed: true,
      objectiveUpdated: false,
      missionJustCompleted: false,
      toast: "Eastern Meadow Overlook discovered",
    };
  }

  markGlimmerDiscovered(): MissionEventResult {
    if (this.flags.glimmerDiscovered) return this.noop();
    this.flags.glimmerDiscovered = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "A strange blue glimmer flickers at the woodland edge...",
    };
  }

  tryInspectFirstGlimmer(inRange: boolean): MissionEventResult {
    if (!inRange || !this.flags.glimmerDiscovered) return this.noop();
    if (this.flags.glimmerInspected) {
      return {
        changed: false,
        objectiveUpdated: false,
        missionJustCompleted: false,
        toast: "The guiding blue trail winds northward into the woods.",
      };
    }
    this.flags.glimmerInspected = true;
    this.flags.part01Complete = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "The woodland trail opens ahead — follow the blue glimmers!",
    };
  }

  // --- Part 02 Events ---
  markTrailLandmark1(): MissionEventResult {
    if (!this.flags.glimmerInspected || this.flags.trailLandmark1Reached) return this.noop();
    this.flags.trailLandmark1Reached = true;
    return {
      changed: true,
      objectiveUpdated: false,
      missionJustCompleted: false,
      toast: "The blue light drifts deeper across the woodland creek...",
    };
  }

  markTrailObstaclePassed(): MissionEventResult {
    if (!this.flags.glimmerInspected || this.flags.trailObstaclePassed) return this.noop();
    this.flags.trailObstaclePassed = true;
    return { changed: true, objectiveUpdated: false, missionJustCompleted: false };
  }

  markClearingEntered(): MissionEventResult {
    if (!this.flags.glimmerInspected || this.flags.clearingEntered) return this.noop();
    this.flags.clearingEntered = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "You found a quiet clearing beneath a towering Ancient Tree...",
    };
  }

  // --- Part 03 Events (Strict 2-step lantern examination) ---
  canInspectLantern(): boolean {
    return this.flags.clearingEntered && !this.flags.lumiAwakened;
  }

  tryExamineLanternShell(): MissionEventResult {
    if (!this.flags.clearingEntered) return this.noop();
    if (this.flags.lanternShellExamined) return this.noop();
    this.flags.lanternShellExamined = true;
    return {
      changed: true,
      objectiveUpdated: false,
      missionJustCompleted: false,
      toast: "An ancient Guardian Emblem is etched into the tarnished brass shell.",
    };
  }

  tryTouchLanternCrystal(): MissionEventResult {
    if (!this.flags.clearingEntered || !this.flags.lanternShellExamined) return this.noop();
    if (this.flags.lanternPulseTriggered) return this.noop();
    this.flags.lanternPulseTriggered = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "A warm turquoise pulse ripples through the clearing!",
    };
  }

  // --- Part 04 Events (Lumi Awakening & Return to Village) ---
  canAwakenLumi(): boolean {
    return this.flags.lanternPulseTriggered && !this.flags.lumiAwakened;
  }

  completeLumiAwakening(): MissionEventResult {
    if (!this.flags.lanternPulseTriggered) return this.noop();
    if (this.flags.lumiAwakened) return this.noop();
    this.flags.lumiAwakened = true;
    this.flags.lumiCompanionActive = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "Lumi joined you as your companion! Return to Willowbrook.",
    };
  }

  markReturnedToVillage(): MissionEventResult {
    if (!this.flags.lumiAwakened || this.flags.returnedToVillage) return this.noop();
    this.flags.returnedToVillage = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "Elder Rowan is waiting by his cottage porch!",
    };
  }

  // --- Part 05 Events (Elder Rowan Conversation) ---
  canCompleteRowanStory(): boolean {
    return this.flags.lumiAwakened && !this.flags.rowanSpoken;
  }

  completeRowanConversation(): MissionEventResult {
    if (!this.flags.lumiAwakened) return this.noop();
    if (this.flags.rowanSpoken) return this.noop();
    this.flags.returnedToVillage = true;
    this.flags.rowanSpoken = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "Examine the old regional map on Elder Rowan's porch table.",
    };
  }

  // --- Part 06 Events (Regional Map, Journal, Official Village Lightstone & Bridge Vista) ---
  canExamineMap(): boolean {
    return this.flags.rowanSpoken;
  }

  completeMapExamination(): MissionEventResult {
    if (!this.flags.rowanSpoken) return this.noop();
    if (this.flags.mapExamined) return this.noop();
    this.flags.mapExamined = true;
    this.flags.journalUnlocked = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: false,
      toast: "Regional Map & Adventure Journal unlocked! Awaken the Village Square Lightstone.",
    };
  }

  canActivateOfficialCheckpoint(): boolean {
    return this.flags.mapExamined;
  }

  completeOfficialCheckpointActivation(): MissionEventResult {
    if (!this.flags.mapExamined) return this.noop();
    if (this.flags.officialCheckpointActivated && this.flags.mission01Complete) {
      return {
        changed: false,
        objectiveUpdated: false,
        missionJustCompleted: false,
        toast: "Progress saved at Willowbrook Village Lightstone",
      };
    }
    this.flags.officialCheckpointActivated = true;
    this.flags.mission01Complete = true;
    this.reconcileObjectivesAndPart();
    return {
      changed: true,
      objectiveUpdated: true,
      missionJustCompleted: true,
      toast: "Willowbrook Village Lightstone awakened · Mission 01 Complete!",
    };
  }

  markBridgeVisited(): MissionEventResult {
    if (this.flags.bridgeVisited) return this.noop();
    this.flags.bridgeVisited = true;
    return {
      changed: true,
      objectiveUpdated: false,
      missionJustCompleted: false,
      toast: "Damaged River Bridge spotted — washed out by the floods. Repair awaits in the next mission.",
    };
  }

  setTutorialDismissed(dismissed: boolean): void {
    this.flags.tutorialDismissed = dismissed;
  }

  getJournalEntries(): JournalEntry[] {
    const f = this.flags;
    return [
      {
        id: "j_dawn",
        title: "Dawn in Willowbrook",
        body: "A quiet misty dawn rose over Willowbrook Valley. Beyond the last northern cottage, pale blue glimmers drifted out from the woods.",
        unlocked: true,
      },
      {
        id: "j_trail",
        title: "The Woodland Trail",
        body: "Following the floating blue glimmers led Kiro across the shallow woodland creek and up into a mossy hidden clearing beneath an Ancient Tree.",
        unlocked: f.clearingEntered,
      },
      {
        id: "j_lantern",
        title: "The Forgotten Lantern",
        body: "Nestled in the tree roots lay a cracked brass lantern bearing an ancient Guardian Emblem. Touching its remaining turquoise crystal awakened a warm magical pulse.",
        unlocked: f.lanternPulseTriggered,
      },
      {
        id: "j_lumi",
        title: "A New Companion — Lumi",
        body: "A tiny glowing spirit named Lumi emerged from the lantern. Lumi cannot remember home, save for a single echoing word: Lumora.",
        unlocked: f.lumiAwakened,
      },
      {
        id: "j_rowan",
        title: "Elder Rowan's Counsel",
        body: "Elder Rowan recognized the Guardian Emblem: \"The old lights have been quiet for years. Perhaps yours is asking for help.\"",
        unlocked: f.rowanSpoken,
      },
      {
        id: "j_map",
        title: "The Regional Map & Damaged Bridge",
        body: "Elder Rowan's old map shows the road leading south-west out of Willowbrook across the River Bridge — now broken and uncrossable until repaired in the next chapter.",
        unlocked: f.mapExamined,
      },
      {
        id: "j_lightstone",
        title: "Village Square Lightstone",
        body: "Kiro awakened Willowbrook's central Lightstone, anchoring the start of the journey to restore the forgotten light of Lumora.",
        unlocked: f.officialCheckpointActivated,
      },
    ];
  }

  getActiveTutorialHint(
    bindings: KeyBindings,
    usingTouch: boolean,
    hasMoved: boolean,
    hasLooked: boolean,
    nearInteractable: boolean,
    companionHintsEnabled: boolean,
  ): TutorialHint | null {
    if (this.flags.tutorialDismissed) return null;

    const fwd = formatKeyCodeLabel(bindings.moveForward.primary);
    const left = formatKeyCodeLabel(bindings.moveLeft.primary);
    const back = formatKeyCodeLabel(bindings.moveBackward.primary);
    const right = formatKeyCodeLabel(bindings.moveRight.primary);
    const run = formatKeyCodeLabel(bindings.run.primary);
    const jump = formatKeyCodeLabel(bindings.jump.primary);
    const interact = formatKeyCodeLabel(bindings.interact.primary);

    if (nearInteractable && !this.flags.glimmerInspected) {
      return {
        id: "hint_interact",
        title: "Inspect & Interact",
        body: usingTouch
          ? "Tap the action button on the right to inspect or save."
          : `Press ${interact} when prompted to inspect discoveries or rest at a Lightstone.`,
      };
    }

    const earlyExploration = !this.flags.enteredVillageSquare && !this.flags.glimmerDiscovered;

    if (earlyExploration && !hasMoved) {
      return {
        id: "hint_move",
        title: "Move Through Willowbrook",
        body: usingTouch
          ? "Drag the left thumbstick to walk — push further out to sprint."
          : `Use ${fwd}${left}${back}${right} (or Arrow keys) to walk along the village lane.`,
      };
    }

    if (earlyExploration && !hasLooked) {
      return {
        id: "hint_camera",
        title: "Look Around",
        body: usingTouch
          ? "Swipe anywhere on the right side of the screen to turn the camera."
          : "Click the viewport to lock mouse look (or drag to turn). Press Esc anytime to pause.",
      };
    }

    if (earlyExploration) {
      return {
        id: "hint_sprint_jump",
        title: "Sprint & Jump",
        body: usingTouch
          ? "Tap Jump on the right to hop over low edges, or explore the side meadow overlook."
          : `Hold ${run} to run faster and press ${jump} to jump.`,
      };
    }

    if (companionHintsEnabled && this.flags.lumiAwakened && !this.flags.rowanSpoken) {
      return {
        id: "hint_lumi_rowan",
        title: "Lumi's Whisper",
        body: "Elder Rowan's cottage sits on the west side of the northern village lane, just past the windmill.",
      };
    }

    if (companionHintsEnabled && this.flags.journalUnlocked && !this.flags.officialCheckpointActivated) {
      return {
        id: "hint_map_key",
        title: "Regional Map Unlocked",
        body: usingTouch
          ? "Tap Map in the top bar anytime, then awaken the Village Square Lightstone."
          : "Press M anytime to open your Regional Map & Journal, then awaken the Village Square Lightstone.",
      };
    }

    return null;
  }

  toSaveState(): Mission01SaveState {
    const objMap: Record<string, ObjectiveStatus> = {};
    for (const o of this.objectives) {
      objMap[o.id] = o.status;
    }
    return {
      missionId: M01_ID,
      activePart: this.activePart,
      currentObjectiveId: this.getActiveObjective().id,
      objectives: objMap,
      flags: { ...this.flags },
      activeLightstoneId: this.activeLightstoneId,
      lastValidSpawn: {
        position: [...this.lastValidSpawn.position] as Vec3Tuple,
        facingY: this.lastValidSpawn.facingY,
      },
      playTimeSeconds: this.playTimeSeconds,
      updatedAtIso: new Date().toISOString(),
    };
  }
}
