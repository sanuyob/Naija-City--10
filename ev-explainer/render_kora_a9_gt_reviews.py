#!/usr/bin/env python3
"""Render KORA A9 GT product-review views and a light turntable preview.

This runs after the editable .blend and game GLB are already saved and validated.
It does not modify or resave the source vehicle.
"""
import bpy, math, os, json
from pathlib import Path
from mathutils import Vector

OUT=Path(os.environ.get("KORA_OUTPUT",Path.cwd()/"kora-a9-gt-output")).resolve()
BLEND=OUT/"KORA_A9_GT.blend"
if not BLEND.is_file():
    raise SystemExit("KORA_A9_GT.blend not found; build stage must run first.")
bpy.ops.wm.open_mainfile(filepath=str(BLEND))
scene=bpy.context.scene
cam=scene.camera
if cam is None:
    raise SystemExit("Saved KORA scene has no review camera.")
def look_at(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()

# Product renders: preserve high image resolution, lower sample count for reliable cloud rendering.
scene.render.engine="BLENDER_EEVEE"
try: scene.eevee.taa_render_samples=32
except Exception: pass
try: scene.eevee.use_raytracing=True
except Exception: pass
scene.render.resolution_x,scene.render.resolution_y=1440,810
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGBA"
scene.render.film_transparent=False
scene.view_settings.view_transform="AgX"
views={
 "hero":((5.8,-7.9,3.45),(0,0,.88)),
 "front":((0,-9.0,2.15),(0,0,.86)),
 "rear":((0,9.2,2.2),(0,0,.86)),
 "side":((9.5,0,2.0),(0,0,.87)),
 "top":((0,0,10.5),(0,0,.4)),
 "front_three_quarter":((6.25,-7.8,3.15),(0,0,.87)),
 "rear_three_quarter":((6.35,7.8,3.1),(0,0,.87)),
 "low_front_three_quarter":((6.6,-8.0,1.65),(0,0,.82))
}
review_dir=OUT/"reviews"
review_dir.mkdir(parents=True,exist_ok=True)
for name,(location,target) in views.items():
    cam.location=location
    look_at(cam,target)
    scene.render.filepath=str(review_dir/(name+".png"))
    bpy.ops.render.render(write_still=True)

# Smaller 24-frame presentation preview. This changes only preview sampling, never model geometry.
scene.render.resolution_x,scene.render.resolution_y=640,360
try: scene.eevee.taa_render_samples=12
except Exception: pass
for frame in range(24):
    theta=2*math.pi*frame/24
    cam.location=(8.2*math.sin(theta),-8.2*math.cos(theta),2.75)
    look_at(cam,(0,0,.86))
    scene.render.filepath=str(OUT/"turntable_frames"/f"frame_{frame+1:03d}.png")
    bpy.ops.render.render(write_still=True)

report={
 "status":"REVIEW_RENDERED",
 "static_views":sorted(p.name for p in review_dir.glob("*.png")),
 "turntable_frames":24,
 "preview_sampling":"12 Eevee TAA samples; independent of exported model geometry"
}
(OUT/"review_render_metadata.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
print("KORA_A9_GT_REVIEWS_COMPLETE",json.dumps(report),flush=True)
