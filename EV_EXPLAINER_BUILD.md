# EV Blender MCP build branch

This branch is isolated from the live Naija City branch. It contains the first procedural master-scene build script for the electric-car explainer.

## Intended MCP execution
1. Start Blender with the **mcp-for-blender** add-on from https://github.com/ahujasid/mcp-for-blender.
2. Start the **bl-mcp** bridge add-on from https://github.com/asedias/bl-mcp.
3. Use Blender MCP `execute_blender_code` to execute `scripts/build_ev_car.py`.
4. Use bl-mcp `status`, `measure`, `check_mesh`, `check_symmetry`, `check_contacts`, `find_floating`, `assert_spec`, and `render_sheet` to inspect.
5. Produce preview animations and stop for user approval before final rendering.

The script creates a 4.55 m body shell, battery modules, inverter, PMSM motor/stator/rotor, reduction gears, differential, half-shafts, wheels, studio lighting, camera, and keyed motion/energy-flow guides.

Important: this is a first geometry blockout, not a finished production vehicle. The gear-tooth engagement, stator/rotor clearances, tire-road contact, and animation mechanics must pass bl-mcp checks and be corrected before approval. The current branch commit only stages the build script; it does not claim a Blender scene has already been executed.
