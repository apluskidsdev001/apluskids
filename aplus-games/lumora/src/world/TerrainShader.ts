import * as THREE from "three";

export interface TerrainShaderUniforms {
  uDetailStrength: { value: number };
  uAoStrength: { value: number };
}

export interface FoliageWindUniforms {
  uTime: { value: number };
  uWindStrength: { value: number };
  uMinSwayY: { value: number };
  uMaxSwayY: { value: number };
  uSwayAmp: { value: number };
  uFadeStart: { value: number };
  uFadeEnd: { value: number };
  uPlayerPos: { value: THREE.Vector3 };
  uPlayerBend: { value: number };
}

export function createFoliageWindUniforms(
  minSwayY: number,
  maxSwayY: number,
  swayAmp: number,
  fadeStart = 120,
  fadeEnd = 160,
): FoliageWindUniforms {
  return {
    uTime: { value: 0 },
    uWindStrength: { value: 1.0 },
    uMinSwayY: { value: minSwayY },
    uMaxSwayY: { value: maxSwayY },
    uSwayAmp: { value: swayAmp },
    uFadeStart: { value: fadeStart },
    uFadeEnd: { value: fadeEnd },
    uPlayerPos: { value: new THREE.Vector3(0, -100, 0) },
    uPlayerBend: { value: 0.0 },
  };
}

/**
 * Enhances vertex-colored terrain PBR materials with organic painterly grass mottling,
 * warm sunlit meadow patches, rocky cliff striation, and soft crevice/underside AO.
 * Keeps original COLOR_0 vertex colors intact with zero extra texture downloads.
 */
export function enhanceTerrainMaterial(
  baseMaterial: THREE.MeshStandardMaterial,
  uniforms: TerrainShaderUniforms,
): THREE.MeshStandardMaterial {
  const mat = baseMaterial.clone();
  mat.vertexColors = true;
  mat.roughness = 0.86;
  mat.metalness = 0.02;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDetailStrength = uniforms.uDetailStrength;
    shader.uniforms.uAoStrength = uniforms.uAoStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vLumWorldPos;
        varying vec3 vLumWorldNormal;`,
      )
      .replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
        vec4 lumWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lumWp = instanceMatrix * lumWp;
        #endif
        lumWp = modelMatrix * lumWp;
        vLumWorldPos = lumWp.xyz;
        mat3 lumNormMat = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          lumNormMat = lumNormMat * mat3(instanceMatrix);
        #endif
        vLumWorldNormal = normalize(lumNormMat * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uDetailStrength;
        uniform float uAoStrength;
        varying vec3 vLumWorldPos;
        varying vec3 vLumWorldNormal;

        float lumHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float lumNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = lumHash(i);
          float b = lumHash(i + vec2(1.0, 0.0));
          float c = lumHash(i + vec2(0.0, 1.0));
          float d = lumHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        vec3 wn = normalize(vLumWorldNormal);
        float topMask = smoothstep(0.45, 0.85, wn.y);
        float sideMask = 1.0 - topMask;
        float undersideMask = smoothstep(-0.05, -0.75, wn.y);

        float macroPatch = lumNoise(vLumWorldPos.xz * 0.28);
        float microPatch = lumNoise(vLumWorldPos.xz * 1.35 + vec2(4.2, 7.1));
        vec3 sunlitGrass = vec3(1.12, 1.15, 0.86);
        vec3 lushEmerald = vec3(0.82, 1.04, 0.86);
        vec3 grassTint = mix(lushEmerald, sunlitGrass, macroPatch * 0.72 + microPatch * 0.28);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * grassTint, topMask * uDetailStrength * 0.65);

        float strata = sin(vLumWorldPos.y * 5.2 + lumNoise(vLumWorldPos.xz * 0.9) * 2.5) * 0.5 + 0.5;
        vec3 rockTint = mix(vec3(0.86, 0.88, 0.94), vec3(1.08, 1.02, 0.92), strata);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * rockTint, sideMask * uDetailStrength * 0.42);

        float lipCrevice = smoothstep(0.18, 0.55, wn.y) * (1.0 - smoothstep(0.55, 0.82, wn.y));
        float aoFactor = 1.0 - (undersideMask * 0.34 + lipCrevice * 0.14) * uAoStrength;
        diffuseColor.rgb *= aoFactor;`,
      );
  };
  mat.customProgramCacheKey = () => "lumora-terrain-painterly-v1";
  mat.needsUpdate = true;
  return mat;
}

/**
 * Adds continuous GPU world-space wind sway, smooth distance culling, and optional
 * player foot bending to instanced vegetation while keeping roots (bottom or top) stationary.
 */
export function createWindFoliageMaterial(
  baseMaterial: THREE.MeshStandardMaterial,
  uniforms: FoliageWindUniforms,
  cacheTag: string,
  anchorMode: "bottom" | "top" = "bottom",
  canopyLiftMaxY = 2.8,
): THREE.MeshStandardMaterial {
  const mat = baseMaterial.clone();
  mat.vertexColors = true;
  mat.roughness = 0.78;
  mat.metalness = 0.0;

  const maskExpr =
    anchorMode === "top"
      ? "smoothstep(uMinSwayY, uMaxSwayY, -position.y)"
      : "smoothstep(uMinSwayY, uMaxSwayY, position.y)";

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uMinSwayY = uniforms.uMinSwayY;
    shader.uniforms.uMaxSwayY = uniforms.uMaxSwayY;
    shader.uniforms.uSwayAmp = uniforms.uSwayAmp;
    shader.uniforms.uFadeStart = uniforms.uFadeStart;
    shader.uniforms.uFadeEnd = uniforms.uFadeEnd;
    shader.uniforms.uPlayerPos = uniforms.uPlayerPos;
    shader.uniforms.uPlayerBend = uniforms.uPlayerBend;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uMinSwayY;
        uniform float uMaxSwayY;
        uniform float uSwayAmp;
        uniform float uFadeStart;
        uniform float uFadeEnd;
        uniform vec3 uPlayerPos;
        uniform float uPlayerBend;
        varying float vFoliageHeight;
        varying float vFoliageCull;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vFoliageHeight = position.y;
        vec3 instOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #endif

        // Smooth GPU distance scaling/culling for ground foliage
        float camDist = distance(cameraPosition, instOrigin);
        float distScale = 1.0 - smoothstep(uFadeStart, uFadeEnd, camDist);
        vFoliageCull = distScale;
        transformed *= max(0.0001, distScale);

        float swayMask = ${maskExpr};
        float phase = instOrigin.x * 0.45 + instOrigin.z * 0.38;
        float gust = sin(uTime * 1.65 + phase) * 0.72 + sin(uTime * 3.1 + phase * 1.7 + position.x * 2.2) * 0.28;
        float flutter = cos(uTime * 3.6 + position.z * 3.1 + phase) * 0.35;
        transformed.x += gust * uSwayAmp * swayMask * uWindStrength;
        transformed.z += (gust * 0.55 + flutter * 0.45) * uSwayAmp * swayMask * uWindStrength;
        transformed.y += sin(uTime * 2.3 + phase + position.x) * (uSwayAmp * 0.2) * swayMask * uWindStrength;

        // Subtle player ankle bend on High quality for low ground flora
        if (uPlayerBend > 0.5 && distScale > 0.1) {
          vec3 toPlant = instOrigin - uPlayerPos;
          float dXZ = length(toPlant.xz);
          if (dXZ < 0.95 && abs(toPlant.y) < 0.9) {
            float push = (1.0 - dXZ / 0.95) * swayMask;
            vec2 dirXZ = dXZ > 0.001 ? normalize(toPlant.xz) : vec2(1.0, 0.0);
            transformed.x += dirXZ.x * push * 0.24;
            transformed.z += dirXZ.y * push * 0.24;
          }
        }`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying float vFoliageHeight;
        varying float vFoliageCull;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (vFoliageCull < 0.04) discard;
        float canopyLift = smoothstep(0.15, ${canopyLiftMaxY.toFixed(2)}, abs(vFoliageHeight));
        diffuseColor.rgb *= mix(vec3(0.92, 0.91, 0.93), vec3(1.11, 1.06, 0.96), canopyLift);`,
      );
  };
  mat.customProgramCacheKey = () => `lumora-wind-foliage-${cacheTag}-${anchorMode}`;
  mat.needsUpdate = true;
  return mat;
}
