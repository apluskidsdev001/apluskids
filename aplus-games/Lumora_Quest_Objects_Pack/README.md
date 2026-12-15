# Lumora — Mission 01 Quest Objects

## What's inside
13 GLB files (12 distinct assets/variants plus one lantern LOD), 12 editable Blender sources with packed image textures, a map artwork, rendered preview, manifest, and interaction metadata. Each asset is a separate meter-scale file, glTF Y-up. No external texture URLs or Draco decoder required. Place the GLBs in the game's public/assets/quests/ folder, not the Blend sources.

## Lantern
- Ancient_Magical_Lantern.glb: your supplied 40,000-triangle lantern reduced to 8,000 triangles, original UV/color retained at 1024 px. A turquoise-pixel emissive map provides restrained glow without additional lights. One mesh/material primitive.
- Ancient_Magical_Lantern_LOD1.glb: 3,360 triangles, same source appearance. Suggested only beyond 5 m; test actual camera scale. Do not load all variants unnecessarily.
- Ancient_Magical_Lantern_Interactive.glb: independently built alternate design in same artifact style. Body, Crystal, Lid, and Handle nodes; Handle is a child of Lid. Lid and Handle rotate around their respective local X axes. Crystal can be hidden, lifted or inserted. This variant is not geometrically identical to the supplied sample, which was fused into a single mesh. Use one design at a time; do not use as the sample's far LOD.

## Fragments and map
Three distinct turquoise fragments, with fractured bronze mounting parts, have individual GLBs and names. They are inventory/collectable items rather than physically matching shards of the fused sample. The open parchment map is a visual interpretation of Willowbrook, river crossing, woodland, and shrine. It is not a measured navigational map of the unfinished world; edit the included map.jpg to match final level coordinates and names.

## Crossing repair objects
A wood bundle, an individual plank, a coiled hemp rope, iron fittings, and a lever. Use the bundle and fittings as quest pickups, and the plank to visually replace missing bridge boards. The lever has a movable Lever node with pivot at the axle and a static Foundation node. The original bridge itself remains in your environment pack. The rope is a static mesh, not a physics rope.

## Shrine puzzle
Shrine_Puzzle_Mechanism.glb features a fixed Pedestal, 3 independent rotating rings (Ring_Outer, Ring_Middle, Ring_Inner), and Socket_Crystal. Rotate the rings about local Y in Three.js/glTF (Z in Blender). There are 12, 8, and 6 rune positions (30°, 45°, and 60° step angles). Each ring's bright rune begins at +X, while the stationary pointer is at Blender -Y / glTF +Z. Align the three glowing runes with the pointer; hide the crystal until the player completes the puzzle or inserts the fragments. Initial/target offsets and suggested interaction states are in quest_config.json. Logic, physics, audio, bloom, and transitions belong to the existing game, not the GLB. The geometry is ready for those systems but does not implement the quest itself.

## Performance and validation
All GLBs reopened successfully in Blender; embedded image buffers and triangle primitives checked. The shrine's outer ring was rotated independently while all other mesh transforms remained unchanged. The interactive lantern's crystal and lid/handle hierarchy were verified. Small props have low geometry counts and no skeletons, transparency or expensive shader effects. Shared materials are consolidated within moving nodes; independent shrine materials still split into 24 draw primitives, which is acceptable as a single limited-area puzzle but should be profiled on target mobile hardware. Use simple Rapier box/cylinder colliders rather than triangle mesh physics. Pickups can use sensor colliders; animate only visible objects. The models are not yet tested in Lumora itself.
