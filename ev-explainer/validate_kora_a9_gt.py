#!/usr/bin/env python3
"""Validate the KORA A9 GT Blender source and exported GLB handoff."""
import bpy,sys,json,struct
from pathlib import Path
from mathutils import Vector
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
if len(args)<3: raise SystemExit("usage: -- source.blend asset.glb report.json")
blend,glb,report=map(Path,args[:3])
if not blend.is_file() or not glb.is_file(): raise SystemExit("Missing KORA source or GLB")
if tuple(bpy.app.version)<(5,2,0): raise SystemExit("Blender 5.2+ required")

def inspect_glb_paint(path):
    raw=path.read_bytes()
    if len(raw)<20: raise ValueError("GLB is too small")
    magic,version,total=struct.unpack_from("<4sII",raw,0)
    if magic!=b"glTF" or version!=2 or total!=len(raw):
        raise ValueError("Invalid GLB header or length")
    offset=12
    document=None
    while offset<len(raw):
        length,kind=struct.unpack_from("<II",raw,offset)
        offset+=8
        chunk=raw[offset:offset+length]
        offset+=length
        if kind==0x4E4F534A:
            document=json.loads(chunk.rstrip(b" \\t\\r\\n\\0"))
            break
    if document is None: raise ValueError("GLB JSON chunk not found")
    materials=document.get("materials",[])
    invalid_texcoords=[]
    def check_texcoords(value,location="$"):
        if isinstance(value,dict):
            for key,item in value.items():
                if key=="texCoord" and isinstance(item,(int,float)) and item<0:
                    invalid_texcoords.append(location+".texCoord")
                else:
                    check_texcoords(item,location+"."+key)
        elif isinstance(value,list):
            for index,item in enumerate(value):
                check_texcoords(item,f"{location}[{index}]")
    check_texcoords(document)
    if invalid_texcoords:
        raise ValueError("GLB contains invalid negative texture-coordinate indices: "+", ".join(invalid_texcoords))
    paint=next((m for m in materials if m.get("name")=="KORA A9 GT | deep Atlantic titanium metallic"),None)
    if paint is None: raise ValueError("KORA paint material missing from GLB")
    pbr=paint.get("pbrMetallicRoughness",{})
    expected=[0.008,0.055,0.072,1.0]
    actual=pbr.get("baseColorFactor")
    if actual is None or any(abs(a-b)>1e-5 for a,b in zip(actual,expected)):
        raise ValueError("KORA body-paint baseColorFactor was not preserved in GLB")
    if "KHR_materials_clearcoat" not in paint.get("extensions",{}):
        raise ValueError("KORA paint clearcoat missing from GLB")
    return {"baseColorFactor":actual,"metallicFactor":pbr.get("metallicFactor"),
            "roughnessFactor":pbr.get("roughnessFactor"),
            "clearcoat":paint["extensions"]["KHR_materials_clearcoat"]}

required=[
 "KORA_A9_GT_BODY","KORA_A9_GT_GREENHOUSE",
 "wheel_FL","wheel_FR","wheel_RL","wheel_RR",
 "THRUSTER_FX_L","THRUSTER_FX_R",
 "WINDSCREEN_FRONT","WINDSCREEN_REAR","PANORAMIC_ROOF_GLASS",
 "DASHBOARD_UPPER","CURVED_WIDE_OLED","SEAT_BASE_L","SEAT_BASE_R"
]
issues=[]
paint_export={}
try:
    paint_export=inspect_glb_paint(glb)
except Exception as exc:
    issues.append('GLB paint material check failed: '+str(exc))
for name in required:
    if bpy.data.objects.get(name) is None: issues.append("Source missing "+name)
body=bpy.data.objects.get("KORA_A9_GT_BODY")
dimensions=None
if body:
    deps=bpy.context.evaluated_depsgraph_get()
    ev=body.evaluated_get(deps)
    pts=[ev.matrix_world @ Vector(c) for c in ev.bound_box]
    dimensions=[max(p[i] for p in pts)-min(p[i] for p in pts) for i in range(3)]
    if not 5.0<=dimensions[1]<=5.35: issues.append("Body length outside 5.0–5.35m")
    if not 1.95<=dimensions[0]<=2.15: issues.append("Body width outside 1.95–2.15m")
for name in ["KORA A9 GT | deep Atlantic titanium metallic","KORA A9 GT | smoked laminated optical glass"]:
    if bpy.data.materials.get(name) is None: issues.append("Missing material "+name)
deps=bpy.context.evaluated_depsgraph_get()
triangles=0; meshes=0; detail=[]
for ob in bpy.data.objects:
    if ob.type=="MESH" and not ob.name.startswith("COLLISION_"):
        meshes+=1
        ev=ob.evaluated_get(deps); me=ev.to_mesh()
        count=sum(max(0,len(poly.vertices)-2) for poly in me.polygons)
        triangles+=count; detail.append({"object":ob.name,"triangles":count})
        ev.to_mesh_clear()
# No polygon ceiling: totals are recorded only.
bpy.ops.wm.read_factory_settings(use_empty=True)
try: bpy.ops.import_scene.gltf(filepath=str(glb))
except Exception as exc: issues.append("GLB re-import failed: "+str(exc))
names={o.name for o in bpy.data.objects}
for name in required:
    if name not in names: issues.append("GLB missing "+name)
glb_meshes=0; glb_tris=0
for ob in bpy.data.objects:
    if ob.type=="MESH":
        glb_meshes+=1
        glb_tris+=sum(max(0,len(p.vertices)-2) for p in ob.data.polygons)
result={
 "status":"PASS" if not issues else "FAIL",
 "asset":"KORA A9 GT","manufacturer":"KORA Mobility",
 "blender_version":bpy.app.version_string,"body_dimensions_m":dimensions,
 "source_mesh_objects":meshes,"source_evaluated_triangles":triangles,
 "glb_mesh_objects":glb_meshes,"glb_triangles":glb_tris,
 "triangle_budget_enforced":False,"required_nodes":required,
 "pbr_assets":["ambientCG Metal009","ambientCG Rubber004","Poly Haven Studio Small 03 HDRI"],
 "glb_paint_material":paint_export,
 "largest_source_meshes":sorted(detail,key=lambda x:x["triangles"],reverse=True)[:20],
 "issues":issues
}
report.parent.mkdir(parents=True,exist_ok=True)
report.write_text(json.dumps(result,indent=2),encoding="utf-8")
print("KORA_A9_GT_VALIDATION",json.dumps(result),flush=True)
if issues: raise SystemExit(1)
