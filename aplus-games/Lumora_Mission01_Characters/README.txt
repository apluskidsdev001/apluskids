LUMORA — Mission 01 character working pack
Elder Rowan and Lumi, from supplied models.

assets/ holds the GLB files for the web game.
source/ holds editable Blender sources, including packed textures, armatures and NLA actions.
manifest.json records exported geometry, skin, texture and tested animation information.
 
Previous character-specific skeletons were refitted to the new meshes, with retargeted rotation channels and new skin weights. Original 2048 x 2048 embedded texture maps retained; targeted geometry collapse protects hand, face and silhouette areas. Maximum 4 bone weights per vertex.

Elder_Rowan.glb: 20,000 triangles (original 40,000), 16 joints, 1.72 m tall.
Animations: Idle, Walk, Talk, Wave, Interact.
Lumi.glb: 12,000 triangles (original 40,000), 7 joints, 0.55 m tall.
Animations: Hover, Fly, Talk, Excited.

GLB clips are independent, named animation tracks. Scale and placement in meters; glTF Y-up. 
These are first-pass game rigs, not final production animation. Faces and individual fingers have no separate animation controls; original mesh is fused. The hand motions are whole-hand gestures. Check skin deformation, transitions, foot contact and game travel distance visually in the running game before release. No LOD variant yet. Rowan's gesture actions may still need weight painting around sleeves/hands. Lumi's glow effects can be added in the game shader.
For Mission 01, current clips can be used for initial testing; bespoke pointing and awakening clips can be added in a later animation pass.
