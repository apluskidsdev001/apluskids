# Lumora — The Living World (Vegetation Pack 02)

20 original stylized vegetation GLB assets plus five transparent tree billboard impostors, compatible with Starter Environment Pack 01.

## Runtime
- assets/: one standalone GLB per asset; each visual asset has one mesh primitive, embedded vertex colors and no texture dependency.
- billboards/: transparent front-view tree PNGs, for distant yaw-only camera-facing planes. Each is 384 × 512 pixels. Plane width, height and center height in meters are in manifest.json. These are single-view impostors, not multi-angle atlas LODs.
- manifest.json: dimensions in Blender meters, triangles, byte sizes, origin/anchor notes, collider suggestions and billboard sizing.
- Lumora_Vegetation.blend: editable Blender source (gallery layout). Reset object location before re-export if needed. Objects marked as Blender assets.
- build_vegetation.py: deterministic modeling script. Run with Blender background mode, output beside script.
- Lumora_Vegetation_Preview.png: actual rendered models.

## Integration for Three.js / Rapier
Copy assets and billboards to the game's public assets/environment/vegetation/ folder. Do not put .blend or source scripts into the production download.

Use InstancedMesh per asset type, seeded random yaw and scale, valid top-facing terrain surface sampling, and exclusion masks around walking paths, bridges, collectibles and portals. Ground plants and flowers are non-collidable. Use a simple trunk capsule only if tree collision is desired. Plant_Hanging_Vine has its anchor at top center; attach to island cliff/overhang, not the ground.

All visual objects use one vertex-color PBR material primitive individually. Reuse identical geometry and material when instancing; shared palette does not automatically batch different mesh types. Render cost depends on visible count, triangles, shader complexity and overdraw.

For wind, animate vertices using an anchored height-based mask; standard ground plants and trees should keep their base stationary. Vines should be anchored at the top. Wind and LOD switching are game-engine features, not animations baked into these GLBs.

High: richer nearby foliage and flower clusters; medium: reduced density and shorter draw distances; low: sparse foliage, and distant tree billboards. Use alphaTest on tree impostors rather than fully blended transparency where suitable. Keep billboards upright, facing camera around Y; switch to 3D at close range with hysteresis. Billboard visual quality depends on lighting and viewing direction.
