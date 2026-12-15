import * as THREE from "three";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";

/**
 * Real-World Cinematic Post-Processing Pass for LUMORA High & Ultra graphics modes:
 * 1. Multi-tap golden-angle Depth-of-Field (subtle bokeh horizon & periphery soften,
 *    preserving 100% sharpness on Kiro, foreground paths, interaction clues & all HTML UI)
 * 2. Real-look Dawn Filmic Color Grading (gentle warm golden-hour highlights, cool misty teal
 *    shadow lift, subtle S-curve micro-contrast & organic edge vignette — strongest on Ultra!)
 * 3. Optional directional camera-pan Motion Blur (strictly OFF unless explicitly toggled ON)
 */
export function createCinematicPass(): ShaderPass {
  const shader = {
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uDofStrength: { value: 0.0 },
      uColorGrade: { value: 0.0 },
      uVignette: { value: 0.0 },
      uMotionBlurVec: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uDofStrength;
      uniform float uColorGrade;
      uniform float uVignette;
      uniform vec2 uMotionBlurVec;
      varying vec2 vUv;

      void main() {
        vec4 center = texture2D(tDiffuse, vUv);
        vec3 accum = center.rgb;
        float totalW = 1.0;

        vec2 texel = 1.0 / max(uResolution, vec2(1.0));

        // 1. Multi-tap golden-angle disc bokeh Depth-of-Field (focuses sharply on Kiro & central path)
        if (uDofStrength > 0.001) {
          float centerDist = length((vUv - vec2(0.5, 0.44)) * vec2(0.95, 1.42));
          float upperHorizon = smoothstep(0.56, 0.92, vUv.y);
          float lowerEdge = smoothstep(0.16, 0.0, vUv.y) * 0.45;
          float blurMask = clamp(
            smoothstep(0.32, 0.86, centerDist) * 0.72 + upperHorizon * 0.56 + lowerEdge,
            0.0,
            1.0
          );
          float radius = blurMask * uDofStrength * 4.4;

          if (radius > 0.08) {
            // 8-tap disc bokeh pattern
            vec2 taps[8];
            taps[0] = vec2(1.0, 0.0);
            taps[1] = vec2(-1.0, 0.0);
            taps[2] = vec2(0.0, 1.0);
            taps[3] = vec2(0.0, -1.0);
            taps[4] = vec2(0.707, 0.707);
            taps[5] = vec2(-0.707, 0.707);
            taps[6] = vec2(0.707, -0.707);
            taps[7] = vec2(-0.707, -0.707);

            for (int i = 0; i < 8; i++) {
              vec2 off = taps[i] * radius * texel;
              vec3 s = texture2D(tDiffuse, clamp(vUv + off, 0.001, 0.999)).rgb;
              // Slight bokeh highlight weight makes distant cottage lights & glimmers bloom softly
              float lum = dot(s, vec3(0.299, 0.587, 0.114));
              float w = 0.42 + smoothstep(0.72, 1.15, lum) * 0.35;
              accum += s * w;
              totalW += w;
            }
          }
        }

        // 2. Optional directional camera-turn motion blur (strictly OFF by default)
        float mbMag = length(uMotionBlurVec);
        if (mbMag > 0.0005) {
          vec2 stepUv = uMotionBlurVec * 0.35;
          accum += texture2D(tDiffuse, clamp(vUv + stepUv, 0.001, 0.999)).rgb * 0.6;
          accum += texture2D(tDiffuse, clamp(vUv - stepUv, 0.001, 0.999)).rgb * 0.6;
          accum += texture2D(tDiffuse, clamp(vUv + stepUv * 2.0, 0.001, 0.999)).rgb * 0.32;
          accum += texture2D(tDiffuse, clamp(vUv - stepUv * 2.0, 0.001, 0.999)).rgb * 0.32;
          totalW += 1.84;
        }

        vec3 col = accum / totalW;

        // 3. Real-world dawn filmic color grading (High & Ultra)
        if (uColorGrade > 0.001) {
          float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
          // Split toning: cool misty twilight-teal shadow lift + warm golden sunrise highlights
          vec3 shadowLift = vec3(-0.014, 0.004, 0.022) * (1.0 - smoothstep(0.08, 0.48, lum));
          vec3 highlightWarm = vec3(0.028, 0.012, -0.014) * smoothstep(0.45, 0.95, lum);
          vec3 graded = col + (shadowLift + highlightWarm) * uColorGrade;

          // Subtle gentle filmic contrast S-curve + natural vibrance (never oversaturated neon)
          vec3 scurve = graded * graded * (3.0 - 2.0 * clamp(graded, 0.0, 1.0));
          graded = mix(graded, scurve, 0.16 * uColorGrade);

          float gLum = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(vec3(gLum), graded, 1.0 + 0.08 * uColorGrade);
          col = max(graded, 0.0);
        }

        // 4. Organic subtle camera lens vignette (never darkens HUD readability)
        if (uVignette > 0.001) {
          vec2 p = vUv - 0.5;
          float r2 = dot(p, p);
          float vig = 1.0 - smoothstep(0.22, 0.76, r2) * uVignette;
          col *= vig;
        }

        gl_FragColor = vec4(col, center.a);
      }
    `,
  };

  return new ShaderPass(shader);
}
