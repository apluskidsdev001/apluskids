import * as THREE from "three";
import type { QualityProfile } from "../engine/QualityManager";
import type { Vec3Tuple } from "../types/game";
import { RIVER_CENTERLINE, getWillowbrookHeight } from "./WillowbrookTerrain";

const MIST_RIBBON_COUNT = 22;
const SMOKE_PUFF_COUNT = 42;
const FIREFLY_COUNT = 84;
const LEAF_COUNT = 64;

/**
 * Real-World Environmental Immersion Layer for Willowbrook Valley (High & Ultra flagship atmosphere):
 * - Animated shimmering Willowbrook Creek & River ribbon (normal-perturbed dawn water, Fresnel sky glare & bank foam)
 * - Drifting translucent volumetric ground-mist ribbons hugging meadow hollows, creek, & Ancient Tree Clearing
 * - Gentle curling morning chimney smoke rising from Willowbrook cottage hearths
 * - Golden-teal dawn fireflies, floating dew/pollen & falling woodland leaves
 */
export class WillowbrookAtmosphereExtras {
  readonly group = new THREE.Group();

  private readonly riverMesh: THREE.Mesh;
  private readonly riverMat: THREE.ShaderMaterial;
  private readonly mistMesh: THREE.InstancedMesh;
  private readonly mistMat: THREE.ShaderMaterial;
  private readonly mistSeeds: { x: number; y: number; z: number; sx: number; sz: number; speed: number; phase: number }[] = [];

  private readonly smokePoints: THREE.Points;
  private readonly smokeMat: THREE.PointsMaterial;
  private readonly smokeOrigins: Vec3Tuple[];
  private readonly smokeSeeds: Float32Array;

  private readonly fireflies: THREE.Points;
  private readonly fireflyMat: THREE.PointsMaterial;
  private readonly fireflyBase: Float32Array;

  private readonly leaves: THREE.InstancedMesh;
  private readonly leafSeeds: { x: number; y: number; z: number; speed: number; drift: number; phase: number }[] = [];

  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];

  private activeFireflies = 0;
  private activeLeaves = 0;
  private reducedMotion = false;
  private elapsed = 0;

  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpScale = new THREE.Vector3();

  constructor(chimneyPositions: Vec3Tuple[], sunDir: Vec3Tuple) {
    this.group.name = "WillowbrookRealWorldAtmosphere";
    this.smokeOrigins = chimneyPositions;

    // 1. Animated Willowbrook Creek & River Ribbon (1 draw call)
    const riverGeo = this.buildRiverRibbonGeometry();
    this.riverMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uSunDir: { value: new THREE.Vector3(...sunDir).normalize() },
        uDeepColor: { value: new THREE.Color("#0e2b3e") },
        uShallowColor: { value: new THREE.Color("#22566b") },
        uSkyReflect: { value: new THREE.Color("#4f6894") },
        uSunGlint: { value: new THREE.Color("#ffbf7d") },
        uFogColor: { value: new THREE.Color("#3b4c70") },
        uFogNear: { value: 36.0 },
        uFogFar: { value: 138.0 },
        uRichness: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vec4 mv = viewMatrix * wp;
          vFogDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        uniform vec3 uSkyReflect;
        uniform vec3 uSunGlint;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        uniform float uRichness;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        varying float vFogDepth;

        void main() {
          // Layered flowing stream ripples along river V coordinate
          float flow = vUv.y * 28.0 - uTime * 1.45;
          float r1 = sin(flow + vWorldPos.x * 2.1) * cos(vWorldPos.z * 1.6 - uTime * 0.9);
          float r2 = sin(flow * 1.9 - vWorldPos.x * 3.4 + uTime * 1.2) * 0.5;
          float ripple = (r1 + r2) * 0.5;

          // Distorted water normal for real-look Fresnel & dawn sun glints
          vec3 N = normalize(vec3(ripple * 0.18 * uRichness, 1.0, (r2 - r1) * 0.18 * uRichness));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

          float bankEdge = abs(vUv.x - 0.5) * 2.0; // 0 center .. 1 edge
          vec3 baseCol = mix(uDeepColor, uShallowColor, smoothstep(0.15, 0.85, bankEdge));

          // Sky reflection + soft sunlit water sparkles
          vec3 col = mix(baseCol, uSkyReflect, clamp(fresnel * (0.55 + 0.25 * uRichness), 0.0, 0.78));
          vec3 H = normalize(normalize(uSunDir) + V);
          float spec = pow(max(dot(N, H), 0.0), 64.0) * (0.45 + 0.55 * uRichness);
          col += uSunGlint * spec;

          // Soft white foam along riverbanks & creek ripples
          float foamNoise = smoothstep(0.32, 0.82, sin(vUv.y * 52.0 - uTime * 2.1) * 0.5 + 0.5 + ripple * 0.45);
          float bankFoam = smoothstep(0.68, 0.94, bankEdge) * foamNoise * 0.52;
          col = mix(col, vec3(0.86, 0.93, 0.95), bankFoam);

          float alpha = smoothstep(1.0, 0.82, bankEdge) * mix(0.76, 0.9, 1.0 - bankEdge * 0.35);

          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          col = mix(col, uFogColor, fogFactor);

          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.riverMesh = new THREE.Mesh(riverGeo, this.riverMat);
    this.riverMesh.name = "WillowbrookShimmeringRiver";
    this.riverMesh.renderOrder = 2;
    this.group.add(this.riverMesh);
    this.ownedGeometries.push(riverGeo);
    this.ownedMaterials.push(this.riverMat);

    // 2. Drifting Translucent Ground-Mist Ribbons (1 instanced draw call — rolls gently across dawn meadows & woods)
    const mistGeo = new THREE.PlaneGeometry(1, 1);
    mistGeo.rotateX(-Math.PI / 2);
    this.mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color("#5c7ca4") },
        uOpacity: { value: 0.14 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying float vCamDist;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vCamDist = distance(cameraPosition, wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vCamDist;
        void main() {
          vec2 p = vUv - 0.5;
          float radial = smoothstep(0.5, 0.08, length(p));
          float wisp = 0.65 + 0.35 * sin(vUv.x * 7.0 + uTime * 0.25) * cos(vUv.y * 6.0 - uTime * 0.18);
          float nearFade = smoothstep(2.5, 8.5, vCamDist);
          float farFade = smoothstep(88.0, 48.0, vCamDist);
          float a = radial * wisp * nearFade * farFade * uOpacity;
          if (a < 0.004) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `,
    });
    this.mistMesh = new THREE.InstancedMesh(mistGeo, this.mistMat, MIST_RIBBON_COUNT);
    this.mistMesh.frustumCulled = false;
    this.mistMesh.renderOrder = 3;

    const mistSpots: [number, number, number, number][] = [
      [-6, 18, 12, 9],
      [11, 16, 11, 9],
      [-15, 6, 14, 10],
      [14, 3, 13, 10],
      [19, -9, 12, 9],
      [-14, -18, 13, 10],
      [11, -24, 12, 10],
      [0, -32, 13, 11],
      [-8, -42, 14, 10],
      [6, -48, 13, 10],
      [-2, -52, 14, 10],
      [-12, -55, 13, 11],
      [4, -62, 13, 10],
      [-6, -70, 14, 11],
      [0, -80, 16, 14],
      [-5, -84, 13, 12],
      [6, -83, 13, 12],
      [-22, -20, 15, 11],
      [-22, 4, 15, 12],
      [-22, 23, 16, 13],
      [-16, 26, 13, 10],
      [0, -10, 11, 9],
    ];
    for (let i = 0; i < MIST_RIBBON_COUNT; i++) {
      const [mx, mz, sx, sz] = mistSpots[i % mistSpots.length];
      const y = getWillowbrookHeight(mx, mz) + 0.45 + (i % 3) * 0.22;
      this.mistSeeds.push({
        x: mx,
        y,
        z: mz,
        sx,
        sz,
        speed: 0.22 + (i % 5) * 0.06,
        phase: i * 1.13,
      });
    }
    this.group.add(this.mistMesh);
    this.ownedGeometries.push(mistGeo);
    this.ownedMaterials.push(this.mistMat);

    // 3. Cozy Morning Cottage Chimney Smoke Wisps (1 Points draw call)
    const smokePos = new Float32Array(SMOKE_PUFF_COUNT * 3);
    this.smokeSeeds = new Float32Array(SMOKE_PUFF_COUNT * 2);
    for (let i = 0; i < SMOKE_PUFF_COUNT; i++) {
      this.smokeSeeds[i * 2] = (i % Math.max(1, chimneyPositions.length));
      this.smokeSeeds[i * 2 + 1] = (i / SMOKE_PUFF_COUNT);
      const o = chimneyPositions[i % Math.max(1, chimneyPositions.length)] ?? [0, 5, 0];
      smokePos[i * 3] = o[0];
      smokePos[i * 3 + 1] = o[1];
      smokePos[i * 3 + 2] = o[2];
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(smokePos, 3));
    const smokeTex = this.createSoftRadialTexture("rgba(222,232,238,0.28)", "rgba(210,224,230,0)");
    this.smokeMat = new THREE.PointsMaterial({
      map: smokeTex,
      size: 2.35,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.smokePoints = new THREE.Points(smokeGeo, this.smokeMat);
    this.smokePoints.frustumCulled = false;
    this.group.add(this.smokePoints);
    this.ownedGeometries.push(smokeGeo);
    this.ownedMaterials.push(this.smokeMat);

    // 4. Dawn Meadow & Woodland Fireflies / Sunbeam Pollen Motes (1 Points draw call)
    const ffPos = new Float32Array(FIREFLY_COUNT * 3);
    this.fireflyBase = new Float32Array(FIREFLY_COUNT * 3);
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const fx = Math.sin(i * 19.31 + 0.7) * 43758.5453;
      const rx = fx - Math.floor(fx);
      const fz = Math.sin(i * 71.17 + 2.3) * 43758.5453;
      const rz = fz - Math.floor(fz);
      const x = (rx - 0.5) * 48;
      const z = -88 + rz * 116;
      const y = Math.max(0.4, getWillowbrookHeight(x, z)) + 0.75 + (i % 6) * 0.45;
      this.fireflyBase[i * 3] = x;
      this.fireflyBase[i * 3 + 1] = y;
      this.fireflyBase[i * 3 + 2] = z;
      ffPos[i * 3] = x;
      ffPos[i * 3 + 1] = y;
      ffPos[i * 3 + 2] = z;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute("position", new THREE.BufferAttribute(ffPos, 3));
    const ffTex = this.createSoftRadialTexture("rgba(255,244,192,0.95)", "rgba(130,235,245,0)");
    this.fireflyMat = new THREE.PointsMaterial({
      map: ffTex,
      color: "#fff0bf",
      size: 0.24,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflies = new THREE.Points(ffGeo, this.fireflyMat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
    this.ownedGeometries.push(ffGeo);
    this.ownedMaterials.push(this.fireflyMat);

    // 5. Gently Falling Dawn Leaves & Petals (1 instanced draw call)
    const leafGeo = new THREE.PlaneGeometry(0.14, 0.08);
    const leafMat = new THREE.MeshStandardMaterial({
      color: "#c8b36b",
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    this.leaves = new THREE.InstancedMesh(leafGeo, leafMat, LEAF_COUNT);
    this.leaves.frustumCulled = false;
    const leafColors = [
      new THREE.Color("#b4a852"),
      new THREE.Color("#d99a64"),
      new THREE.Color("#7da860"),
      new THREE.Color("#e8b0be"),
    ];
    for (let i = 0; i < LEAF_COUNT; i++) {
      const rx = ((Math.sin(i * 41.2) * 43758.5) % 1 + 1) % 1;
      const rz = ((Math.sin(i * 89.7) * 43758.5) % 1 + 1) % 1;
      const x = (rx - 0.5) * 44;
      const z = -86 + rz * 110;
      const baseH = Math.max(0.5, getWillowbrookHeight(x, z));
      this.leafSeeds.push({
        x,
        y: baseH + 1.5 + (i % 7) * 0.9,
        z,
        speed: 0.38 + (i % 5) * 0.09,
        drift: 0.65 + (i % 4) * 0.22,
        phase: i * 1.47,
      });
      this.leaves.setColorAt(i, leafColors[i % leafColors.length]);
    }
    if (this.leaves.instanceColor) this.leaves.instanceColor.needsUpdate = true;
    this.group.add(this.leaves);
    this.ownedGeometries.push(leafGeo);
    this.ownedMaterials.push(leafMat);
  }

  private buildRiverRibbonGeometry(): THREE.BufferGeometry {
    // Subdivide RIVER_CENTERLINE smoothly into a continuous flowing water ribbon
    const curvePts = RIVER_CENTERLINE.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const curve = new THREE.CatmullRomCurve3(curvePts);
    const steps = 96;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = curve.getPoint(t);
      const tan = curve.getTangent(t);
      const perpX = -tan.z;
      const perpZ = tan.x;
      const pLen = Math.hypot(perpX, perpZ) || 1;
      const nx = perpX / pLen;
      const nz = perpZ / pLen;

      const isBridgeGorge = p.x < -14 && p.z > 8;
      const halfWidth = isBridgeGorge ? 3.55 : 1.95;
      // Water surface floats naturally slightly above riverbed
      const bankH = Math.min(
        getWillowbrookHeight(p.x + nx * (halfWidth + 1.0), p.z + nz * (halfWidth + 1.0)),
        getWillowbrookHeight(p.x - nx * (halfWidth + 1.0), p.z - nz * (halfWidth + 1.0)),
      );
      const centerBed = getWillowbrookHeight(p.x, p.z);
      const waterY = isBridgeGorge
        ? Math.max(centerBed + 0.95, -0.58)
        : Math.min(bankH - 0.16, centerBed + 0.32);

      positions.push(
        p.x - nx * halfWidth,
        waterY,
        p.z - nz * halfWidth,
        p.x + nx * halfWidth,
        waterY,
        p.z + nz * halfWidth,
      );
      uvs.push(0, t, 1, t);

      if (i < steps) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private createSoftRadialTexture(inner: string, outer: string): THREE.CanvasTexture {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    if (ctx) {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, inner);
      g.addColorStop(0.5, inner);
      g.addColorStop(1, outer);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  applyQuality(profile: QualityProfile, fogColor: string, fogNear: number, fogFar: number): void {
    this.reducedMotion = profile.reducedMotion;

    this.riverMat.uniforms.uFogColor.value.set(fogColor);
    this.riverMat.uniforms.uFogNear.value = profile.fogEnabled ? fogNear * profile.fogScale : 9999;
    this.riverMat.uniforms.uFogFar.value = profile.fogEnabled ? fogFar * profile.fogScale : 10000;
    this.riverMat.uniforms.uRichness.value =
      profile.waterQuality === "rich" ? 1.0 : profile.waterQuality === "stylized" ? 0.6 : 0.25;

    this.mistMesh.visible = profile.mistSheetsEnabled;
    this.mistMat.uniforms.uOpacity.value =
      profile.tier === "ultra" ? 0.17 : profile.tier === "high" ? 0.14 : 0.09;

    this.smokePoints.visible = profile.chimneySmokeEnabled;

    this.activeFireflies = Math.min(FIREFLY_COUNT, profile.fireflies);
    this.fireflies.visible = this.activeFireflies > 0;
    this.fireflies.geometry.setDrawRange(0, this.activeFireflies);

    this.activeLeaves = Math.min(LEAF_COUNT, profile.fallingLeaves);
    this.leaves.count = this.activeLeaves;
    this.leaves.visible = this.activeLeaves > 0;
  }

  getActiveParticleCount(): number {
    return (
      this.activeFireflies +
      this.activeLeaves +
      (this.smokePoints.visible ? SMOKE_PUFF_COUNT : 0)
    );
  }

  update(dt: number): void {
    const step = this.reducedMotion ? dt * 0.15 : dt;
    this.elapsed += step;
    this.riverMat.uniforms.uTime.value = this.elapsed;
    this.mistMat.uniforms.uTime.value = this.elapsed;

    // 1. Gently drift translucent dawn ground mist ribbons
    if (this.mistMesh.visible) {
      for (let i = 0; i < MIST_RIBBON_COUNT; i++) {
        const m = this.mistSeeds[i];
        const driftX = Math.sin(this.elapsed * m.speed + m.phase) * 2.2;
        const driftZ = Math.cos(this.elapsed * m.speed * 0.75 + m.phase) * 1.4;
        this.tmpPos.set(m.x + driftX, m.y + Math.sin(this.elapsed * 0.4 + m.phase) * 0.12, m.z + driftZ);
        this.tmpQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, m.phase + this.elapsed * 0.03);
        this.tmpScale.set(m.sx, 1, m.sz);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.mistMesh.setMatrixAt(i, this.tmpMat);
      }
      this.mistMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Curling cottage hearth smoke wisps
    if (this.smokePoints.visible && this.smokeOrigins.length > 0) {
      const posAttr = this.smokePoints.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < SMOKE_PUFF_COUNT; i++) {
        const originIdx = Math.floor(this.smokeSeeds[i * 2]) % this.smokeOrigins.length;
        const origin = this.smokeOrigins[originIdx];
        const cycle = (this.smokeSeeds[i * 2 + 1] + this.elapsed * 0.1) % 1;
        const x = origin[0] + Math.sin(cycle * 4.2 + i) * (0.22 + cycle * 0.72) + cycle * 1.15;
        const y = origin[1] + cycle * 4.6;
        const z = origin[2] + Math.cos(cycle * 3.4 + i) * (0.18 + cycle * 0.55) - cycle * 0.4;
        posAttr.setXYZ(i, x, y, z);
      }
      posAttr.needsUpdate = true;
    }

    // 3. Floating golden-teal dawn fireflies
    if (this.fireflies.visible) {
      const posAttr = this.fireflies.geometry.getAttribute("position") as THREE.BufferAttribute;
      for (let i = 0; i < this.activeFireflies; i++) {
        const bx = this.fireflyBase[i * 3];
        const by = this.fireflyBase[i * 3 + 1];
        const bz = this.fireflyBase[i * 3 + 2];
        posAttr.setXYZ(
          i,
          bx + Math.sin(this.elapsed * 0.65 + i * 0.9) * 0.95,
          by + Math.sin(this.elapsed * 1.15 + i * 1.3) * 0.32,
          bz + Math.cos(this.elapsed * 0.58 + i * 0.7) * 0.85,
        );
      }
      posAttr.needsUpdate = true;
      this.fireflyMat.opacity = 0.58 + Math.sin(this.elapsed * 2.2) * 0.18;
    }

    // 4. Falling dawn petals & woodland leaves
    if (this.leaves.visible) {
      for (let i = 0; i < this.activeLeaves; i++) {
        const l = this.leafSeeds[i];
        const fallH = 5.6;
        const t = ((this.elapsed * l.speed + l.phase) % fallH) / fallH;
        const x = l.x + Math.sin(this.elapsed * 1.2 + l.phase) * l.drift;
        const z = l.z + Math.cos(this.elapsed * 0.95 + l.phase) * l.drift * 0.8;
        const y = l.y + (1 - t) * fallH - 1.5;
        this.tmpPos.set(x, y, z);
        this.tmpEuler.set(
          this.elapsed * 1.8 + l.phase,
          this.elapsed * 1.3 + l.phase,
          Math.sin(this.elapsed * 2.1 + l.phase) * 0.8,
        );
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpScale.setScalar(0.85 + (i % 3) * 0.2);
        this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
        this.leaves.setMatrixAt(i, this.tmpMat);
      }
      this.leaves.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.smokeMat.map?.dispose();
    this.fireflyMat.map?.dispose();
    for (const g of this.ownedGeometries) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
  }
}
