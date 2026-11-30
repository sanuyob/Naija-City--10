# Naija City district building asset library

Source: Grab3D official building model pages and download endpoints (`https://grab3d.com/models/buildings/`). All 22 source models used by Stage 08P are released under CC0 1.0 Universal, including commercial use; the source licence text for each model is retained beside the asset's manifest in this folder. The authoritative general licence is https://grab3d.com/license/.

Runtime delivery uses local GLB files under `public/assets/buildings/grab3d/` so gameplay does not require a live third-party network request. For each model, the full GLB is retained. Where an official lightweight GLB exists, that version is used for distant/mobile rendering. Where Grab3D did not provide a separate lightweight GLB, the full model's embedded texture images were resized to a maximum 1024px with glTF Transform; geometry is unchanged in those fallback variants. Original full-resolution GLBs are retained. The per-model `*-manifest.json` source metadata is copied alongside this README.

All imported assets are 3D building model downloads, not PlayCanvas-created block meshes. PlayCanvas only places, scales, streams and collides against these downloaded models.

Optional paid references (not downloaded): Fab Modular Modern City Buildings, Fab Modular Urban Building Pack, Unity City Pack – Modular and Tileable, CGTrader Modern Apartment Building Kit, and other current paid marketplace packs. These require a valid purchase/entitlement; this library does not bypass payment or marketplace access controls.
