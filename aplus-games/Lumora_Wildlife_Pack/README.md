# LUMORA — Forest Wildlife Pack (Mission 01)

Six supplied animal characters, optimized for a stylized web/mobile game.

## Files
- `assets/<Animal>.glb`: near-view LOD0, ready for the game loader.
- `assets/<Animal>_LOD1.glb`: lower-detail alternative; same skeleton and clip names. Choose one detail level per animal at runtime.
- `source/<Animal>.blend`: editable LOD0 mesh, bone rig, original UVs, packed 1024px texture and separate NLA actions.
- `manifest.json`: measured exported triangle/vertex counts, texture sizes, clip durations and sampled deformation metrics.
- `wildlife_config.json`: starting suggestions for runtime placement, animations and LOD selection. Adjust after testing on devices.
- `Preview.png`: actual rendered animation poses. `Playback.mp4`: playback of six reimported GLB animation clips.

## Workflow and limitations
The models were welded at coincident seams, selectively reduced with detail preservation, manually fitted with species-specific bone landmarks, and skinned with normalized weights (at most 4 influences per vertex). Skin boundaries were smoothed across neighboring vertices. The original UV layout and colors are retained. Base-color textures were reduced from 2048 to 1024 and embedded as high-quality JPEGs in GLB (opaque materials). This is UV-preserving adaptive triangulated reduction, not hand-authored quad retopology. A full voxel-remesh/bake was tested on the squirrel but rejected because it harmed the face and texture. The squirrel retains some rough surface/texture artifacts from the supplied source, so its far LOD is deliberately conservative. The source inputs remain unchanged.

Every exported GLB was reopened in Blender; animated skins, embedded textures, normalized weights, maximum influence count, nonstatic clips, finite sampled geometry and loop endpoint consistency were checked. Deformation was sampled at 13 positions per clip. The supplied animations are procedural, original first-pass wildlife motions. Full motion capture, jaw/eye controls, realistic wing feather articulation, and full game/device QA are not included. Extreme poses may still need manual weight-paint and animation polish. The deer Graze clip is best used at foliage/low bushes rather than assuming ground contact. Rabbit Forage and squirrel Nibble use head/body animation, not independently animated mouths. The owl's supplied folded wings are fused into the model, so it contains perch/ground motions, not full flight. A spread-wing model is recommended for owl flight.

## Game placement
All animals face glTF +Z (Blender -Y). Game dimensions are approximate stylized sizes: Deer 1.45m tall; Rabbit .48m tall including ears; Squirrel .60m longest dimension including tail; Bluebird .49m wingspan; Owl .62m tall; Butterfly .22m wingspan. Ground animals' origins are approximately at their feet. Butterfly's origin is at its body height; position it at flower height or flying altitude. Bluebird origin is near foot ground reference; set flying altitude via the actor transform.

## Animation
Only the actor/controller should move along the terrain or flight path. Clips are in-place (small vertical body/root motions are baked), independent named glTF animations. Use smoothly blended transitions. Idle/gait/flight clips can loop; also use the named action clips as one-shots as appropriate. Bluebird/Butterfly Takeoff and Land are transitions with different start/end poses and should not loop; controller manages altitude/path. Match movement speed to step cadence and terrain; foot contact has not been tested in your running game.

## Web performance
- Load the GLBs only when the associated world chunk needs them.
- Avoid loading both LODs on very low-end devices unless switching is necessary; select LOD1 directly for low graphics or distant animals.
- On capable devices, switch with hysteresis and preserve normalized clip time when swapping between models. Do not display both LODs simultaneously.
- Clone shared skeleton/mesh resources for repeated animals (e.g. SkeletonUtils.clone in Three.js); give individual animation mixers only to active animals.
- Stop or throttle animation updates for offscreen/far animals and despawn outside active world chunks.
- Use simple capsules/spheres for animal collision, not render geometry.
- Suggested LOD distances are starter values, not measured FPS guarantees. Test on representative low-end Android and iOS devices.
- The GLBs do not require Draco or KTX2 decoder setup. Texture GPU memory, draw calls and skinning still matter; if more optimization is necessary, consider compressed GPU textures and a separate very-far impostor tier later.

## Clip list
- Deer: Idle, Walk, Run, Graze, Alert, EarTwitch
- Rabbit: Idle, Hop, Run, Forage, Alert, EarTwitch
- Squirrel: Idle, Walk, Bound, Nibble, Sniff, Alert
- Bluebird: PerchIdle, Fly, Glide, Takeoff, Land, Peck, LookAround
- Owl: PerchIdle, LookAround, HeadTilt, Hoot, WingStretch, Hop
- Butterfly: Fly, Flutter, Rest, Takeoff, Land
