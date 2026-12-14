# LUMORA — Floating Sky Isles Adventure (Phase 2)

Standalone 3D third-person fantasy adventure platformer for **A Plus TV Kids Zone**, featuring **Kiro** exploring the magical floating islands of Lumora to restore its lost light.

## Tech Stack
- **Rendering:** Three.js (WebGL 2, ACES Filmic tone mapping, controlled selective `UnrealBloomPass` on Medium/High, procedural PMREM sky reflections on High, GPU-instanced procedural grass & wildflowers, stylized waterfall & wind-sway foliage GLSL shaders, volumetric sunbeams, distance-based billboard LOD with hysteresis)
- **Physics:** Rapier 3D (`@dimforge/rapier3d-compat`, fixed `60 Hz` timestep with capped substeps, kinematic capsule character controller, downward ground raycast foot grounding + contact shadows, simplified trimesh colliders)
- **Animation:** Three.js `AnimationMixer` with validated 20-clip Mixamo state machine, stride-calibrated phase-locked `Idle ↔ Walk ↔ Run` / `CrouchIdle ↔ CrouchWalk` blending tied to post-collision horizontal velocity, and root-motion sanitization
- **Audio:** Procedural Web Audio API synthesizer (zero extra audio asset downloads)
- **Tooling:** TypeScript (strict), Vite 6

## Commands
Run inside `aplus-games/lumora/`:

```bash
npm install
npm run dev        # Start local dev server (http://127.0.0.1:5175)
npm run dev -- --host  # Expose on local Wi-Fi for phone/tablet testing
npm run typecheck  # Strict TypeScript check
npm run build      # Typecheck + optimized production bundle in dist/
npm run preview    # Preview production bundle (http://127.0.0.1:4173)
```

## Controls (All PC Keys Rebindable in Settings → Controls)
- **Desktop:**
  - `W A S D` or `Arrow Keys` — Move (camera-relative)
  - `Shift` — Run / Sprint
  - `Space` — Jump (with coyote time & jump buffer)
  - `Ctrl` / `C` — Crouch (or Slide while sprinting)
  - `E` — Interact (Light Beacons / Portal)
  - **Mouse Pointer Lock** — Acquired automatically on Play/Resume/click for smooth third-person look (with drag-to-rotate fallback if unavailable) · `Scroll Wheel` — Zoom
  - `Esc` / `P` — Release pointer lock & open Pause / Settings
  - `F3` or `` ` `` (Dev build only) — Toggle Performance & Locomotion Debug Overlay
- **Mobile / Tablet (Customizable in Settings → Mobile):**
  - Left thumb (or right in Left-Handed mode) — Resizable virtual joystick (push outer rim to Run)
  - Swipe screen — Smooth touch camera orbit (adjustable touch sensitivity)
  - `JUMP` / `DUCK` / context-sensitive `LIGHT` / `ENTER` buttons
  - Adjustable joystick size, opacity, left-handed layout, and optional desktop touch override

## Graphics Quality Presets
- **Low:** Minimal grass & particles, simple lighting, no shadows or bloom, aggressive LOD culling (default auto tier for lower-end mobile).
- **Medium:** Moderate grass & wildflowers, soft shadows, butterflies, falling leaves, waterfalls & subtle selective bloom.
- **High:** Rich GPU grass with real-time player foot bending, wildflowers, butterflies, fireflies, falling leaves, distant sky birds, volumetric sunbeams, procedural sky reflections, crevice AO, and selective magical bloom.
- **Auto:** Continuously monitors frame timing with hysteresis and cooldowns to adapt smoothly without oscillation.

## Project Structure
```text
aplus-games/lumora/
├── public/assets/
│   ├── manifest.json                   # Runtime asset & animation manifest
│   ├── characters/Kiro.glb             # Runtime copy of Kiro (originals preserved)
│   └── environment/
│       ├── assets/*.glb                # 10 stylized vertex-colored visual GLBs
│       └── colliders/*_COL.glb         # 6 simplified physics-only collider GLBs
└── src/
    ├── config/                         # Asset catalog + data-driven Level definitions (Levels 1–20 ready)
    ├── engine/                         # AssetManager, PhysicsWorld, QualityManager, AudioManager, SaveManager
    ├── gameplay/                       # InputManager (Pointer Lock + Rebinding), AnimationController, PlayerController, CameraController
    ├── world/                          # SkyAndAtmosphere, TerrainShader, GrassSystem, VegetationSystem, WaterSystem, AmbientLifeSystem, Collectibles, Checkpoints, Portal, LevelManager
    ├── ui/                             # Responsive HUD, tabbed Settings/Controls/Mobile <dialog>, touch controls, dev perf overlay
    └── Game.ts                         # Main loop, selective bloom EffectComposer, visibility pause, resource lifecycle
```

## Adding Future Levels (Levels 2–20)
Create a new `src/config/levels/level02.ts` exporting a `LevelDefinition` (terrain, trees, bushes, coins, checkpoints, waterfalls, grass exclusions, climb volumes, and portal) and register it in `src/config/levels/index.ts`. No engine or gameplay code duplication is required.
