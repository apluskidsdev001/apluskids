# Lumora — Starter Environment Pack v1
Original, stylized low-poly assets for the A Plus TV adventure game.
This is a lightweight prototype art pack, not a finished level or game.

## Files
- assets/: 10 visual GLBs, each individually reusable.
- colliders/: six matching simplified static geometry files; load these for physics only, do not render them.
- Lumora_Environment.blend: editable Blender source; assets laid out as a gallery and marked as Blender assets. Reset an object's location to zero when exporting separately.
- manifest.json: dimensions in Blender meters, triangle counts, file sizes, draw-call primitives and physics guidance.
- Lumora_Asset_Preview.png: renders of the actual meshes.
- build_assets.py, build_colliders.py: deterministic Blender Python generation scripts. Run from Blender's background command line; output is written beside scripts.

## Art / technical notes
- All colors are embedded vertex colors, not external texture maps. Flat-shaded stylized materials use glTF PBR. Coin has metallic material; portal has emissive inlay. No paid assets or external texture dependency.
- Visual geometry uses 6,594 triangles in total (one copy of each asset). Nine assets use a single primitive; the portal has two. Instances add GPU geometry workload and actual draw counts depend on engine batching.
- Blender axes: +Z up. Exported glTF axes: +Y up. Asset origin is centered horizontally, approximately at the base. Island tops have the elevation listed in the manifest; align surfaces by moving asset roots. Tree and bush have small root/leaf protrusions.
- Colliders must be added to game physics separately. Static terrain may use trimesh colliders. For tree use trunk capsule, bush no collider, coin a sphere sensor, portal an opening trigger (and physical pillar/plinth boxes if desired). The cliff climbing ledges are visual anchors; implement climb behavior/anchors in code. Bridge deck collider is continuous; add side guard colliders as needed.
- Reuse assets through instancing. LOD variants and billboards can be built after visual style approval, and physics, lighting, wind, animated portal and mobile controls are game-engine tasks.
- All visual and collider GLBs were imported back into Blender to check their geometry; visual GLBs also checked for embedded vertex color attributes and triangle counts. Mobile FPS requires real runtime testing.

## Suggested website structure
Copy assets/ and colliders/ into a dedicated game project's public assets folder (e.g. aplus-games/lumora/public/assets/environment/). Keep .blend, Python scripts, and previews in a separate source-art folder; they should not be included in the game download.
