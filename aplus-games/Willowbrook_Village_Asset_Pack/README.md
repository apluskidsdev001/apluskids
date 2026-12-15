# Lumora — Willowbrook Village Asset Pack

Eleven original stylized, moody fantasy environment assets for Lumora's browser adventure. No character models, animations, story script, or terrain map included. The small cottage is the original approved asset, unchanged.

## Contents

- assets/: 11 LOD0 GLBs, 7 LOD1 GLBs; all colors and PBR material definitions embedded. No external texture dependency. Color detail uses vertex colors, not PNG image maps.
- colliders/: 11 matching simplified GLBs for physics only.
- source/: editable Blender files (one for the first cottage, one gallery for the other ten). The gallery arranges assets for viewing; individual GLBs are exported at their own local origin. LOD and collider collections are hidden in the source scene.
- manifest.json: filenames, actual triangle counts, material primitive counts and windmill node names.
- Willowbrook_Village_Preview.png: actual model previews.
- Willowbrook_Asset_Plan.md: original planning targets (actual exported stats are in manifest).
- validation.log: Blender re-import verification for all 29 GLBs.

## Integration

Extract into your game asset directory, e.g. aplus-games/public/assets/willowbrook/ (adjust to your existing project structure). Keep assets and colliders together. Load visual GLBs using GLTFLoader or your engine equivalent; treat COL as hidden physics geometry. Blender is Z-up, GLB is Y-up. Use meters; all LOD variants and their collision meshes share an asset-local placement origin. Models are static unless the game animates them.

- LOD: start around 20 m for large assets and adjust to your camera, mobile draw budget and visual quality. Use hysteresis to avoid rapid switching. Instance repeated props, and unload distant chunks. Small props are already inexpensive and don't need LOD1.
- Buildings: exterior-only; no animated doors or indoor rooms. Workshop has a covered open work area and modeled workbench.
- Windmill: rotor is a separate node named Windmill_Rotor in LOD0, Windmill_Rotor.001 in LOD1. Rotate around its local Z axis in glTF (Blender local Y); pivot location is (0, 5.2, 1.74) in glTF. Keep angle consistent across LODs.
- Bridge: place the two variants at exactly the same transform. When repair quest succeeds, switch visual and collider together. The broken version's middle gap remains open; the repaired version is continuous. Validate feet/capsule clearance and terrain height in game.
- Cave entrance: modeled arch with open passage, collision follows the sides and top. Add interior terrain/chunks separately.
- Lanterns/windows: emissive material only, no real lights, bloom or fog baked into files. Add budgeted lights or high-graphics postprocessing in game.
- Physics: use simplified static triangle colliders or suitable compound shapes; never render them. 
- Visual materials use vertex colors, roughness, and selective emissive properties. No external image maps to download.
- Tested import and geometry counts in Blender 4.3.2. Still requires actual browser/mobile game integration and performance playtesting; no guaranteed framerate.

Total: 11 unique assets, 18 visual GLBs and 11 collider GLBs; 13,793 triangles if one LOD0 instance of each model is displayed.
