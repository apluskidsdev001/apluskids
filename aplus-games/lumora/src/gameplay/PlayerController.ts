import * as THREE from "three";
import type { AudioManager } from "../engine/AudioManager";
import type { GroundSample, PhysicsWorld } from "../engine/PhysicsWorld";
import type { ClimbVolumeDefinition, InputSnapshot, KiroClipName } from "../types/game";
import { AnimationController, type LocomotionCalibration } from "./AnimationController";

export type PlayerState =
  | "idle"
  | "walk"
  | "run"
  | "jump"
  | "fall"
  | "land"
  | "crouchIdle"
  | "crouchWalk"
  | "slide"
  | "interact"
  | "victory";

const CAPSULE_RADIUS = 0.28;
const CAPSULE_HALF_HEIGHT = 0.34;
const MODEL_SCALE = 1.26;
/** Rapier character controller skin offset is 0.025m; visual offset plants Kiro's soles flush on terrain. */
const CONTROLLER_SKIN_OFFSET = 0.024;

// Calibrated physical reference speeds measured from Kiro.glb foot-stance kinematics * MODEL_SCALE
const LOCOMOTION_CAL: LocomotionCalibration = {
  walkRefSpeed: 0.92,
  runRefSpeed: 2.42,
  crouchRefSpeed: 0.68,
};

// Responsive, kid-friendly platformer speeds aligned with calibrated gait cadence & Level 1 gaps
const WALK_SPEED = 2.35;
const RUN_SPEED = 4.65;
const CROUCH_SPEED = 1.32;
const SLIDE_SPEED = 5.8;
const GRAVITY = -23.5;
const MAX_FALL_SPEED = -22.0;
const JUMP_VELOCITY = 9.65;
const COYOTE_TIME = 0.14;
const JUMP_BUFFER_TIME = 0.15;
const GROUND_ACCEL = 14.5;
const GROUND_DECEL = 18.5;
const AIR_ACCEL = 9.5;
const TURN_SPEED = 11.0;

export class PlayerController {
  readonly root = new THREE.Group();
  readonly position = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();

  private readonly modelPivot = new THREE.Group();
  private readonly anim: AnimationController;
  private readonly physics: PhysicsWorld;
  private readonly audio: AudioManager;

  // Grounded blob contact shadow (works on all quality tiers including Low)
  private readonly contactShadow: THREE.Mesh;
  private readonly contactShadowMat: THREE.MeshBasicMaterial;
  private readonly contactShadowTex: THREE.CanvasTexture;

  private facingYaw = Math.PI;
  private smoothTurnRate = 0;
  private state: PlayerState = "idle";
  private grounded = true;
  private wasGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private queuedCrouchToggle = false;
  private queuedSlide = false;
  private airTime = 0;
  private landTimer = 0;
  private slideTimer = 0;
  private interactTimer = 0;
  private crouched = false;
  private celebrationLocked = false;
  private fallResetY = -12;
  private spawnPosition = new THREE.Vector3(0, 0.05, 1.5);
  private spawnFacingY = Math.PI;
  private respawnCallback: (() => void) | null = null;
  private nearbyClimbVolume: ClimbVolumeDefinition | null = null;

  // Authoritative achieved post-collision speed & foot grounding state
  private achievedHorizSpeed = 0;
  private requestedHorizSpeed = 0;
  private visualFootOffsetY = -CONTROLLER_SKIN_OFFSET;
  private readonly groundSample: GroundSample = {
    hit: false,
    groundY: 0,
    distance: 0,
    normal: new THREE.Vector3(0, 1, 0),
  };

  // Reusable scratch vectors (zero per-frame allocations)
  private readonly forwardVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly wishDir = new THREE.Vector3();
  private readonly slideDir = new THREE.Vector3();
  private readonly moveDelta = new THREE.Vector3();
  private readonly prevPos = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly shadowQuat = new THREE.Quaternion();
  private readonly upVec = new THREE.Vector3(0, 1, 0);

  constructor(
    characterScene: THREE.Group,
    clips: THREE.AnimationClip[],
    physics: PhysicsWorld,
    audio: AudioManager,
  ) {
    this.physics = physics;
    this.audio = audio;

    this.root.name = "KiroPlayerRoot";
    this.modelPivot.name = "KiroModelPivot";
    characterScene.scale.setScalar(MODEL_SCALE);
    characterScene.position.set(0, 0, 0);
    this.modelPivot.add(characterScene);
    this.root.add(this.modelPivot);

    // Subtle grounded contact shadow (decoupled from root rotation/tilt)
    this.contactShadowTex = this.createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    this.contactShadow.name = "KiroContactShadow";
    this.contactShadow.renderOrder = 1;
    this.root.add(this.contactShadow);

    this.anim = new AnimationController(characterScene, clips);
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      grad.addColorStop(0, "rgba(12, 26, 22, 0.72)");
      grad.addColorStop(0.55, "rgba(12, 26, 22, 0.34)");
      grad.addColorStop(1, "rgba(12, 26, 22, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  getCapsuleParams(): { radius: number; halfHeight: number } {
    return { radius: CAPSULE_RADIUS, halfHeight: CAPSULE_HALF_HEIGHT };
  }

  getValidatedClipCount(): number {
    return this.anim.getValidatedClipCount();
  }

  getMissingClips(): readonly string[] {
    return this.anim.getMissingClips();
  }

  getState(): PlayerState {
    return this.state;
  }

  getActiveClip(): KiroClipName {
    return this.anim.getActiveClip();
  }

  getLocomotionPlaybackRate(): number {
    return this.anim.getPlaybackRate();
  }

  getAchievedSpeed(): number {
    return this.achievedHorizSpeed;
  }

  getRequestedSpeed(): number {
    return this.requestedHorizSpeed;
  }

  getFootGroundOffset(): number {
    return this.visualFootOffsetY;
  }

  getFacingYaw(): number {
    return this.facingYaw;
  }

  isGrounded(): boolean {
    return this.grounded;
  }

  getCoyoteTimer(): number {
    return this.coyoteTimer;
  }

  getNearbyClimbVolume(): ClimbVolumeDefinition | null {
    return this.nearbyClimbVolume;
  }

  onRespawn(cb: () => void): void {
    this.respawnCallback = cb;
  }

  configureSpawn(
    spawnPos: [number, number, number],
    facingY: number,
    fallResetY: number,
    createCapsule: boolean,
  ): void {
    this.spawnPosition.set(spawnPos[0], spawnPos[1], spawnPos[2]);
    this.spawnFacingY = facingY;
    this.fallResetY = fallResetY;
    this.celebrationLocked = false;
    this.crouched = false;
    this.slideTimer = 0;
    this.landTimer = 0;
    this.interactTimer = 0;
    this.coyoteTimer = COYOTE_TIME;
    this.jumpBufferTimer = 0;
    this.queuedCrouchToggle = false;
    this.queuedSlide = false;
    this.airTime = 0;
    this.achievedHorizSpeed = 0;
    this.requestedHorizSpeed = 0;
    this.smoothTurnRate = 0;
    this.visualFootOffsetY = -CONTROLLER_SKIN_OFFSET;
    this.velocity.set(0, 0, 0);
    this.position.copy(this.spawnPosition);
    this.facingYaw = facingY;

    if (createCapsule) {
      this.physics.createPlayerCapsule(this.position, CAPSULE_RADIUS, CAPSULE_HALF_HEIGHT);
    } else {
      this.physics.teleportPlayer(this.position, CAPSULE_RADIUS, CAPSULE_HALF_HEIGHT);
    }
    this.syncVisual(1 / 60);
    this.state = "idle";
    this.anim.play("Idle", { fadeDuration: 0.05, forceRestart: true });
  }

  setCheckpoint(pos: THREE.Vector3, facingY?: number): void {
    this.spawnPosition.copy(pos);
    if (facingY !== undefined) this.spawnFacingY = facingY;
  }

  respawn(): void {
    this.velocity.set(0, 0, 0);
    this.position.copy(this.spawnPosition);
    this.facingYaw = this.spawnFacingY;
    this.crouched = false;
    this.slideTimer = 0;
    this.landTimer = 0;
    this.airTime = 0;
    this.achievedHorizSpeed = 0;
    this.requestedHorizSpeed = 0;
    this.smoothTurnRate = 0;
    this.coyoteTimer = COYOTE_TIME;
    this.jumpBufferTimer = 0;
    this.queuedCrouchToggle = false;
    this.queuedSlide = false;
    this.physics.teleportPlayer(this.position, CAPSULE_RADIUS, CAPSULE_HALF_HEIGHT);
    this.syncVisual(1 / 60);
    this.state = "idle";
    this.anim.play("Idle", { fadeDuration: 0.1, forceRestart: true });
    this.audio.playRespawn();
    this.respawnCallback?.();
  }

  triggerInteractAnimation(): void {
    if (this.celebrationLocked) return;
    this.interactTimer = 0.52;
    this.state = "interact";
    this.anim.play("Interact", {
      loop: THREE.LoopOnce,
      fadeDuration: 0.12,
      timeScale: 2.0,
      forceRestart: true,
    });
  }

  triggerVictory(): void {
    this.celebrationLocked = true;
    this.velocity.set(0, 0, 0);
    this.achievedHorizSpeed = 0;
    this.requestedHorizSpeed = 0;
    this.state = "victory";
    this.anim.play("Victory", {
      loop: THREE.LoopRepeat,
      fadeDuration: 0.2,
      forceRestart: true,
    });
  }

  /** Returns reusable world-space camera focus point at Kiro's chest/shoulder height. */
  getCameraFocusTarget(): THREE.Vector3 {
    const heightOffset = this.crouched || this.slideTimer > 0 ? 0.78 : 1.08;
    this.lookTarget.set(this.position.x, this.position.y + heightOffset, this.position.z);
    return this.lookTarget;
  }

  /**
   * Latches single-frame edge triggers once per render frame so high-refresh displays (0 physics
   * substeps on a frame) never drop inputs and 30 FPS devices (2+ substeps) never double-toggle.
   */
  queueEdgeInputs(input: InputSnapshot): void {
    if (this.celebrationLocked) return;
    if (input.jumpPressed) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    }
    if (input.crouchTogglePressed) {
      this.queuedCrouchToggle = true;
    }
    if (input.slidePressed) {
      this.queuedSlide = true;
    }
  }

  fixedUpdate(
    fixedDt: number,
    input: InputSnapshot,
    cameraYaw: number,
    climbVolumes: ClimbVolumeDefinition[],
  ): void {
    if (this.celebrationLocked) {
      return;
    }

    // Track climbable cliff foundation proximity (non-intrusive for Level 1).
    this.nearbyClimbVolume = null;
    for (let i = 0; i < climbVolumes.length; i++) {
      const vol = climbVolumes[i];
      if (
        Math.abs(this.position.x - vol.position[0]) <= vol.halfExtents[0] + 0.55 &&
        Math.abs(this.position.y - vol.position[1]) <= vol.halfExtents[1] + 0.6 &&
        Math.abs(this.position.z - vol.position[2]) <= vol.halfExtents[2] + 0.55
      ) {
        this.nearbyClimbVolume = vol;
        break;
      }
    }

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - fixedDt);
    }

    if (this.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else if (this.coyoteTimer > 0) {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - fixedDt);
    }

    if (this.landTimer > 0) this.landTimer = Math.max(0, this.landTimer - fixedDt);
    if (this.interactTimer > 0) this.interactTimer = Math.max(0, this.interactTimer - fixedDt);

    // Crouch / Slide foundation (smart slide when sprinting)
    if (this.queuedCrouchToggle) {
      this.queuedCrouchToggle = false;
      if (this.grounded && this.slideTimer <= 0) {
        if (this.achievedHorizSpeed > 3.1 && input.run) {
          this.slideTimer = 0.5;
          this.crouched = false;
          this.slideDir.set(this.velocity.x, 0, this.velocity.z).normalize();
        } else {
          this.crouched = !this.crouched;
        }
      }
    }
    if (this.queuedSlide) {
      this.queuedSlide = false;
      if (this.grounded && this.slideTimer <= 0) {
        if (this.achievedHorizSpeed > 2.4) {
          this.slideTimer = 0.5;
          this.crouched = false;
          this.slideDir.set(this.velocity.x, 0, this.velocity.z).normalize();
        } else {
          this.crouched = !this.crouched;
        }
      }
    }

    // Camera-relative horizontal wish direction
    this.forwardVec.set(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    this.rightVec.set(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    this.wishDir
      .set(0, 0, 0)
      .addScaledVector(this.rightVec, input.moveX)
      .addScaledVector(this.forwardVec, input.moveY);

    const inputMag = Math.min(1, this.wishDir.length());
    if (inputMag > 0.001) {
      this.wishDir.multiplyScalar(1 / this.wishDir.length());
    }

    if (this.slideTimer > 0) {
      this.slideTimer = Math.max(0, this.slideTimer - fixedDt);
      const slideFactor = 0.45 + 0.55 * (this.slideTimer / 0.5);
      this.velocity.x = this.slideDir.x * SLIDE_SPEED * slideFactor;
      this.velocity.z = this.slideDir.z * SLIDE_SPEED * slideFactor;
      this.requestedHorizSpeed = SLIDE_SPEED * slideFactor;
    } else {
      if (input.run && inputMag > 0.1) {
        this.crouched = false;
      }
      const targetSpeed = this.crouched
        ? CROUCH_SPEED
        : input.run
          ? RUN_SPEED
          : WALK_SPEED;
      const targetVx = this.wishDir.x * targetSpeed * inputMag;
      const targetVz = this.wishDir.z * targetSpeed * inputMag;
      this.requestedHorizSpeed = targetSpeed * inputMag;

      const accelerating = inputMag > 0.05;
      const rate = this.grounded ? (accelerating ? GROUND_ACCEL : GROUND_DECEL) : AIR_ACCEL;
      const blend = 1 - Math.exp(-rate * fixedDt);
      this.velocity.x += (targetVx - this.velocity.x) * blend;
      this.velocity.z += (targetVz - this.velocity.z) * blend;
      if (!accelerating && Math.hypot(this.velocity.x, this.velocity.z) < 0.04) {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }
    }

    // Jump execution (with coyote time + jump buffer)
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      this.crouched = false;
      this.velocity.y = JUMP_VELOCITY;
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.slideTimer = 0;
      this.landTimer = 0;
      this.airTime = 0;
      this.audio.playJump();
    }

    // Variable jump height for gentle kid-friendly short hops
    if (!input.jumpHeld && this.velocity.y > 4.2) {
      this.velocity.y += GRAVITY * 1.15 * fixedDt;
    }

    // Gravity
    if (this.grounded && this.velocity.y <= 0) {
      this.velocity.y = -1.8; // Keeps capsule softly seated on ramps & curved bridges
    } else {
      this.velocity.y = Math.max(MAX_FALL_SPEED, this.velocity.y + GRAVITY * fixedDt);
    }

    // Measure authoritative position BEFORE and AFTER Rapier collision resolution!
    this.prevPos.copy(this.position);
    this.moveDelta.set(
      this.velocity.x * fixedDt,
      this.velocity.y * fixedDt,
      this.velocity.z * fixedDt,
    );
    this.wasGrounded = this.grounded;
    this.grounded = this.physics.moveCharacter(
      this.moveDelta,
      CAPSULE_RADIUS,
      CAPSULE_HALF_HEIGHT,
      this.position,
    );

    // Compute ACTUAL achieved world-space horizontal velocity after collision resolution!
    const actualDx = this.position.x - this.prevPos.x;
    const actualDz = this.position.z - this.prevPos.z;
    let instantAchievedSpeed = Math.hypot(actualDx, actualDz) / fixedDt;

    // Prevent walk-in-place skating ONLY once velocity has accelerated (>0.85 m/s) yet collision blocks progress
    const desiredVelMag = Math.hypot(this.velocity.x, this.velocity.z);
    const intendedProgress =
      inputMag > 0.1
        ? (actualDx * this.wishDir.x + actualDz * this.wishDir.z) / fixedDt
        : instantAchievedSpeed;
    const isWallBlocked =
      this.grounded &&
      desiredVelMag > 0.85 &&
      instantAchievedSpeed < desiredVelMag * 0.35 &&
      intendedProgress < 0.3;
    if (isWallBlocked) {
      instantAchievedSpeed = 0;
    }

    // Fast drop when blocked against a wall; smooth rise during natural acceleration
    const speedSmoothRate = instantAchievedSpeed < this.achievedHorizSpeed ? 24.0 : 14.0;
    this.achievedHorizSpeed +=
      (instantAchievedSpeed - this.achievedHorizSpeed) * (1 - Math.exp(-speedSmoothRate * fixedDt));
    if (instantAchievedSpeed < 0.05 && this.achievedHorizSpeed < 0.14) {
      this.achievedHorizSpeed = 0;
    }

    // Damp horizontal velocity component when pushed flat against an obstacle so there's zero energy buildup
    if (isWallBlocked) {
      this.velocity.x = 0;
      this.velocity.z = 0;
    }

    // Natural character rotation toward actual travel (or intended wish direction when turning in place)
    const dirX = instantAchievedSpeed > 0.3 ? actualDx : inputMag > 0.1 ? this.wishDir.x : 0;
    const dirZ = instantAchievedSpeed > 0.3 ? actualDz : inputMag > 0.1 ? this.wishDir.z : 0;
    if (dirX * dirX + dirZ * dirZ > 1e-5) {
      const targetYaw = Math.atan2(dirX, dirZ);
      let deltaAngle = targetYaw - this.facingYaw;
      while (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
      while (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
      const turnStep = deltaAngle * Math.min(1, TURN_SPEED * fixedDt);
      this.facingYaw += turnStep;
      const instantTurnRate = turnStep / fixedDt;
      this.smoothTurnRate += (instantTurnRate - this.smoothTurnRate) * (1 - Math.exp(-10 * fixedDt));
    } else {
      this.smoothTurnRate += (0 - this.smoothTurnRate) * (1 - Math.exp(-10 * fixedDt));
    }

    // Landing detection
    if (this.grounded) {
      if (!this.wasGrounded) {
        if (this.airTime > 0.16) {
          this.landTimer = 0.2;
          this.audio.playLand(Math.min(1, this.airTime / 0.65));
        }
        this.airTime = 0;
      }
      if (this.velocity.y < 0) {
        this.velocity.y = -1.8;
      }
    } else {
      this.airTime += fixedDt;
    }

    // Synchronized footstep SFX tied to actual achieved movement (silent when blocked against walls!)
    if (this.grounded && this.achievedHorizSpeed > 0.45 && this.slideTimer <= 0) {
      this.audio.playFootstep(this.achievedHorizSpeed > WALK_SPEED + 0.7);
    }

    // Fall-out-of-world respawn
    if (this.position.y < this.fallResetY) {
      this.respawn();
      return;
    }

    this.updateAnimationState(fixedDt);
  }

  private updateAnimationState(dt: number): void {
    if (this.celebrationLocked) return;

    if (this.interactTimer > 0 && this.grounded && this.achievedHorizSpeed < 0.75) {
      return;
    }

    if (!this.grounded) {
      if (this.velocity.y > 1.35) {
        this.state = "jump";
        this.anim.play("Jump", {
          loop: THREE.LoopOnce,
          fadeDuration: 0.08,
          timeScale: 1.55,
          startTime: 0.2,
        });
      } else {
        this.state = "fall";
        this.anim.play("Fall", {
          loop: THREE.LoopRepeat,
          fadeDuration: 0.15,
          timeScale: 1.15,
        });
      }
      return;
    }

    if (this.slideTimer > 0) {
      this.state = "slide";
      this.anim.play("Slide", {
        loop: THREE.LoopOnce,
        fadeDuration: 0.1,
        timeScale: 1.45,
      });
      return;
    }

    if (this.landTimer > 0 && this.achievedHorizSpeed < 1.2) {
      this.state = "land";
      this.anim.play("Land", {
        loop: THREE.LoopOnce,
        fadeDuration: 0.07,
        timeScale: 1.75,
      });
      return;
    }

    // Calibrated phase-locked locomotion blend space!
    this.anim.updateLocomotionBlend(dt, this.achievedHorizSpeed, this.crouched, LOCOMOTION_CAL);

    const clip = this.anim.getActiveClip();
    if (clip === "CrouchIdle") this.state = "crouchIdle";
    else if (clip === "CrouchWalk") this.state = "crouchWalk";
    else if (clip === "Run") this.state = "run";
    else if (clip === "Walk") this.state = "walk";
    else this.state = "idle";
  }

  visualUpdate(dt: number): void {
    this.anim.update(dt);
    this.syncVisual(dt);
  }

  private syncVisual(dt: number): void {
    // Sample ground surface under Kiro for flush sneaker contact & dynamic contact shadow
    const sample = this.physics.sampleGround(
      this.position.x,
      this.position.y,
      this.position.z,
      6.0,
      this.groundSample,
    );

    const targetOffsetY =
      this.grounded && sample.hit && sample.distance < 0.22
        ? THREE.MathUtils.clamp(sample.groundY - this.position.y - 0.004, -0.09, 0.04)
        : -CONTROLLER_SKIN_OFFSET;
    const footAlpha = 1 - Math.exp(-24 * dt);
    this.visualFootOffsetY += (targetOffsetY - this.visualFootOffsetY) * footAlpha;

    this.root.position.set(this.position.x, this.position.y, this.position.z);
    this.modelPivot.position.y = this.visualFootOffsetY;
    this.modelPivot.rotation.y = this.facingYaw;

    // Subtle natural lean into sharp running turns
    const leanFactor = THREE.MathUtils.clamp(this.achievedHorizSpeed / RUN_SPEED, 0, 1);
    const targetBank = THREE.MathUtils.clamp(-this.smoothTurnRate * 0.024 * leanFactor, -0.11, 0.11);
    this.modelPivot.rotation.z += (targetBank - this.modelPivot.rotation.z) * (1 - Math.exp(-12 * dt));

    // Update contact shadow directly on the surface below Kiro
    if (sample.hit && sample.distance < 5.5) {
      this.contactShadow.visible = true;
      const heightRatio = THREE.MathUtils.clamp(sample.distance / 4.2, 0, 1);
      const scale = THREE.MathUtils.lerp(0.84, 0.36, heightRatio);
      this.contactShadow.position.set(0, sample.groundY - this.position.y + 0.018, 0);
      this.contactShadow.scale.setScalar(scale);
      this.shadowQuat.setFromUnitVectors(this.upVec, sample.normal);
      this.contactShadow.quaternion.copy(this.shadowQuat);
      this.contactShadowMat.opacity = THREE.MathUtils.lerp(0.46, 0.1, heightRatio);
    } else {
      this.contactShadow.visible = false;
    }
  }

  dispose(): void {
    this.anim.dispose();
    this.contactShadow.geometry.dispose();
    this.contactShadowMat.dispose();
    this.contactShadowTex.dispose();
  }
}
