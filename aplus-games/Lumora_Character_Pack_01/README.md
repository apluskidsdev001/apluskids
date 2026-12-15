# Lumora — Character Pack 01
Original early-game character prototypes for the Willowbrook and Whispering Woods region. Existing Kiro stays unchanged.

## Included
- Lumi: hovering blue spirit. Hover, Fly, Talk, Excited.
- Elder Rowan, Mara, Tavi, Nima: humanoids. Idle, Walk, Talk, Wave, Interact.
- Ember: fox. Idle, Walk, Run, Curious, Scared, Happy.
- Six standalone skinned GLB files, six Blender source files, preview sheet, manifest and validation log.
- Material and color detail is built into the GLB using PBR vertex colors, not separate texture maps. Lumi has a separate emissive material.

## Import / runtime
Assets use meters, Blender Z-up / glTF Y-up. Characters face Blender -Y / glTF +Z at rest. Root is at ground level for humans and Ember. Lumi is a hovering companion; position its root at the desired companion height with runtime steering. All locomotion clips are in place; the engine controls movement. Use GLTFLoader, an AnimationMixer per character, SkeletonUtils.clone for multiple copies if needed, and cross-fade idle/walk/talk clips. Use the exact case-sensitive clip names in manifest.json. NLA tracks hold individual animation actions in Blender. Talk is body gesture, not lip-sync; no facial blendshape set. All humanoids use the same basic bone naming layout, but animation is already supplied per character.

Use looping mode for idle, walk, run, hover and fly. Use one-shot/clamp or fade back to idle for reactions and interactions. The clips are procedural starter motions, not mocap; tune gait speed, foot contact, animation blending and skin deformation in actual playtesting. Animation QA verifies successful import, normalized weights and sampled deformation for every clip, not aesthetic perfection or foot locking. Meshes use overlapping stylized pieces and manual skinning; for advanced facial or close-up deformation, refine topology and weights in Blender.

Use simplified capsule/box collision shapes in your physics engine, not animated mesh colliders. Use a low-budget local light and optional bloom for Lumi on High, no additional lights on Low. Frustum-cull inactive characters, throttle distant NPC animation, load by region; 3D assets remain client-side. These six characters are the first gameplay batch, not the six guardians or Sela in later chapters.

## Suggested placement
- Lumi: player companion and original encounter location.
- Rowan: village center near cottage or old map.
- Mara: carpenter workshop and bridge quest.
- Tavi: riverbank and messenger trail.
- Nima: garden and forest path.
- Ember: initial rescue den, later optional companion.

All six GLBs were re-imported in Blender 4.3.2; all 30 animation clips exercised with sampled vertex deformation. Browser integration and actual mobile performance still require testing.
