import * as THREE from "three";
import type { PhysicsWorld } from "../engine/PhysicsWorld";
import type { InputSnapshot } from "../types/game";

const MIN_PITCH = -0.26;
const MAX_PITCH = 1.04;
const MIN_DISTANCE = 3.2;
const MAX_DISTANCE = 9.0;
const DEFAULT_DISTANCE = 5.6;

export interface CameraControlSettings {
  sensitivityX: number;
  sensitivityY: number;
  touchSensitivity: number;
  invertY: boolean;
}

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  private yaw = 0;
  private pitch = 0.34;
  private targetYaw = 0;
  private targetPitch = 0.34;
  private targetDistance = DEFAULT_DISTANCE;
  private currentDistance = DEFAULT_DISTANCE;

  private sensitivityX = 1.0;
  private sensitivityY = 0.85;
  private touchSensitivity = 1.0;
  private invertY = false;

  private readonly smoothFocus = new THREE.Vector3();
  private readonly desiredDir = new THREE.Vector3();
  private readonly desiredPos = new THREE.Vector3();
  private initialized = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.15, 240);
  }

  setSettings(settings: CameraControlSettings): void {
    this.sensitivityX = settings.sensitivityX;
    this.sensitivityY = settings.sensitivityY;
    this.touchSensitivity = settings.touchSensitivity;
    this.invertY = settings.invertY;
  }

  getYaw(): number {
    return this.yaw;
  }

  getPitch(): number {
    return this.pitch;
  }

  snapBehind(focus: THREE.Vector3, facingYaw: number): void {
    // Character faces (sin(facingYaw), 0, cos(facingYaw)); place camera behind it.
    this.yaw = facingYaw - Math.PI;
    this.targetYaw = this.yaw;
    this.pitch = 0.34;
    this.targetPitch = 0.34;
    this.currentDistance = this.targetDistance;
    this.smoothFocus.copy(focus);
    this.initialized = true;
    this.applyCameraTransform(focus, this.currentDistance);
  }

  resize(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    // Slightly wider FOV on tall portrait phones so kids see islands and platforms clearly.
    this.camera.fov = aspect < 0.85 ? 64 : 56;
    this.camera.updateProjectionMatrix();
  }

  update(
    dt: number,
    focus: THREE.Vector3,
    input: InputSnapshot,
    physics: PhysicsWorld,
    orbitShowcase = false,
  ): void {
    if (!this.initialized) {
      this.smoothFocus.copy(focus);
      this.initialized = true;
    }

    if (orbitShowcase) {
      this.targetYaw += dt * 0.22;
      this.targetPitch = 0.32;
    } else {
      if (input.lookDeltaX !== 0 || input.lookDeltaY !== 0) {
        let baseScaleX = 0.0044 * this.sensitivityX;
        let baseScaleY = 0.0044 * this.sensitivityY;

        if (input.lookSource === "pointerLock") {
          baseScaleX = 0.0024 * this.sensitivityX;
          baseScaleY = 0.0024 * this.sensitivityY;
        } else if (input.lookSource === "touch") {
          baseScaleX = 0.0052 * this.touchSensitivity;
          baseScaleY = 0.0044 * this.touchSensitivity;
        }

        this.targetYaw -= input.lookDeltaX * baseScaleX;
        const ySign = this.invertY ? -1 : 1;
        this.targetPitch = THREE.MathUtils.clamp(
          this.targetPitch + input.lookDeltaY * baseScaleY * ySign,
          MIN_PITCH,
          MAX_PITCH,
        );
      }

      if (input.zoomDelta !== 0) {
        this.targetDistance = THREE.MathUtils.clamp(
          this.targetDistance + input.zoomDelta,
          MIN_DISTANCE,
          MAX_DISTANCE,
        );
      }
    }

    // Smooth angular damping eliminates mouse/touch micro-jitter while staying responsive
    const rotAlpha = 1 - Math.exp(-28 * dt);
    this.yaw += (this.targetYaw - this.yaw) * rotAlpha;
    this.pitch += (this.targetPitch - this.pitch) * rotAlpha;

    const followAlpha = 1 - Math.exp(-13 * dt);
    this.smoothFocus.lerp(focus, followAlpha);

    // Direction from focus to camera
    const cosPitch = Math.cos(this.pitch);
    this.desiredDir.set(
      Math.sin(this.yaw) * cosPitch,
      Math.sin(this.pitch),
      Math.cos(this.yaw) * cosPitch,
    );

    const safeDist = physics.castCameraRay(this.smoothFocus, this.desiredDir, this.targetDistance);
    const distRate = safeDist < this.currentDistance ? 24 : 7.5;
    this.currentDistance += (safeDist - this.currentDistance) * (1 - Math.exp(-distRate * dt));

    this.applyCameraTransform(this.smoothFocus, this.currentDistance);
  }

  private applyCameraTransform(focus: THREE.Vector3, dist: number): void {
    const cosPitch = Math.cos(this.pitch);
    this.desiredPos.set(
      focus.x + Math.sin(this.yaw) * cosPitch * dist,
      focus.y + Math.sin(this.pitch) * dist,
      focus.z + Math.cos(this.yaw) * cosPitch * dist,
    );
    this.camera.position.copy(this.desiredPos);
    this.camera.lookAt(focus.x, focus.y + 0.14, focus.z);
  }
}
