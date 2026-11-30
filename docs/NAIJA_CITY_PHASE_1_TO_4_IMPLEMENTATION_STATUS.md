# Naija City — Phase 1–4 implementation status

Updated: 2026-11-28

This note describes the code present on the working branch
`work/mobile-loadout-drone-cctv-phase-02-03`. It distinguishes implemented
features from items that still need assets, integration or device testing.

## Phase 1 — existing world

### NPC clothing
- The committed 64-character NPC library validates with 361 fitted garment
  meshes and 13-joint rigs.
- The sanitation cleaner outfit was checked in Chromium: seven visible,
  skinned garment parts; no browser errors.
- Outfit generation and asset validation remain separate from runtime streaming.

### Vehicle collision props
- Fourteen Stage 08C roadside bins and bollards are individually rendered and
  registered with Bullet as breakable props.
- A contact impulse of 1,600 or more triggers one-shot destruction. Weak
  contacts remain intact.
- Destruction removes the corresponding Bullet body and visual entity, emits a
  pooled collision effect once, and frees the collider's Ammo resources.
- This is a targeted destructible-prop set, not a fully destructible city.

### Vehicle entry
- The existing player sedan still supports the current entry/exit flow.
- The 50 district traffic vehicles (30 profile-defined cars) remain AI-driven
  scenery. They are not yet individually enterable or player-drivable.

## Phase 2 — loadout UI

- Tapping Ara's player-status/avatar control opens an equipment radial.
- The radial exposes the four actual field gadgets.
- Persistent GADGETS and WEAPONS trays are available above the quick slots.
- Quick slots activate their item; Scout Drone slot 4 now launches the drone.
- The Weapons tray intentionally reports that no weapon asset library or
  weapon runtime is connected on the cloned GitHub branch. It does not pretend
  weapons are functional.

## Phase 3 — scout drone and CCTV

- Drone deployment is available from the radial, quick slot and CCTV discovery
  prompt.
- The drone has horizontal movement, ascent/descent, yaw control, hover,
  battery/range telemetry and a 55 m operating radius.
- Drone motion is clipped by the player's world raycast so it stops before
  encountered geometry.
- Online CCTV cameras can be explicitly linked from the drone within 16 m.
  CCTV control suspends drone pilot input; closing the feed restores the
  in-flight drone view and controls.
- Camera archive entries are bounded local snapshots of camera pose and nearby
  NPC/vehicle activity. They are not recorded video or a video replay.

## Phase 4 — CCTV discovery foundation

- An online camera within 18 m of Ara triggers a compact HUD discovery prompt
  with camera name, district, distance and a relative direction cue.
- The prompt supports DEPLOY DRONE and IGNORE.
- The drone displays a separate HACK CCTV action only when a camera is within
  the 16 m link distance.
- Full off-screen screen-space markers, observation-cone alerts and camera
  pooling/streaming optimization remain further work.

## Verification

Passed in the new Box workspace:
- Field equipment, CCTV, NPC, district traffic, district activity and Stage
  08L/08M unit tests.
- NPC asset validation: 64 files, 0 errors, 0 warnings, 361 garment meshes.
- NPC outfit visual smoke in Chromium.
- Mobile loadout/drone/CCTV/discovery smoke at 844×390.
- Breakable-prop browser smoke: one strong impact removed one prop and collider,
  emitted one collision effect, and the vehicle reversed clear without a
  duplicate event.
- Stage 08L and Stage 08M runtime browser tests.
- Production-preview browser test.
- Full existing `npm run test:browser` suite completed successfully.
- `npx vite build` completed successfully. The game bundle is about 1.72 MiB minified (about 477 KiB gzip). The analyzer
  budget is set to 1.75 MiB raw / 490 KiB gzip, leaving a small headroom; further
  code splitting and mobile-size reduction remain recommended.

Verification limitations:
- Browser tests use Chromium with software WebGL; no physical Android handset
  test was run.
- `npm run verify` is currently blocked in this Box by the missing native
  `ktx` command required by the KTX2 asset-generation step. This is separate
  from the successful Vite production build and browser suites.

## Important workspace note

The new Box started empty. This branch was cloned from the committed GitHub
feature branch. Uncommitted files that existed only in the previous Box were
not available to this workspace and were not overwritten or silently assumed
to be recovered.
