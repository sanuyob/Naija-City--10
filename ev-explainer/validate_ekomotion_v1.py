#!/usr/bin/env python3
"""Re-import GLB and validate the EkoMotion V1 game handoff."""
import bpy,sys,json
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
if len(args)<3: raise SystemExit("usage: -- source.blend asset.glb report.json")
blend,glb,report=map(Path,args[:3])
if not blend.is_file() or not glb.is_file(): raise SystemExit("Missing .blend or .glb output")
if tuple(bpy.app.version)<(5,2,0): raise SystemExit("Blender 5.2+ required")
issues=[]
required=["EV_BODY_SHELL","EV_GREENHOUSE_FRAME","wheel_FL","wheel_FR","wheel_RL","wheel_RR","THRUSTER_FX_L","THRUSTER_FX_R"]
for name in required:
    if bpy.data.objects.get(name) is None: issues.append("source missing "+name)
body=bpy.data.objects.get("EV_BODY_SHELL")
body_dims=None
if body:
    pts=[body.matrix_world @ Vector(c) for c in body.bound_box]
    body_dims=[max(p[i] for p in pts)-min(p[i] for p in pts) for i in range(3)]
    if not 4.9<=body_dims[1]<=5.3: issues.append("body length outside 4.9-5.3m")
    if not 1.9<=body_dims[0]<=2.2: issues.append("body width outside 1.9-2.2m")
deps=bpy.context.evaluated_depsgraph_get(); tris=0; mesh_count=0; src_object_tris=[]
for ob in bpy.data.objects:
    if ob.type=="MESH" and not ob.name.startswith("COLLISION_"):
        mesh_count+=1; ev=ob.evaluated_get(deps); me=ev.to_mesh()
        obj_tris=sum(max(0,len(p.vertices)-2) for p in me.polygons)
        tris+=obj_tris
        src_object_tris.append({"object":ob.name,"triangles":obj_tris})
        ev.to_mesh_clear()
if tris>40000: issues.append(f"source visual triangle budget exceeded: {tris}")
# Verify the exported file independently in a clean scene.
bpy.ops.wm.read_factory_settings(use_empty=True)
try:
    bpy.ops.import_scene.gltf(filepath=str(glb))
except Exception as exc:
    issues.append("GLB re-import failed: "+str(exc))
names={o.name for o in bpy.data.objects}
for name in required:
    if name not in names: issues.append("GLB missing "+name)
glb_tris=sum(sum(max(0,len(p.vertices)-2) for p in o.data.polygons) for o in bpy.data.objects if o.type=="MESH")
result={"status":"PASS" if not issues else "FAIL","blender_version":bpy.app.version_string,
 "body_dimensions_m":body_dims,"source_mesh_objects":mesh_count,"source_evaluated_triangles":tris,"largest_source_meshes":sorted(src_object_tris,key=lambda x:x["triangles"],reverse=True)[:20],
 "glb_mesh_objects":sum(o.type=="MESH" for o in bpy.data.objects),"glb_triangles":glb_tris,
 "required_nodes":required,"issues":issues}
report.parent.mkdir(parents=True,exist_ok=True); report.write_text(json.dumps(result,indent=2),encoding="utf-8")
print("EKOMOTION_VALIDATION",json.dumps(result),flush=True)
if issues: raise SystemExit(1)
