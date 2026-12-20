# Issue #45: material physics and environmental scenery

## Shared profile registry

`src/material-physics-registry.js` is the authoritative runtime source for
surface/material physics, mass defaults, damping, collision response, audio and
VFX response, wear resistance, break-state visuals, and environmental eligibility.
The registry validates every profile at module initialization; unknown families
fail explicitly. `laterite`, `road`, and `pavement` are aliases for `dirt`,
`asphalt`, and `concrete`.

| Family | Friction | Restitution | Density kg/m3 | Default mass kg | Damping linear/angular | Collision | Env. breakable |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| asphalt | 1.00 | .01 | 2300 | 0 | 0 / 0 | static | no |
| concrete | .82 | .01 | 2400 | 0 | 0 / 0 | static | no |
| grass | .72 | .01 | 1050 | 0 | 0 / 0 | static | no |
| wet | .48 | .02 | 1000 | 0 | 0 / 0 | static | no |
| metal | .70 | .08 | 7850 | 18 | .12 / .20 | static until activated | yes |
| dirt | .68 | .015 | 1650 | 0 | 0 / 0 | static | no |
| wood | .62 | .06 | 650 | 16 | .16 / .24 | static until activated | yes |
| plastic | .58 | .04 | 950 | 12 | .20 / .28 | static until activated | yes |
| glass | .42 | .03 | 2500 | 8 | .18 / .26 | static until activated | yes |
| stone | .78 | .015 | 2600 | 0 | 0 / 0 | static until activated | yes |
| soil | .64 | .01 | 1500 | 0 | 0 / 0 | static | no |
| foliage | .40 | 0 | 450 | 0 | 0 / 0 | static | no |
| sand | .55 | .01 | 1600 | 0 | 0 / 0 | static | no |
| fabric | .45 | 0 | 300 | .6 | .12 / .18 | static until activated | yes |
| water | .25 | 0 | 1000 | 0 | 0 / 0 | static | no |
| vehicle | .85 | .02 | 1200 | 820 | .025 / .18 | dynamic | no |
| character | .24 | 0 | 980 | 72 | .02 / .04 | dynamic | no |
| ragdoll | .82 | .015 | 980 | 8 | .07 / .88 | dynamic | no |

Activated mass is explicitly available per profile as well. Audio footstep
responses and dust/debris material tints are resolved from the same profile.
Player/world static colliders, the sedan, and ragdoll bodies now read their
friction, restitution, mass, and damping from this registry.

## Environmental destructibility

`src/environmental-destructibility.js` owns the validated prop state machine:
`intact -> damaged -> broken -> intact` (maintenance restoration). Only
explicitly registered static props in `street-furniture`, `roadside-object`,
`loose-scenery`, or `decoration` classes and eligible material families can
transition. Player/NPC/vehicle actors and static roads/buildings/terrain are
never eligible. The Stage 08C authored list currently registers 66 approved
street-furniture colliders; all begin as mass-zero Bullet bodies.

Supported transition causes are vehicle impact, weather wear, and harmless
world-state changes. Weapon/attack/explosive causes are rejected. Effects are
gated to visible/enabled props within 55 m, with distance/frustum LODs (6, 3,
or 0 fragments). Limits are 12 active debris bodies, 36 retained reusable
fragment/body slots, and 8 simultaneous fragment effects. Fragments expire
after 3.1 physics seconds, return to the pool, and can be removed immediately
when restoring a prop. Materials, Bullet bodies, and entity pools are released
when vehicle physics is destroyed. Stage scenery keeps its mass-zero collider
until an approved transition; city/building/road meshes are not turned into
continuous rigid-body simulation.

## Performance changes and measurements

The contact pass now skips Bullet manifolds without a registered breakable
body, reuses its contact map and bounded sample ring, and no longer allocates
an array of body candidates per manifold. Debris entities, shapes, bodies and
render materials are reused; the per-step debris update no longer clones its
active list or constructs a quaternion for every fragment. VFX dust tint lookup
is precomputed and reuses pooled material colors instead of allocating two
colors and a surface-color object for every emitted particle.

Before these changes, `npx vite build` reported an 1,819.7 kB largest minified
chunk. `npm run analyze:bundle` measured 1,917.9 KiB raw and 545.6 KiB gzip
total, already above the repository's existing budgets (1,910 KiB and 544 KiB);
its largest chunk was 1,777 KiB raw / 493.2 KiB gzip, above the 1,770 KiB /
492 KiB limits.

The pre-change Stage 08F sample from headless Linux Chromium 159 / SwiftShader
at 844x390 reported 133.3 ms average, 50 ms p50, 333.3 ms p95, 1.1 ms average
CPU update, 26.4 ms average CPU render, 1,041.5 average draw calls, 290.0 MiB
average tracked GPU resources, and 953.7 MiB reported JavaScript heap.

The post-change cloud-browser sample at the same viewport reported 79.2 ms
average, 49.9 ms p50, 150 ms p95, 2.35 ms average CPU update, 20.9 ms average
CPU render, 1,041.5 average draw calls, 289.7 MiB average tracked GPU
resources, and 953.7 MiB reported JavaScript heap. It contained only four
samples over 4.94 seconds, so it is not a reliable before/after benchmark:
average and p95 frame time were lower, CPU update was higher, heap/draw calls/
GPU resources were effectively unchanged. These are cloud-browser /
SwiftShader measurements only, not Android device or mobile GPU benchmarks.
No physical Android device was available.

The direct Vite production build succeeds, but `npm run analyze:bundle` does
not meet the repository's existing limits. It measured 1,930.9 KiB total /
550.1 KiB gzip and a largest chunk of 1,790.1 KiB / 497.7 KiB gzip, versus
limits of 1,910 / 544 KiB total and 1,770 / 492 KiB largest. The pre-change
analyzer also exceeded those limits (1,917.9 / 545.6 KiB total and 1,777 /
493.2 KiB largest), but this implementation increases bundle size by 13.0 KiB
raw / 4.5 KiB gzip total and by 13.1 KiB raw / 4.5 KiB gzip in the largest
chunk. This remains a known regression to resolve.

## Tests

`npm run test:issue-45` passes profile validation, environmental state/budget/
restoration tests, and a fixture-backed audit of Stage 08C static colliders
(124 static proxies, 66 eligible scenery props, 12-body cap). The Gangster
browser smoke passes with a 70-bone/36-skinned-mesh rig and 94 animations; it
now enters through the real intro button and drives grounded locomotion until
both foot-placement and footstep contacts are observed.

The field-equipment, district-vehicle traffic, district-NPC, and pulse-target
geometry regressions pass. `npm run verify` and `npm run build` stop in the
Stage 08F asset generator because this environment cannot resolve
`ambientcg.com` (`ENOTFOUND`); the direct `npx vite build` succeeds. The
Stage 10 debris browser smoke remains unverified: an off-frustum impact
correctly reported low LOD and suppressed fragments, while repeat runs crashed
the local headless Chromium target before cleanup assertions. The
pulse-caster geometry test passes, but its browser smoke times out waiting for
the game/pulse system readiness condition; the vehicle-parkour browser
regression also reports `Target crashed`. These browser results are not
established as pre-existing or introduced. The browser limitations and
analyzer regression remain open issues.
