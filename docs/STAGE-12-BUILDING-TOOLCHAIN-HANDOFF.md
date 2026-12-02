# Stage 12 — Building toolchain handoff

**Branch:** `feature/stage-12-building-toolchain-handoff`  
**Depends on:** Stage 09 planning baseline, stacked on PR #37 / PR #36  
**Status:** handoff prepared; Houdini generation, Plannr refinement and Mesh Editor finishing are still pending.

## Approved pipeline

1. **BuildGen — structural generation.** Use the actual Houdini HDA repository: [AlexKorotkin-creator/BuildingGenerator](https://github.com/AlexKorotkin-creator/BuildingGenerator). It builds the outline-based structural shell, storey stack, slabs, columns, stairs/shafts, roof and collision in Houdini 21.0 + Unreal Engine 5.8.
2. **Plannr Construction — architectural refinement.** Use [Plannr Modeller](https://github.com/MatthiasDM/plannr-modeller) with the [Construction plugin](https://github.com/MatthiasDM/plannr-plugins/tree/main/construction). Six native semantic project seeds are provided in `assets/stage-12/plannr/`; each uses the documented `construction.room`, `construction.opening`, `construction.roof` and `construction.stair` entity contracts.
3. **Mesh Editor — asset finishing.** Use [peer2p/mesheditor](https://github.com/peer2p/mesheditor) to clean topology, validate normals, unwrap UVs, consolidate PBR materials, produce separate full/low detail GLBs, simplify the delivery collision and export self-contained glTF 2.0 binary files.
4. **Naija City — runtime integration.** The existing `src/stage-08p-building-overhaul.js` already consumes Stage 09 model manifests and supports `url`, `lowUrl`, `nativeSize`, placements and per-part `collisionBoxes`. The Stage 12 importer keeps those contracts and swaps the approved GLBs into the same runtime URLs only after all 12 files validate.

## Important BuildGen repository correction

The Stage 09 PR text currently points at `ctrl-cheeb-del/buildgen`. Its README describes MistralVerse, not the Houdini/Unreal building HDA. For this pipeline use [AlexKorotkin-creator/BuildingGenerator](https://github.com/AlexKorotkin-creator/BuildingGenerator), which documents Houdini 21.0, Unreal Engine 5.8 and the Houdini Engine plugin. The native HDA has **not** been launched or cooked in this task.

## Handoff files

- `assets/stage-12/buildgen/stage-12-buildgen-inputs.json`: six footprints, generation units, storey heights, HDA parameter mapping and operator sequence. It is an operator input sheet, **not** an executable Houdini project.
- `assets/stage-12/plannr/*.plannr.json`: six native semantic Construction-plugin seeds using metre coordinates and Y-up.
- `assets/stage-12/mesh-editor/acceptance-checklist.json`: export contract for full/low GLBs.
- `assets/stage-12/building-workorders.json`: source-of-truth status and asset identifiers.
- `scripts/import-stage-12-building-assets.mjs`: imports a complete approved full/low export set into the existing Stage 09 loader paths.
- `scripts/verify-stage-12-building-handoff.mjs`: checks work-order, Plannr seed, Stage 09 manifest and loader contract consistency.

## Interoperability boundary

The BuildGen HDA cooks in Houdini/Unreal. Plannr is its own Rust-backed modeller with semantic Construction entities and its own GLB export. No automatic BuildGen-HDA-to-Plannr-project converter has been verified. The supplied Plannr documents therefore carry the architectural room/opening/roof intent for a deliberate dimension-matched refinement pass; do not claim a direct one-click import. Reconcile the Plannr model to the BuildGen shell, then export from Plannr for Mesh Editor.

## BuildGen operator requirements

Use Houdini 21.0 Indie/commercial, Unreal Engine 5.8 and Houdini Engine. The upstream guide states Apprentice does not provide the Houdini Engine capability required for this HDA. Start the shared-memory Houdini session first, then connect Unreal; place block-source actors before the generator, assign the contour before creating side slots, and set the side count before block slot assignment. Assign sources while cooking is paused. Generate stairs/shafts before freezing columns and set collision wall thickness before freezing blocks. See the upstream README and parameter reference for full controls.

## Mesh Editor export inbox and importer

Place all twelve exports here:

```
assets/stage-12/mesh-editor-exports/
  full/<slug>.glb
  low/<slug>.glb
```

All six full-detail and all six low-detail files must be present before import. The importer validates GLB 2.0 headers/chunks, mesh primitives, POSITION/NORMAL/TEXCOORD_0, indices, PBR materials, embedded image references and lower low-detail triangle counts. It validates the whole batch before replacing runtime files. A missing or incomplete inbox results in a clear pending message and no runtime asset replacement.

Runtime destinations are the existing Stage 09 manifest paths under `public/assets/buildings/stage-09/`; the manifest records full URL, low URL and byte counts. The existing loader remains the runtime consumer. The source generator will recreate its prototype models on the next build, so the importer runs immediately after `assets:09` in `dev`, `build` and `verify`, reapplying approved exports every time.

## Scope exclusions

NPC systems are explicitly out of scope. No NPC, pedestrian, dialogue, voice, traffic AI, behaviour tree or character simulation file should be changed in Stage 12.

## Honest status

Prepared: six work orders, native Plannr seed documents, BuildGen operator-input sheet, Mesh Editor acceptance checklist, GLB batch importer and contract test.  
Pending: native Houdini/Unreal generation, Plannr app refinement/export, Mesh Editor full/low export, physical Android profile and visual approval. No final building GLBs are claimed in this branch.
