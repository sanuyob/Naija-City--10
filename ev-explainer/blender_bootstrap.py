"""Start both selected Blender add-ons inside a real Blender UI event loop under Xvfb."""
import bpy, os, sys, traceback
addon_dir = os.path.join(os.path.expanduser("~"), ".config", "blender", "5.0", "scripts", "addons")
if addon_dir not in sys.path:
    sys.path.insert(0, addon_dir)
print("EV_BOOT_ADDON_DIR", addon_dir, flush=True)
try:
    bpy.ops.preferences.addon_enable(module="blender_mcp")
    scene = bpy.context.scene
    scene.blendermcp_port = 9876
    scene.blendermcp_auto_start_server = True
    print("MCP_FOR_BLENDER_ENABLED", flush=True)
except Exception:
    traceback.print_exc()
    raise
try:
    bpy.ops.preferences.addon_enable(module="bl_bridge")
    print("BL_MCP_BRIDGE_ENABLED", flush=True)
except Exception:
    traceback.print_exc()
    raise
print("EV_DUAL_MCP_BOOTSTRAP_COMPLETE", bpy.app.version_string, flush=True)
