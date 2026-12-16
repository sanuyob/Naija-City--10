# EkoMotion V1 Blender redesign

This work is isolated on feature/ekomotion-v1-redesign-2026-12-17. It does not overwrite main, the existing naija-city-sedan.glb, or the Ara model.

## Skill packs included

Proyecto 26 skills: vehicle-artist, hard-surface, blender-mcp-workflow.
EL4CTEO skills: blender-hardsurface-modeling, blender-game-optimization, blender-export-pipelines, blender-asset-qa.

The specialist SKILL.md files are mirrored into both .claude/skills/ and .agents/skills/ for Claude Code and Codex. Original MIT notices are kept under vendor/blender-skills/.

Upstream repositories:
- https://github.com/proyecto26/blender-ai-plugin
- https://github.com/EL4CTEO/blender-skills

## Design target

A premium futuristic electric grand-tourer: low front nose, wide shoulders, sculpted front fenders, fastback glasshouse, panoramic roof, believable panel breaks, aero turbine wheels, detailed underbody and twin thrusters integrated into the rear diffuser.

The body is a continuous lofted surface built from longitudinal stations. The cabin is a separate loft. Windows, fascias, lighting, wheels and propulsion assemblies remain separately named.

## Stable game attachment names

- wheel_FL, wheel_FR, wheel_RL, wheel_RR: independent wheel pivots.
- THRUSTER_FX_L, THRUSTER_FX_R: rear effect anchors directed along +Y.
- EV_BODY_SHELL: main body shell.

The exported GLB keeps these names. PlayCanvas integration and handling checks must pass before the new model is selected by the game.

## Preservation

The earlier Blender branch stored procedural source, not the previous rendered .blend output. This redesign builds a clean editable replacement on a separate branch. Existing source and live game assets remain untouched.
