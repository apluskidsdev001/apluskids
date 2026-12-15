# Willowbrook — First 12 asset production plan

## Approved working direction
Original cinematic atmospheric fantasy for Lumora. Buildings and props use grounded, slightly stylized shapes, softened proportions and weathered timber, desaturated stone, putty-colored plaster, teal/slate shingles and warm amber accents. No realism-heavy textures or horror styling. The moody look should remain legible on mobile, with warm light accents indicating interactable areas. Use the existing stylized trees, mushrooms and flowers to unify the world.

The first cottage is the art reference. Each following model is produced as an identifiable asset with its own preview, geometry stats and import verification. Preserve compatible dimensions, palette, material conventions, and architecture.

## Common modeling rules
- Units: Blender meters; Z up in Blender, Y up in glTF. Origins: base center; separately animated doors, blades and mechanisms use their real pivot.
- Use purposeful silhouettes, chunky readable details, clean normals and low-poly surface treatment. Avoid tiny modeled nails and excessive ornament.
- Use embedded vertex color or a shared texture atlas only where useful. PBR materials, rough nonmetal surfaces, emissive material only for genuinely luminous details. No scene lights or cameras in runtime GLBs.
- Target one or two render primitives per static asset. Group repeated instances by asset and LOD.
- Provide full-resolution GLB; lower-detail LOD where useful, especially houses, trees and rock formations; separate simplified static colliders for walkable or blocking objects. Never render collision models.
- Building entrance placement must be sized relative to Kiro. Start with approximately 0.85 m door width and 1.6 m door height, validate against actual in-game scale before placing interiors.
- For this initial prototype, buildings are exterior-only unless specifically requested. Mark entrance locations for future interactions. Do not imply interiors or movable doors already exist.
- Align bridge deck/terrain elevations in placement data, and verify traversability with Kiro's Rapier capsule in-game.
- Shader-driven lighting, fog, mist, animation, clouds and post-processing are implemented in the game engine. Do not bake dynamic atmospheric effects into meshes.
- Asset budget targets are starting points, not guarantees. Test CPU/GPU costs and mobile with actual game builds.

## Queue
| Order | Asset | Approx. size (m) | Target triangles | Special notes |
|---|---|---|---:|---|
| 01 | Small cottage | 4.8 × 4.4 × 4.5 | 1,500–3,000 | Style reference; LOD1, collision hull; fixed exterior door. |
| 02 | Medium cottage | 6 × 5 × 5.5 | 2,500–4,000 | Distinct asymmetrical silhouette, same material palette; LOD1 and collider. |
| 03 | Carpenter workshop | 6 × 4 × 4.5 | 2,500–4,000 | Open covered work area, separately placeable workbench and quest location. |
| 04 | Windmill | 5 × 5 × 8 | 2,500–4,000 | Blade mesh separated and pivot centered on axle; animate in game. |
| 05 | Wooden fence | 2 × 0.2 × 0.85 | 80–250 | Reusable straight module; corner/end variants can follow. |
| 06 | Street lantern | 0.5 × 0.5 × 2.1 | 200–500 | Emissive glass; actual local lights budgeted at runtime. |
| 07 | Wooden crate | 0.7 × 0.7 × 0.7 | 100–300 | Repeated instance; cheap optional box collider. |
| 08 | Wooden barrel | 0.65 × 0.65 × 0.85 | 100–300 | Staves suggested with material/geometry; capsule or cylinder collision. |
| 09 | Broken bridge | 5 × 1.5 × 1 | 600–1,500 | Same placement origin and endpoints as repaired bridge; no continuous collider over gap. |
| 10 | Repaired bridge | 5 × 1.5 × 1 | 600–1,500 | Match broken variant; simplified walkable collider. |
| 11 | Cave entrance | 3.5 × 2 × 3 | 500–1,500 | Genuine open passage, separate rock collision; interior chunks separate. |
| 12 | Ember fox character | 0.7 × 0.35 × 0.5 | 2,000–4,000 | Stylized friendly quadruped; clean topology, skeleton and idle/walk/run/curious/reaction motion. Separate character QA. |

## Sequence beyond this queue
Modular ground/riverbank & hills, small/large rocks and cave chambers; village signposts, well, benches, carts and prop variants; quest materials and guardian shrine; Lumi and other NPC characters after gameplay systems are proven. Use existing 30 environment and vegetation assets; do not duplicate them unnecessarily.

## Runtime placement for cottage 01
Main model exterior-only with fixed entrance; use a separate interaction anchor near front door if desired. Foundation and walls have a matching simple collider. All variants share the same origin and actual dimensions. Place the collider independently (hidden) and switch visual LOD based on camera distance using hysteresis. Suggested initial distances: detailed LOD0 up to 20m, LOD1 beyond 20m; tune for actual rendering scale, visibility, and device. Game-facing world scale and terrain clearance require actual playtesting. 
