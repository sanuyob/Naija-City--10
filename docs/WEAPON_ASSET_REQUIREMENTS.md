# Weapon asset handoff — Naija City

The checked-out project branch contains no weapon model files. A repository-wide
search found no weapon GLB/GLTF/FBX or weapon texture set, so no real model can
be mounted or validated yet. Do not replace missing models with cube meshes or
claim placeholder art is a connected weapon asset.

## Required handoff

Provide the original weapon assets (or a ZIP containing them) in GLB format,
preferably one file per item, with any textures embedded. FBX is acceptable only
if it is converted to GLB before runtime. Keep each model reasonably low-poly
for mobile, use PBR materials, and include an agreed local forward/up axis and
mount origin. Include any separately authored animation clips if the asset
needs moving parts; otherwise the game can use simple stylized recoil/flash
visuals without mechanical animation.

Suggested repository layout:

- `public/assets/weapons/manifest.json`
- `public/assets/weapons/<weapon-id>.glb`

Each manifest entry should define a stable `id`, display `name`, `asset` path,
`mount` offset/rotation/scale, `cooldownSeconds`, `magazineSize`, and
`reserveAmmo`. The runtime should validate the file and metadata before making
an item selectable. Weapon actions in the game should remain stylized and
fictional rather than reproducing real-world operation.
