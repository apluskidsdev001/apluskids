import * as THREE from "three";
import type { QualityProfile } from "../engine/QualityManager";
import type { LevelDefinition } from "../types/game";

interface CloudData {
  baseX: number;
  baseY: number;
  baseZ: number;
  speed: number;
  scale: number;
  rotY: number;
}

interface SunbeamPlacement {
  position: [number, number, number];
  scale: [number, number, number];
  phase: number;
}

export class SkyAndAtmosphere {
  readonly group = new THREE.Group();
  readonly sunLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly rimLight: THREE.DirectionalLight;
  readonly characterFillLight: THREE.DirectionalLight;

  private readonly skyMesh: THREE.Mesh;
  private readonly skyMaterial: THREE.ShaderMaterial;
  private readonly cloudMesh: THREE.InstancedMesh;
  private readonly cloudData: CloudData[] = [];
  private readonly sunbeamMeshes: THREE.Mesh[] = [];
  private readonly sunbeamGeo: THREE.CylinderGeometry;
  private readonly sunbeamMat: THREE.ShaderMaterial;
  private readonly maxClouds = 20;
  private activeCloudCount = 14;
  private sunOffset = new THREE.Vector3(24, 34, -20);
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private readonly tmpMat = new THREE.Matrix4();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3();
  private elapsed = 0;
  private mood: "skyway" | "dawn";
  private reducedMotion = false;

  constructor(
    scene: THREE.Scene,
    skyConfig: LevelDefinition["sky"],
    mood: "skyway" | "dawn" = "skyway",
  ) {
    this.mood = mood;
    this.group.name = "SkyAndAtmosphere";

    // Stylized fantasy sky dome with warm golden sunlight scattering & soft cloud haze
    const sunDir = new THREE.Vector3(...skyConfig.sunDirection).normalize();
    this.sunOffset.copy(sunDir).multiplyScalar(36);

    const skyGeo = new THREE.SphereGeometry(118, 28, 18);
    this.skyMaterial = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uZenith: { value: new THREE.Color(skyConfig.zenithColor) },
        uHorizon: { value: new THREE.Color(skyConfig.horizonColor) },
        uBottom: { value: new THREE.Color(skyConfig.bottomColor) },
        uSunDir: { value: sunDir.clone() },
        uSunColor: { value: new THREE.Color(mood === "dawn" ? "#ffd29d" : "#fff0be") },
        uHorizonTint: { value: new THREE.Color(mood === "dawn" ? "#c9a88c" : "#bfd6b8") },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = normalize(position);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uHorizon;
        uniform vec3 uBottom;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uHorizonTint;
        uniform float uTime;
        varying vec3 vWorldDir;
        void main() {
          vec3 dir = normalize(vWorldDir);
          float h = dir.y;
          vec3 col = h >= 0.0
            ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.56))
            : mix(uHorizon, uBottom, pow(clamp(-h * 1.45, 0.0, 1.0), 0.72));

          // Soft atmospheric horizon mist band (dawn warmth vs sunlit skyway)
          float horizonBand = exp(-abs(h - 0.02) * 7.5);
          col = mix(col, uHorizonTint, horizonBand * 0.24);

          // Warm atmospheric Mie scattering halo around the sun
          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 7.0) * 0.18;
          col += vec3(0.95, 0.78, 0.52) * pow(sunDot, 38.0) * 0.26;
          col += vec3(1.12, 0.98, 0.80) * smoothstep(0.996, 0.999, sunDot) * 0.72;

          // Subtle wispy high-altitude painted cirrus bands
          float wisp = sin(dir.x * 7.5 + uTime * 0.04) * cos(dir.z * 5.2 - uTime * 0.03);
          float wispMask = smoothstep(0.18, 0.65, h) * smoothstep(0.92, 0.45, h) * smoothstep(0.28, 0.88, wisp);
          col = mix(col, uHorizonTint * 0.92, wispMask * 0.15);

          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
    this.skyMesh.frustumCulled = false;
    this.skyMesh.renderOrder = -100;
    this.group.add(this.skyMesh);

    // Balanced sky + ground hemisphere lighting (moody misty dawn vs bright skyway)
    this.hemiLight = new THREE.HemisphereLight(
      mood === "dawn" ? "#98c2d6" : "#c6eeff",
      mood === "dawn" ? "#455e47" : "#7b985f",
      mood === "dawn" ? 1.12 : 1.12,
    );
    this.group.add(this.hemiLight);

    // Warm golden directional sunlight with tight player-following shadow frustum
    this.sunLight = new THREE.DirectionalLight(
      mood === "dawn" ? "#ffdba8" : "#fff1cc",
      mood === "dawn" ? 2.02 : 2.25,
    );
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 6;
    this.sunLight.shadow.camera.far = 88;
    const d = 17;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.028;
    this.group.add(this.sunLight);
    this.group.add(this.sunLight.target);

    // Cool sky rim light for crisp silhouette separation
    this.rimLight = new THREE.DirectionalLight(
      mood === "dawn" ? "#72b8d4" : "#80d8ff",
      mood === "dawn" ? 0.52 : 0.58,
    );
    this.rimLight.position.set(-22, 16, 18);
    this.group.add(this.rimLight);

    // Subtle warm bounce fill from below/front so Kiro stays clearly readable inside tree shadows
    this.characterFillLight = new THREE.DirectionalLight(
      mood === "dawn" ? "#ffd9b5" : "#ffe8c8",
      mood === "dawn" ? 0.46 : 0.36,
    );
    this.characterFillLight.position.set(10, 6, 20);
    this.group.add(this.characterFillLight);

    // Instanced stylized fluffy painted clouds (1 draw call!)
    const cloudGeo = this.createCloudGeometry();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: mood === "dawn" ? "#cfdbe0" : "#ffffff",
      emissive: mood === "dawn" ? "#8ca8b5" : "#d8f0ff",
      emissiveIntensity: mood === "dawn" ? 0.18 : 0.14,
      roughness: 0.94,
      metalness: 0,
      flatShading: true,
    });
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, cloudMat, this.maxClouds);
    this.cloudMesh.castShadow = false;
    this.cloudMesh.receiveShadow = false;
    this.cloudMesh.frustumCulled = false;

    const presets: [number, number, number, number, number][] =
      mood === "dawn"
        ? [
            [-36, 24, -18, 3.2, 0.24],
            [38, 26, -24, 3.5, 0.2],
            [-44, 28, -48, 4.0, 0.22],
            [42, 29, -54, 3.6, 0.26],
            [-22, 32, -76, 4.4, 0.18],
            [24, 30, -82, 4.0, 0.2],
            [-50, 22, -32, 3.4, 0.22],
            [48, 23, -36, 3.5, 0.19],
            [0, 34, -92, 4.6, 0.16],
            [-32, 25, 16, 3.3, 0.22],
            [30, 24, 18, 3.2, 0.24],
            [-18, 27, 28, 3.6, 0.2],
            [22, 26, 32, 3.4, 0.21],
            [-12, 29, -42, 3.2, 0.25],
            [16, 27, -28, 3.0, 0.23],
            [-46, 28, -68, 3.9, 0.18],
            [46, 28, -72, 3.7, 0.2],
            [0, 26, -24, 3.4, 0.19],
            [-20, 31, -60, 3.5, 0.21],
            [18, 30, -56, 3.3, 0.22],
          ]
        : [
            [-32, 12, -10, 2.4, 0.45],
            [34, 15, -18, 2.7, 0.35],
            [-40, 17, -42, 3.1, 0.38],
            [38, 19, -46, 2.5, 0.48],
            [-18, 22, -74, 3.5, 0.3],
            [22, 20, -80, 3.2, 0.34],
            [-48, 8, -28, 2.3, 0.42],
            [46, 9, -32, 2.6, 0.32],
            [0, 25, -94, 3.8, 0.25],
            [-28, -8, -24, 2.8, 0.36],
            [28, -7, -38, 2.9, 0.4],
            [-20, -9, -56, 3.2, 0.3],
            [26, -6, -64, 2.7, 0.33],
            [-14, 16, 14, 2.4, 0.44],
            [18, 14, 16, 2.2, 0.38],
            [-44, 15, -66, 3.1, 0.28],
            [44, 16, -70, 2.9, 0.36],
            [0, -12, -32, 3.6, 0.26],
            [-12, 19, -48, 2.6, 0.31],
            [14, 18, -32, 2.4, 0.39],
          ];
    for (let i = 0; i < this.maxClouds; i++) {
      const [x, y, z, scale, speed] = presets[i % presets.length];
      this.cloudData.push({
        baseX: x,
        baseY: y,
        baseZ: z,
        scale,
        speed,
        rotY: (i * 1.17) % (Math.PI * 2),
      });
    }
    this.group.add(this.cloudMesh);

    // Lightweight stylized diagonal volumetric sunbeams (soft additive light cones)
    this.sunbeamGeo = new THREE.CylinderGeometry(0.55, 2.45, 16, 12, 1, true);
    this.sunbeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color("#ffe799") },
        uOpacity: { value: 0.045 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          float vertFade = smoothstep(0.0, 0.32, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
          float edgeSoft = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.65);
          float shimmer = 0.82 + 0.18 * sin(uTime * 0.7 + vUv.x * 6.2831);
          float alpha = vertFade * edgeSoft * shimmer * uOpacity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });

    const beamSpecs: SunbeamPlacement[] =
      mood === "dawn"
        ? [
            { position: [2.5, 7.5, 18.0], scale: [1.3, 1.1, 1.3], phase: 0.0 },
            { position: [-1.5, 8.2, 2.0], scale: [1.4, 1.15, 1.4], phase: 1.3 },
            { position: [14.0, 9.2, -5.0], scale: [1.35, 1.1, 1.35], phase: 2.5 },
            { position: [1.0, 8.0, -14.0], scale: [1.25, 1.05, 1.25], phase: 3.7 },
            { position: [-0.4, 8.5, -28.0], scale: [1.4, 1.1, 1.4], phase: 4.8 },
            { position: [8.0, 8.8, -20.0], scale: [1.15, 1.0, 1.15], phase: 5.9 },
            { position: [0.2, 9.8, -81.5], scale: [1.7, 1.25, 1.7], phase: 6.4 },
            { position: [-21.5, 8.6, 24.8], scale: [1.5, 1.15, 1.5], phase: 7.2 },
          ]
        : [
            { position: [1.6, 5.5, -0.5], scale: [1.15, 1.0, 1.15], phase: 0.0 },
            { position: [-1.4, 5.8, -12.5], scale: [1.2, 1.05, 1.2], phase: 1.3 },
            { position: [0.2, 8.6, -55.4], scale: [1.55, 1.15, 1.55], phase: 2.5 },
            { position: [1.0, 7.2, -22.0], scale: [1.1, 1.0, 1.1], phase: 3.7 },
            { position: [0.0, 8.2, -41.5], scale: [1.25, 1.05, 1.25], phase: 4.8 },
            { position: [5.9, 8.4, -41.7], scale: [0.95, 0.95, 0.95], phase: 5.9 },
          ];
    const beamQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      sunDir.clone(),
    );
    for (const spec of beamSpecs) {
      const m = new THREE.Mesh(this.sunbeamGeo, this.sunbeamMat);
      m.position.set(...spec.position);
      m.quaternion.copy(beamQuat);
      m.scale.set(...spec.scale);
      m.frustumCulled = false;
      m.renderOrder = 2;
      this.sunbeamMeshes.push(m);
      this.group.add(m);
    }

    scene.fog = new THREE.Fog(skyConfig.fogColor, skyConfig.fogNear, skyConfig.fogFar);
    scene.add(this.group);
  }

  /**
   * Builds a lightweight procedural sky-dome PMREM environment reflection texture on High quality
   * (zero external HDR downloads) so golden coins, water, and Kiro catch subtle sunlit sky bounce.
   */
  syncEnvironmentReflections(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    enabled: boolean,
    envIntensity = 0.34,
  ): void {
    if (!enabled) {
      scene.environment = null;
      return;
    }
    if (!this.envRenderTarget) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envScene = new THREE.Scene();
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(20, 16, 12),
        this.skyMaterial,
      );
      envScene.add(dome);
      this.envRenderTarget = pmrem.fromScene(envScene, 0.04);
      dome.geometry.dispose();
      pmrem.dispose();
    }
    scene.environment = this.envRenderTarget.texture;
    scene.environmentIntensity = envIntensity;
  }

  private createCloudGeometry(): THREE.BufferGeometry {
    const puffs: [number, number, number, number][] = [
      [0, 0.14, 0, 1.18],
      [-1.08, -0.08, 0.1, 0.86],
      [1.08, -0.1, -0.08, 0.84],
      [0.16, -0.05, 0.74, 0.74],
      [-0.4, 0.04, -0.62, 0.68],
    ];
    const positions: number[] = [];
    const normals: number[] = [];
    const tmpGeo = new THREE.IcosahedronGeometry(1, 1);
    const nonIndexed = tmpGeo.index ? tmpGeo.toNonIndexed() : tmpGeo;
    const posAttr = nonIndexed.getAttribute("position");
    const normAttr = nonIndexed.getAttribute("normal");

    for (const [ox, oy, oz, r] of puffs) {
      for (let i = 0; i < posAttr.count; i++) {
        positions.push(
          posAttr.getX(i) * r + ox,
          posAttr.getY(i) * r * 0.62 + oy,
          posAttr.getZ(i) * r + oz,
        );
        normals.push(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      }
    }
    tmpGeo.dispose();
    if (nonIndexed !== tmpGeo) nonIndexed.dispose();

    const merged = new THREE.BufferGeometry();
    merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    return merged;
  }

  applyQuality(
    profile: QualityProfile,
    scene: THREE.Scene,
    skyConfig: LevelDefinition["sky"],
  ): void {
    this.sunLight.castShadow = profile.shadowsEnabled;
    if (profile.shadowsEnabled) {
      const size = profile.shadowMapSize;
      if (this.sunLight.shadow.mapSize.x !== size) {
        this.sunLight.shadow.mapSize.set(size, size);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
      const d = profile.shadowFrustumHalf;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.updateProjectionMatrix();
    }

    // Stronger warm bounce on Low where shadows are off, refined contrast on High/Ultra
    this.reducedMotion = profile.reducedMotion;
    const isHighOrUltra = profile.tier === "high" || profile.tier === "ultra";
    if (this.mood === "dawn") {
      this.hemiLight.intensity = profile.tier === "ultra" ? 1.04 : isHighOrUltra ? 1.08 : profile.tier === "medium" ? 1.14 : 1.24;
      this.sunLight.intensity = profile.tier === "ultra" ? 2.24 : isHighOrUltra ? 2.08 : 1.98;
      this.characterFillLight.intensity = profile.tier === "ultra" ? 0.58 : isHighOrUltra ? 0.54 : 0.46;
    } else {
      this.hemiLight.intensity = isHighOrUltra ? 1.08 : profile.tier === "medium" ? 1.15 : 1.25;
      this.sunLight.intensity = profile.tier === "ultra" ? 2.38 : 2.25;
      this.characterFillLight.intensity = isHighOrUltra ? 0.42 : 0.32;
    }

    this.activeCloudCount = Math.min(this.maxClouds, profile.cloudClusters);
    this.cloudMesh.count = this.activeCloudCount;

    for (let i = 0; i < this.sunbeamMeshes.length; i++) {
      this.sunbeamMeshes[i].visible = i < profile.sunbeams;
    }
    this.sunbeamMat.uniforms.uOpacity.value =
      this.mood === "dawn"
        ? isHighOrUltra
          ? 0.038
          : 0.025
        : isHighOrUltra
          ? 0.045
          : 0.032;

    if (profile.fogEnabled) {
      if (!(scene.fog instanceof THREE.Fog)) {
        scene.fog = new THREE.Fog(skyConfig.fogColor, skyConfig.fogNear, skyConfig.fogFar);
      }
      scene.fog.color.set(skyConfig.fogColor);
      scene.fog.near = skyConfig.fogNear * profile.fogScale;
      scene.fog.far = skyConfig.fogFar * profile.fogScale;
    } else {
      scene.fog = null;
    }
  }

  update(dt: number, focusPos: THREE.Vector3, cameraPos: THREE.Vector3): void {
    this.elapsed += this.reducedMotion ? dt * 0.12 : dt;
    this.skyMaterial.uniforms.uTime.value = this.elapsed;
    this.sunbeamMat.uniforms.uTime.value = this.elapsed;

    // Keep sky dome centered around camera
    this.skyMesh.position.copy(cameraPos);

    // Move directional shadow camera smoothly with Kiro (snapped slightly to minimize shadow texel shimmer)
    const snap = 0.25;
    const sx = Math.round(focusPos.x / snap) * snap;
    const sy = Math.round(focusPos.y / snap) * snap;
    const sz = Math.round(focusPos.z / snap) * snap;
    this.sunLight.target.position.set(sx, sy, sz);
    this.sunLight.position.set(
      sx + this.sunOffset.x,
      sy + this.sunOffset.y,
      sz + this.sunOffset.z,
    );

    // Drift painted clouds gently across the sunlit sky
    for (let i = 0; i < this.activeCloudCount; i++) {
      const c = this.cloudData[i];
      const driftX = ((c.baseX + this.elapsed * c.speed + 68) % 136) - 68;
      const bobY = c.baseY + Math.sin(this.elapsed * 0.35 + i) * 0.35;
      this.tmpPos.set(driftX, bobY, c.baseZ);
      this.tmpQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, c.rotY);
      this.tmpScale.setScalar(c.scale);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.cloudMesh.setMatrixAt(i, this.tmpMat);
    }
    this.cloudMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    scene.environment = null;
    if (this.envRenderTarget) {
      this.envRenderTarget.texture.dispose();
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }
    this.skyMesh.geometry.dispose();
    this.skyMaterial.dispose();
    this.cloudMesh.geometry.dispose();
    (this.cloudMesh.material as THREE.Material).dispose();
    this.sunbeamGeo.dispose();
    this.sunbeamMat.dispose();
    this.sunLight.shadow.map?.texture.dispose();
    this.sunLight.shadow.dispose();
  }
}
