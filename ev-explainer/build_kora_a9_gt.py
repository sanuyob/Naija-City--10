#!/usr/bin/env python3
"""KORA A9 GT premium fastback sedan. Blender 5.2+; front = -Y, up = +Z.

Run from a clean scene:
KORA_OUTPUT=/path/to/output blender -b --factory-startup --python build_kora_a9_gt.py

Game nodes: wheel_FL / wheel_FR / wheel_RL / wheel_RR
Thruster effect anchors: THRUSTER_FX_L / THRUSTER_FX_R
"""
import bpy, bmesh, math, os, json, struct
from pathlib import Path
from mathutils import Vector

if tuple(bpy.app.version) < (5,2,0):
    raise RuntimeError("Blender 5.2+ required")
startup_names = set(bpy.data.objects.keys())
if startup_names == {"Cube", "Camera", "Light"}:
    # --factory-startup keeps Blender's untouched default scene objects.
    # Remove only those exact defaults in this disposable build process.
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
elif startup_names:
    raise RuntimeError("Refusing to clear authored scene content: " + ", ".join(sorted(startup_names)))

OUT=Path(os.environ.get("KORA_OUTPUT",Path.cwd()/"kora-a9-gt-output")).resolve()
for p in ("reviews","turntable_frames"):
    (OUT/p).mkdir(parents=True,exist_ok=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.unit_settings.scale_length=1.0
scene.render.fps=12
scene.frame_start=1
scene.frame_end=48
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGBA"

def coll(name,parent=None):
    c=bpy.data.collections.new(name)
    (parent or scene.collection).children.link(c)
    return c
ROOT=coll("KORA_A9_GT")
BODY_COL=coll("01_Body_Surfacing",ROOT)
GLASS=coll("02_Glass_And_Greenhouse",ROOT)
WHEELS=coll("03_Wheel_Assemblies",ROOT)
LIGHTS=coll("04_Lighting",ROOT)
THRUSTERS=coll("05_Integrated_Thrusters",ROOT)
UNDER=coll("06_Underbody_And_Aero",ROOT)
COLLISION=coll("90_Collision_Proxies",ROOT)
STUDIO=coll("91_Studio_And_Review")
root=bpy.data.objects.new("KORA_A9_GT_Root",None)
ROOT.objects.link(root)
root.empty_display_type="PLAIN_AXES"

def move(obj,col):
    for old in list(obj.users_collection): old.objects.unlink(obj)
    col.objects.link(obj)
    return obj
def mat(name,color,metal=0,rough=.4,emission=None,power=0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Metallic"].default_value=metal
    p.inputs["Roughness"].default_value=rough
    if emission is not None:
        key="Emission Color" if "Emission Color" in p.inputs else "Emission"
        p.inputs[key].default_value=(*emission,1)
        p.inputs["Emission Strength"].default_value=power
    return m
PAINT=mat("KORA A9 GT | deep Atlantic titanium metallic",(.008,.055,.072),.88,.19)
DARK=mat("KORA A9 GT | satin graphite composite",(.012,.018,.022),.68,.25)
GLASS_M=mat("KORA A9 GT | smoked laminated optical glass",(.006,.022,.031),.20,.045)
RUBBER=mat("KORA A9 GT | performance tyre compound",(.008,.011,.013),.02,.72)
ALLOY=mat("KORA A9 GT | brushed forged alloy",(.40,.47,.51),.88,.25)
DARK_ALLOY=mat("KORA A9 GT | dark titanium anodising",(.035,.05,.06),.82,.24)
BRAKE=mat("KORA A9 GT | ceramic composite brake",(.10,.13,.15),.76,.30)
WHITE=mat("KORA A9 GT | cool white laser LED",(.72,.88,1),.12,.12,(.66,.86,1),4.0)
RED=mat("KORA A9 GT | red OLED rear light",(.52,.012,.025),.18,.12,(1,.006,.018),3.8)
CYAN=mat("KORA A9 GT | ion cyan light",(.015,.34,.55),.25,.12,(.01,.46,.95),3.4)
AMBER=mat("KORA A9 GT | amber indicator",(.88,.19,.025),.18,.2,(1,.12,.005),1.8)
CARBON=mat("KORA A9 GT | forged carbon fibre",(.012,.017,.021),.55,.27)

def set_input(bsdf,names,value):
    for name in names:
        if name in bsdf.inputs:
            bsdf.inputs[name].default_value=value
            return True
    return False

def build_automotive_paint(material):
    material.use_nodes=True
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    bsdf=nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value=(.008,.055,.072,1)
    bsdf.inputs["Metallic"].default_value=.88
    bsdf.inputs["Roughness"].default_value=.19
    set_input(bsdf,["Coat Weight","Clearcoat"],.68)
    set_input(bsdf,["Coat Roughness","Clearcoat Roughness"],.055)
    set_input(bsdf,["Anisotropic IOR Level","Anisotropic"],.15)
    tc=nodes.new("ShaderNodeTexCoord")
    flakes=nodes.new("ShaderNodeTexVoronoi")
    flakes.inputs["Scale"].default_value=420
    flakes.inputs["Randomness"].default_value=1
    links.new(tc.outputs["Generated"],flakes.inputs["Vector"])
    ramp=nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position=.015
    ramp.color_ramp.elements[0].color=(0,0,0,1)
    ramp.color_ramp.elements[1].position=.07
    ramp.color_ramp.elements[1].color=(1,1,1,1)
    links.new(flakes.outputs["Distance"],ramp.inputs["Fac"])
    mix=nodes.new("ShaderNodeMixRGB")
    mix.inputs[1].default_value=(.008,.055,.072,1)
    mix.inputs[2].default_value=(.065,.22,.28,1)
    links.new(ramp.outputs["Color"],mix.inputs[0])
    links.new(mix.outputs["Color"],bsdf.inputs["Base Color"])
    noise=nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value=280
    noise.inputs["Detail"].default_value=2
    links.new(tc.outputs["Generated"],noise.inputs["Vector"])
    bump=nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value=.035
    bump.inputs["Distance"].default_value=.0008
    links.new(noise.outputs["Fac"],bump.inputs["Height"])
    links.new(bump.outputs["Normal"],bsdf.inputs["Normal"])

def build_glass(material):
    material.use_nodes=True
    bsdf=material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value=(.006,.022,.031,1)
    bsdf.inputs["Metallic"].default_value=.20
    bsdf.inputs["Roughness"].default_value=.045
    set_input(bsdf,["Coat Weight","Clearcoat"],.92)
    set_input(bsdf,["Coat Roughness","Clearcoat Roughness"],.03)
    set_input(bsdf,["Transmission Weight","Transmission"],.06)
    set_input(bsdf,["IOR"],1.47)

def find_map(folder,token):
    if not folder.exists():return None
    items=[p for p in folder.rglob("*") if p.is_file() and p.suffix.lower() in (".jpg",".jpeg",".png",".tif",".tiff") and token.lower() in p.stem.lower()]
    return sorted(items)[0] if items else None

def apply_cc0_pbr(material,folder,metallic=None,roughness=None):
    if not folder.exists():return False
    nodes=material.node_tree.nodes
    links=material.node_tree.links
    bsdf=nodes.get("Principled BSDF")
    tc=nodes.new("ShaderNodeTexCoord")
    for token,space,socket,label in [
        ("Color","sRGB","Base Color","CC0 base colour"),
        ("Roughness","Non-Color","Roughness","CC0 roughness"),
        ("Metalness","Non-Color","Metallic","CC0 metalness")
    ]:
        path=find_map(folder,token)
        if path:
            image=bpy.data.images.load(str(path),check_existing=True)
            image.colorspace_settings.name=space
            node=nodes.new("ShaderNodeTexImage")
            node.image=image
            node.label=label
            links.new(tc.outputs["Generated"],node.inputs["Vector"])
            links.new(node.outputs["Color"],bsdf.inputs[socket])
    normal=find_map(folder,"NormalGL") or find_map(folder,"Normal")
    if normal:
        image=bpy.data.images.load(str(normal),check_existing=True)
        image.colorspace_settings.name="Non-Color"
        node=nodes.new("ShaderNodeTexImage")
        node.image=image; node.label="CC0 tangent-space normal"
        links.new(tc.outputs["Generated"],node.inputs["Vector"])
        normal_node=nodes.new("ShaderNodeNormalMap")
        normal_node.inputs["Strength"].default_value=.25
        links.new(node.outputs["Color"],normal_node.inputs["Color"])
        links.new(normal_node.outputs["Normal"],bsdf.inputs["Normal"])
    if metallic is not None:bsdf.inputs["Metallic"].default_value=metallic
    if roughness is not None:bsdf.inputs["Roughness"].default_value=roughness
    return True

build_automotive_paint(PAINT)
build_glass(GLASS_M)
PBR_ROOT=Path(os.environ.get("KORA_PBR_DIR",Path(__file__).resolve().parent/"assets"/"pbr"))
apply_cc0_pbr(ALLOY,PBR_ROOT/"Metal009",metallic=.86,roughness=.28)
apply_cc0_pbr(RUBBER,PBR_ROOT/"Rubber004",metallic=0.0,roughness=.74)

def assign(obj,m):
    if m: obj.data.materials.append(m)
    return obj
def mesh_obj(name,verts,faces,material,col,smooth=True):
    me=bpy.data.meshes.new(name+"_Mesh")
    me.from_pydata(verts,[],faces); me.validate(verbose=False)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); me.update()
    ob=bpy.data.objects.new(name,me); col.objects.link(ob); assign(ob,material)
    if smooth:
        for p in me.polygons: p.use_smooth=True
    return ob
def bevel(obj,width=.008,segments=3):
    if obj.type!="MESH" or width<=0:return obj
    b=obj.modifiers.new("HS | controlled edge radii","BEVEL")
    b.width=width; b.segments=segments; b.limit_method="ANGLE"; b.angle_limit=math.radians(28); b.harden_normals=True
    n=obj.modifiers.new("HS | weighted surface normals","WEIGHTED_NORMAL"); n.keep_sharp=True
    return obj
def cube(name,loc,dims,material,col,b=.015,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot)
    ob=bpy.context.object; ob.name=name; ob.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    move(ob,col); assign(ob,material)
    if b: bevel(ob,b,2)
    return ob
def cyl(name,loc,radius,depth,material,col,axis="Z",verts=64,b=.006):
    rot=(0,0,0) if axis=="Z" else ((0,math.pi/2,0) if axis=="X" else (math.pi/2,0,0))
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=radius,depth=depth,location=loc,rotation=rot)
    ob=bpy.context.object; ob.name=name; move(ob,col); assign(ob,material)
    if b: bevel(ob,b,2)
    for p in ob.data.polygons:p.use_smooth=True
    return ob
def torus(name,loc,major,minor,material,col,axis="X",major_segments=64,minor_segments=16):
    rot=(0,math.pi/2,0) if axis=="X" else ((math.pi/2,0,0) if axis=="Y" else (0,0,0))
    bpy.ops.mesh.primitive_torus_add(major_segments=major_segments,minor_segments=minor_segments,
      major_radius=major,minor_radius=minor,location=loc,rotation=rot)
    ob=bpy.context.object; ob.name=name; move(ob,col); assign(ob,material)
    for p in ob.data.polygons:p.use_smooth=True
    return ob
def pipe(name,points,radius,material,col):
    data=bpy.data.curves.new(name+"_Curve","CURVE"); data.dimensions="3D"; data.resolution_u=16
    data.bevel_depth=radius; data.bevel_resolution=4
    s=data.splines.new("BEZIER"); s.bezier_points.add(len(points)-1)
    for bp,co in zip(s.bezier_points,points):
        bp.co=co; bp.handle_left_type="AUTO"; bp.handle_right_type="AUTO"
    ob=bpy.data.objects.new(name,data); col.objects.link(ob); assign(ob,material)
    return ob
def parent_keep_world(obj,parent):
    m=obj.matrix_world.copy(); obj.parent=parent; obj.matrix_world=m
def interp(stations,y):
    if y<=stations[0][0]:return list(stations[0][1:])
    if y>=stations[-1][0]:return list(stations[-1][1:])
    i=0
    while i<len(stations)-2 and y>stations[i+1][0]:i+=1
    p0,p1,p2,p3=stations[max(0,i-1)],stations[i],stations[i+1],stations[min(len(stations)-1,i+2)]
    t=(y-p1[0])/(p2[0]-p1[0]); out=[]
    for k in range(1,len(p1)):
        a,b,c,d=p0[k],p1[k],p2[k],p3[k]
        out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
    return out
def loft(name,stations,col,material,samples=72,arch=False):
    # Ring walks across the undertray, up the flank and across the crown.
    ring=[(0,0),(.22,0),(.44,0),(.63,.006),(.78,.018),(.88,.045),(.95,.10),(.985,.18),
          (1,.29),(1.012,.42),(1.014,.56),(1.008,.68),(.99,.79),(.965,.88),(.92,.945),
          (.84,.975),(.73,.992),(.60,1.002),(.43,1.009),(.22,1.014),(0,1.016),
          (-.22,1.014),(-.43,1.009),(-.60,1.002),(-.73,.992),(-.84,.975),(-.92,.945),
          (-.965,.88),(-.99,.79),(-1.008,.68),(-1.014,.56),(-1.012,.42),(-1,.29),
          (-.985,.18),(-.95,.10),(-.88,.045),(-.78,.018),(-.63,.006),(-.44,0),(-.22,0)]
    verts=[]; faces=[]; y0,y1=stations[0][0],stations[-1][0]; n=len(ring)
    for i in range(samples):
        y=y0+(y1-y0)*i/(samples-1)
        w,bottom,side,shoulder,top=interp(stations,y)
        if arch:
            for wy in (-1.48,1.48):
                d=abs(y-wy)
                if d<.54:
                    arch_z=.43+.515*math.sqrt(max(0,1-(d/.54)**2))
                    side=max(side,arch_z)
        for sx,level in ring:
            if level<=.45:
                t=level/.45; z=bottom+(side-bottom)*(t*t*(3-2*t))
            elif level<=.72:
                t=(level-.45)/.27; z=side+(shoulder-side)*(t*t*(3-2*t))
            else:
                t=min(1.0,(level-.72)/.295); z=shoulder+(top-shoulder)*(t*t*(3-2*t))
            verts.append((sx*w,y,z))
    for i in range(samples-1):
        for j in range(n):
            a=i*n+j; b=i*n+(j+1)%n; faces.append((a,b,b+n,a+n))
    faces.append(tuple(range(n-1,-1,-1)))
    base=(samples-1)*n; faces.append(tuple(base+j for j in range(n)))
    return mesh_obj(name,verts,faces,material,col,True)

# Primary sedan body: true lofted surface, not stacked cube primitives.
BODY_STATIONS=[
 (-2.58,.48,.425,.52,.63,.76),(-2.51,.63,.405,.55,.78,.91),
 (-2.38,.77,.39,.56,.93,1.015),(-2.18,.90,.38,.555,1.035,1.11),
 (-1.92,.985,.375,.55,1.105,1.175),(-1.66,1.015,.375,.625,1.13,1.19),
 (-1.42,1.025,.375,.69,1.145,1.20),(-1.08,1.025,.375,.57,1.125,1.18),
 (-.55,1.025,.375,.535,1.115,1.17),(.15,1.02,.375,.53,1.115,1.17),
 (.82,1.015,.38,.545,1.13,1.18),(1.25,1.015,.38,.645,1.145,1.195),
 (1.50,1.00,.385,.69,1.135,1.185),(1.82,.975,.39,.575,1.11,1.155),
 (2.12,.92,.405,.55,1.075,1.125),(2.38,.80,.425,.535,1.005,1.055),
 (2.54,.59,.455,.55,.88,.925),(2.59,.40,.48,.56,.76,.80)
]
body=loft("KORA_A9_GT_BODY",BODY_STATIONS,BODY_COL,PAINT,192,True)
body["design_role"]="continuous premium fastback GT outer skin"
body["vehicle"]="KORA A9 GT"
body["brand"]="KORA Mobility"
body_subd=body.modifiers.new("SURFACING | body continuity","SUBSURF")
body_subd.subdivision_type="CATMULL_CLARK"
body_subd.levels=2
body_subd.render_levels=2
CABIN=[
 (-1.58,.55,1.065,1.13,1.20,1.27),(-1.42,.625,1.075,1.16,1.30,1.42),
 (-1.20,.675,1.08,1.18,1.43,1.58),(-.90,.695,1.085,1.18,1.53,1.68),
 (-.45,.70,1.085,1.18,1.58,1.715),(.12,.695,1.08,1.18,1.57,1.705),
 (.62,.68,1.075,1.17,1.49,1.63),(.98,.65,1.06,1.14,1.36,1.48),
 (1.26,.60,1.04,1.11,1.24,1.33),(1.48,.48,1.02,1.08,1.15,1.20)
]
greenhouse=loft("KORA_A9_GT_GREENHOUSE",CABIN,GLASS,PAINT,128,False)
greenhouse["design_role"]="one-piece fastback canopy with panoramic glazing"
green_subd=greenhouse.modifiers.new("SURFACING | canopy continuity","SUBSURF")
green_subd.subdivision_type="CATMULL_CLARK"
green_subd.levels=2
green_subd.render_levels=2

def curved_panel(name,coords,material,col,side=1,u_steps=20,v_steps=8,bow=.008):
    p=[Vector((side*x,y,z)) for x,y,z in coords]
    verts=[]; faces=[]
    for i in range(u_steps+1):
        u=i/u_steps
        for j in range(v_steps+1):
            v=j/v_steps
            bottom=p[0].lerp(p[1],u)
            top=p[3].lerp(p[2],u)
            q=bottom.lerp(top,v)
            q.x+=side*bow*math.sin(math.pi*u)*math.sin(math.pi*v)
            q.z+=bow*.35*math.sin(math.pi*u)*math.sin(math.pi*v)
            verts.append(tuple(q))
    row=v_steps+1
    for i in range(u_steps):
        for j in range(v_steps):
            a=i*row+j
            faces.append((a,a+row,a+row+1,a+1))
    obj=mesh_obj(name,verts,faces,material,col,True)
    solid=obj.modifiers.new("GLASS | laminated thickness","SOLIDIFY")
    solid.thickness=.008
    edge=obj.modifiers.new("GLASS | polished perimeter","BEVEL")
    edge.width=.003
    edge.segments=2
    return obj

def window(name,side,coords):
    return curved_panel(name,coords,GLASS_M,GLASS,side,24,10,.006)
for side,suffix in ((-1,"L"),(1,"R")):
    window(f"SIDE_GLASS_FRONT_{suffix}",side,[(.682,-1.245,1.175),(.695,-.90,1.475),(.684,-.18,1.505),(.704,-.13,1.175)])
    window(f"SIDE_GLASS_REAR_{suffix}",side,[(.704,-.015,1.175),(.684,.02,1.505),(.655,.93,1.375),(.675,1.19,1.12)])
    window(f"QUARTER_GLASS_{suffix}",side,[(.675,1.02,1.13),(.652,1.10,1.34),(.59,1.40,1.17),(.615,1.40,1.08)])
curved_panel("WINDSCREEN_FRONT",[(-.595,-1.48,1.17),(.595,-1.48,1.17),(.625,-.92,1.625),(-.625,-.92,1.625)],GLASS_M,GLASS,1,32,18,.035)
curved_panel("WINDSCREEN_REAR",[(-.62,.77,1.59),(.62,.77,1.59),(.615,1.43,1.24),(-.615,1.43,1.24)],GLASS_M,GLASS,1,28,14,.024)
curved_panel("PANORAMIC_ROOF_GLASS",[(-.585,-.82,1.69),(.585,-.82,1.69),(.565,.52,1.66),(-.565,.52,1.66)],GLASS_M,GLASS,1,32,14,.012)

# A/B/C pillars, window rails, door gaps, flush handles and aerodynamic mirrors.
for side,suffix in ((-1,"L"),(1,"R")):
    pipe(f"WINDOW_BELT_RAIL_{suffix}",[(side*.70,-1.28,1.15),(side*.72,-.70,1.17),(side*.71,.35,1.16),(side*.68,1.18,1.10)],.009,ALLOY,GLASS)
    pipe(f"A_PILLAR_{suffix}",[(side*.70,-1.30,1.12),(side*.685,-1.10,1.31),(side*.65,-.91,1.51)],.016,PAINT,GLASS)
    pipe(f"B_PILLAR_{suffix}",[(side*.71,-.15,1.16),(side*.70,-.12,1.34),(side*.68,-.10,1.53)],.015,PAINT,GLASS)
    pipe(f"C_PILLAR_{suffix}",[(side*.68,.98,1.12),(side*.66,1.18,1.22),(side*.60,1.42,1.15)],.016,PAINT,GLASS)
    pipe(f"ROOF_EDGE_RAIL_{suffix}",[(side*.60,-.85,1.56),(side*.61,-.30,1.59),(side*.60,.30,1.56),(side*.58,.70,1.50)],.008,ALLOY,GLASS)
    pipe(f"HOOD_CHARACTER_LINE_{suffix}",[(side*.58,-2.36,1.015),(side*.66,-2.08,1.09),(side*.65,-1.64,1.12),(side*.60,-1.27,1.12)],.009,DARK_ALLOY,BODY_COL)
    pipe(f"FRONT_DOOR_SEAM_{suffix}",[(side*.985,-1.12,.49),(side*1.002,-1.02,.86),(side*.99,-.86,1.055),(side*.99,-.18,1.055),(side*.99,.03,.50)],.003,DARK,BODY_COL)
    pipe(f"REAR_DOOR_SEAM_{suffix}",[(side*.99,.09,.50),(side*.985,.20,1.055),(side*.975,.93,1.02),(side*.965,1.17,.48)],.003,DARK,BODY_COL)
    pipe(f"REAR_QUARTER_SHOULDER_{suffix}",[(side*.91,1.18,.98),(side*.99,1.48,.99),(side*.97,1.84,.94),(side*.82,2.25,.88)],.007,ALLOY,BODY_COL)
    cube(f"FLUSH_DOOR_HANDLE_{suffix}",(side*.995,-.42,.93),(.018,.19,.035),DARK,BODY_COL,.012)
    pipe(f"DOOR_HANDLE_EDGE_{suffix}",[(side*1.004,-.51,.95),(side*1.006,-.42,.957),(side*1.004,-.33,.95)],.004,ALLOY,BODY_COL)
    pipe(f"MIRROR_STALK_{suffix}",[(side*.93,-1.23,1.12),(side*1.02,-1.27,1.21),(side*1.10,-1.28,1.22)],.026,DARK_ALLOY,BODY_COL)
    cube(f"MIRROR_POD_{suffix}",(side*1.105,-1.30,1.24),(.19,.25,.105),PAINT,BODY_COL,.045)

# Sculpted wheel arches rise with the wheel envelope and receive a continuous arch lip.
for axle,wy in (("F",-1.48),("R",1.48)):
    for side,suffix in ((-1,"L"),(1,"R")):
        pts=[]
        for i in range(13):
            a=math.pi*i/12
            pts.append((side*1.022,wy+.475*math.cos(a),.43+.475*math.sin(a)))
        pipe(f"FENDER_ARCH_LIP_{axle}_{suffix}",pts,.011,DARK,BODY_COL)

# Front: tapered, sealed EV nose, black shield and swept light blades.
cube("FRONT_FASCIA_CARRIER",(0,-2.475,.72),(1.48,.10,.27),DARK,BODY_COL,.055)
mesh_obj("FRONT_EV_SHIELD",[(-.52,-2.535,.69),(.52,-2.535,.69),(.43,-2.54,.91),(-.43,-2.54,.91)],[(0,1,2,3)],CARBON,BODY_COL,False)
pipe("FRONT_LOWER_AERO_LIP",[(-.80,-2.49,.53),(-.48,-2.53,.50),(0,-2.545,.49),(.48,-2.53,.50),(.80,-2.49,.53)],.025,CARBON,BODY_COL)
for side,suffix in ((-1,"L"),(1,"R")):
    pipe(f"HEADLIGHT_BLADE_{suffix}",[(side*.34,-2.535,.94),(side*.58,-2.49,.99),(side*.80,-2.43,1.015),(side*.92,-2.34,.98)],.010,WHITE,LIGHTS)
    pipe(f"HEADLIGHT_LOWER_SIGNATURE_{suffix}",[(side*.72,-2.49,.79),(side*.88,-2.43,.81)],.005,CYAN,LIGHTS)
    cube(f"FRONT_CORNER_SENSOR_{suffix}",(side*.39,-2.53,.63),(.16,.025,.045),DARK_ALLOY,BODY_COL,.012)

# Rear lightbar and bumper.
cube("REAR_FASCIA_CARRIER",(0,2.475,.72),(1.46,.10,.26),DARK,BODY_COL,.055)
pipe("REAR_LIGHTBAR",[(-.78,2.515,.91),(-.48,2.535,.95),(0,2.54,.96),(.48,2.535,.95),(.78,2.515,.91)],.010,RED,LIGHTS)
for side,suffix in ((-1,"L"),(1,"R")):
    pipe(f"REAR_CORNER_LAMP_{suffix}",[(side*.56,2.51,.94),(side*.82,2.47,.90),(side*.91,2.40,.82)],.008,RED,LIGHTS)
    cube(f"REAR_REFLECTOR_{suffix}",(side*.79,2.505,.64),(.18,.024,.04),AMBER,LIGHTS,.01)

# Aero turbine wheels with independent pivots. Keep the roots named for PlayCanvas.
wheel_roots=[]
for axle,wy in (("F",-1.48),("R",1.48)):
    for side,suffix in ((-1,"L"),(1,"R")):
        wid=axle+suffix; wx,wz=side*.92,.43
        rig=bpy.data.objects.new("wheel_"+wid,None); WHEELS.objects.link(rig)
        rig.location=(wx,wy,wz); rig.empty_display_type="CIRCLE"; rig.empty_display_size=.14
        wheel_roots.append(rig)
        for ob in [
            torus("TIRE_"+wid+"_MESH",(wx,wy,wz),.275,.095,RUBBER,WHEELS,"X",96,24),
            cyl("WHEEL_BARREL_"+wid,(wx,wy,wz),.248,.205,DARK_ALLOY,WHEELS,"X",64,.009),
            cyl("BRAKE_DISC_"+wid,(wx+side*.045,wy,wz),.205,.035,BRAKE,WHEELS,"X",64,.003),
            cyl("RIM_"+wid+"_FACE",(wx+side*.115,wy,wz),.224,.035,ALLOY,WHEELS,"X",64,.006),
            cyl("CENTER_CAP_"+wid,(wx+side*.14,wy,wz),.067,.04,PAINT,WHEELS,"X",48,.004)
        ]: parent_keep_world(ob,rig)
        for j in range(10):
            a=2*math.pi*j/10
            def radial(r,ang): return (wy+r*math.cos(ang),wz+r*math.sin(ang))
            r0,r1=.065,.205
            y0,z0=radial(r0,a-.10); y1,z1=radial(r1,a+.055)
            y2,z2=radial(r1,a+.255); y3,z3=radial(r0,a+.16)
            xf=wx+side*.158; xb=wx+side*.124
            verts=[(xf,y0,z0),(xf,y1,z1),(xf,y2,z2),(xf,y3,z3),
                   (xb,y0,z0),(xb,y1,z1),(xb,y2,z2),(xb,y3,z3)]
            faces=[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)]
            spoke=mesh_obj(f"AERO_SPOKE_{wid}_{j:02d}",verts,faces,ALLOY,WHEELS,True)
            bevel(spoke,.006,3)
            parent_keep_world(spoke,rig)
        parent_keep_world(rig,root)

# Skateboard battery enclosure, cooling channels, suspension arms and rear diffuser.
cube("CHASSIS_SKATEBOARD",(0,.02,.33),(1.55,3.72,.20),DARK_ALLOY,UNDER,.055)
cube("BATTERY_UNDERTRAY",(0,.10,.245),(1.43,2.70,.08),CARBON,UNDER,.025)
for side,suffix in ((-1,"L"),(1,"R")):
    cube(f"AERO_SIDE_SILL_{suffix}",(side*.89,.02,.39),(.13,3.25,.12),CARBON,UNDER,.04)
    for axle,wy in (("F",-1.48),("R",1.48)):
        pipe(f"SUSPENSION_LINK_{axle}_{suffix}",[(side*.88,wy-.20,.34),(side*.72,wy,.29),(side*.48,wy+.18,.32)],.028,DARK_ALLOY,UNDER)
for y in (-.85,-.35,.15,.65,1.15):
    cube(f"BATTERY_COOLING_CHANNEL_{int((y+1)*100)}",(0,y,.205),(1.12,.025,.018),CYAN,UNDER,.006)
cube("REAR_DIFFUSER_BASE",(0,2.22,.34),(1.38,.56,.10),CARBON,UNDER,.035)
for x in (-.48,-.24,0,.24,.48):
    cube(f"DIFFUSER_VERTICAL_FIN_{int(x*100)}",(x,2.28,.27),(.035,.46,.16),CARBON,UNDER,.012)

# Integrated twin thrusters. Nozzle geometry is static; gameplay VFX remains external.
for side,suffix in ((-1,"L"),(1,"R")):
    tx,ty,tz=side*.51,2.34,.56
    cyl(f"THRUSTER_HOUSING_{suffix}",(tx,ty,tz),.185,.27,DARK_ALLOY,THRUSTERS,"Y",32,.012)
    cyl(f"THRUSTER_NOZZLE_{suffix}",(tx,2.47,tz),.155,.16,CARBON,THRUSTERS,"Y",32,.012)
    torus(f"THRUSTER_REAR_RIM_{suffix}",(tx,2.55,tz),.143,.025,ALLOY,THRUSTERS,"Y",32,8)
    torus(f"THRUSTER_ION_RING_{suffix}",(tx,2.565,tz),.105,.012,CYAN,THRUSTERS,"Y",32,8)
    cyl(f"THRUSTER_CORE_{suffix}",(tx,2.54,tz),.082,.025,CYAN,THRUSTERS,"Y",24,.004)
    for j in range(8):
        a=2*math.pi*j/8
        cube(f"THRUSTER_TURBINE_VANE_{suffix}_{j:02d}",(tx+.105*math.cos(a),2.535,tz+.105*math.sin(a)),
             (.025,.025,.095),ALLOY,THRUSTERS,.008,rot=(0,-a,0))
    anchor=bpy.data.objects.new("THRUSTER_FX_"+suffix,None); THRUSTERS.objects.link(anchor)
    anchor.location=(tx,2.59,tz); anchor.empty_display_type="SPHERE"; anchor.empty_display_size=.08
    anchor["effect_role"]="Runtime propulsion exhaust / glow attachment point"
    anchor["direction"]="+Y"; parent_keep_world(anchor,root)

# Charging sockets and fender vents.
for side,suffix in ((-1,"L"),(1,"R")):
    cyl(f"CHARGE_PORT_{suffix}",(side*.91,.78,.78),.052,.018,DARK_ALLOY,BODY_COL,"X",32,.004)
    torus(f"CHARGE_PORT_RING_{suffix}",(side*.925,.78,.78),.041,.006,ALLOY,BODY_COL,"X",24,6)
    pipe(f"FRONT_FENDER_VENT_{suffix}",[(side*.99,-1.83,.88),(side*1.01,-1.65,.91),(side*1,-1.48,.88)],.009,CARBON,BODY_COL)
    pipe(f"REAR_FENDER_VENT_{suffix}",[(side*.97,1.65,.87),(side*.98,1.83,.90),(side*.95,2.02,.85)],.008,CARBON,BODY_COL)


INTERIOR=coll("07_Interior_And_Cockpit",ROOT)
SEAT=mat("KORA | saddle-black semi-aniline leather",(.018,.027,.032),.04,.38)
INTERIOR_TRIM=mat("KORA | soft-touch carbon ceramic",(.012,.018,.022),.34,.26)
SCREEN=mat("KORA | OLED glass display",(.004,.018,.027),.22,.08,(.015,.18,.30),1.8)
def sphere(name,loc,scale,material,col,segments=32,rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=1,location=loc)
    ob=bpy.context.object; ob.name=name; ob.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    move(ob,col); assign(ob,material)
    for poly in ob.data.polygons: poly.use_smooth=True
    return ob
cube("DASHBOARD_UPPER",(0,-.98,1.13),(1.28,.28,.14),INTERIOR_TRIM,INTERIOR,.07)
cube("DASHBOARD_LOWER",(0,-.83,1.02),(1.34,.35,.13),SEAT,INTERIOR,.06)
cube("CURVED_WIDE_OLED",(0,-1.105,1.185),(1.02,.018,.105),SCREEN,INTERIOR,.025)
cube("CENTRE_CONSOLE",(0,-.10,.88),(.38,1.05,.12),INTERIOR_TRIM,INTERIOR,.06)
cube("CENTRE_TOUCH_PANEL",(0,-.27,.956),(.28,.48,.025),SCREEN,INTERIOR,.025)
for side,suffix in ((-1,"L"),(1,"R")):
    sphere(f"SEAT_BASE_{suffix}",(side*.34,.32,.86),(.27,.34,.115),SEAT,INTERIOR)
    sphere(f"SEAT_BACK_{suffix}",(side*.34,.48,1.12),(.265,.145,.34),SEAT,INTERIOR)
    sphere(f"SEAT_HEADREST_{suffix}",(side*.34,.515,1.43),(.17,.12,.13),SEAT,INTERIOR)
    cube(f"SEAT_SIDE_BOLSTER_{suffix}",(side*.55,.40,1.10),(.055,.35,.29),INTERIOR_TRIM,INTERIOR,.035)
    pipe(f"COCKPIT_AMBIENT_STRIP_{suffix}",[(side*.05,-1.04,.99),(side*.38,-1.03,.985),(side*.61,-.91,.99)],.004,CYAN,INTERIOR)
torus("STEERING_WHEEL",(-.43,-.66,1.12),.145,.018,ALLOY,INTERIOR,"Y",64,12)
cyl("STEERING_HUB",(-.43,-.66,1.12),.047,.06,DARK_ALLOY,INTERIOR,"Y",48,.006)
pipe("STEERING_COLUMN",[(-.43,-.62,1.10),(-.43,-.40,.96)],.035,DARK_ALLOY,INTERIOR)
cube("CENTRE_REAR_DISPLAY",(0,.72,1.06),(.72,.025,.16),SCREEN,INTERIOR,.04)

for side,suffix in ((-1,"L"),(1,"R")):
    curved_panel(f"FRONT_HEADLAMP_COVER_{suffix}",[
        (.34,-2.505,.94),(.88,-2.42,.98),(.86,-2.40,.88),(.32,-2.50,.86)
    ],GLASS_M,BODY_COL,side,20,8,.006)
    pipe(f"HEADLAMP_LED_MAIN_{suffix}",[
        (side*.36,-2.515,.937),(side*.55,-2.495,.953),(side*.76,-2.45,.956),(side*.88,-2.415,.94)
    ],.006,WHITE,LIGHTS)
    pipe(f"HEADLAMP_LED_LOWER_{suffix}",[(side*.74,-2.485,.87),(side*.87,-2.425,.88)],.0035,CYAN,LIGHTS)
    curved_panel(f"REAR_LAMP_COVER_{suffix}",[
        (.22,2.515,.95),(.82,2.46,.91),(.80,2.45,.83),(.20,2.515,.87)
    ],GLASS_M,BODY_COL,side,20,8,.005)
    pipe(f"REAR_LASER_BLADE_{suffix}",[
        (side*.22,2.535,.944),(side*.46,2.53,.936),(side*.68,2.495,.915),(side*.81,2.468,.90)
    ],.006,RED,LIGHTS)

badge_data=bpy.data.curves.new("KORA_BADGE_FONT","FONT")
badge_data.body="KORA"; badge_data.size=.105; badge_data.extrude=.0015
badge=bpy.data.objects.new("KORA_REAR_BADGE",badge_data); BODY_COL.objects.link(badge)
badge.location=(-.15,2.585,.82); badge.rotation_euler=(-math.pi/2,0,0); assign(badge,ALLOY)
model_data=bpy.data.curves.new("A9_GT_BADGE_FONT","FONT")
model_data.body="A9 GT"; model_data.size=.055; model_data.extrude=.001
model_badge=bpy.data.objects.new("A9_GT_REAR_BADGE",model_data); BODY_COL.objects.link(model_badge)
model_badge.location=(-.12,2.586,.75); model_badge.rotation_euler=(-math.pi/2,0,0); assign(model_badge,ALLOY)

for axle,wy in (("F",-1.48),("R",1.48)):
    for side,suffix in ((-1,"L"),(1,"R")):
        liner=cyl(f"WHEEL_WELL_LINER_{axle}_{suffix}",(side*.90,wy,.43),.435,.045,DARK,UNDER,"X",96,.012)
        parent_keep_world(liner,root)
        pts=[]
        for i in range(33):
            a=math.pi*i/32
            pts.append((side*1.005,wy+.50*math.cos(a),.43+.50*math.sin(a)))
        pipe(f"ARCH_INNER_SEAL_{axle}_{suffix}",pts,.007,RUBBER,UNDER)
for side,suffix in ((-1,"L"),(1,"R")):
    cube(f"REAR_DIFFUSER_FIN_{suffix}",(side*.30,2.36,.28),(.035,.52,.14),CARBON,UNDER,.012)
    cube(f"FRONT_AERO_CANARD_{suffix}",(side*.78,-2.24,.49),(.22,.38,.055),CARBON,UNDER,.018)
    pipe(f"LOWER_SIDE_CHARACTER_REVEAL_{suffix}",[
        (side*.99,-.80,.48),(side*1.005,-.20,.47),(side*.99,.62,.475),(side*.95,1.20,.49)
    ],.006,DARK_ALLOY,BODY_COL)

# Blender-only collision proxies (excluded from the GLB export).
p=cube("COLLISION_BODY",(0,0,.69),(2.22,4.88,.70),None,COLLISION,0)
p.display_type="WIRE"; p.hide_render=True; p.hide_viewport=True
for side,suffix in ((-1,"L"),(1,"R")):
    for axle,wy in (("F",-1.48),("R",1.48)):
        p=cyl(f"COLLISION_WHEEL_{axle}_{suffix}",(side*.92,wy,.43),.36,.20,None,COLLISION,"X",24,0)
        p.display_type="WIRE"; p.hide_render=True; p.hide_viewport=True

# Group body, glazing, lights, thrusters and underbody under a single vehicle root.
for col in (BODY_COL,GLASS,LIGHTS,THRUSTERS,UNDER,INTERIOR):
    for ob in list(col.objects):
        if ob.parent is None: parent_keep_world(ob,root)

# Convert bevelled curves and font labels into GLB-compatible meshes.
for ob in list(bpy.data.objects):
    if ob.type=="CURVE":
        old=ob.name
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True); bpy.context.view_layer.objects.active=ob
        bpy.ops.object.convert(target="MESH")
        converted=bpy.context.view_layer.objects.active
        if converted:
            converted.name=old
            if converted.parent is None: parent_keep_world(converted,root)

for ob in (body,greenhouse):
    bevel(ob,.0015,2)
    for poly in ob.data.polygons: poly.use_smooth=True

# Automotive product studio with large softboxes and CC0 HDRI reflections.
def look_at(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
cam_data=bpy.data.cameras.new("KORA_A9_GT_REVIEW_CAMERA")
cam=bpy.data.objects.new("KORA_A9_GT_REVIEW_CAMERA",cam_data)
STUDIO.objects.link(cam); scene.camera=cam
cam_data.lens=58; cam_data.dof.use_dof=False
def area(name,loc,power,color,size,target=(0,0,.86)):
    d=bpy.data.lights.new(name,"AREA")
    d.energy=power; d.color=color; d.shape="RECTANGLE"; d.size=size; d.size_y=size*.55
    o=bpy.data.objects.new(name,d); STUDIO.objects.link(o)
    o.location=loc; look_at(o,target)
area("SOFTBOX_KEY_LONG",(4.8,-3.8,5.6),2500,(.72,.86,1.0),5.8)
area("SOFTBOX_FILL_FRONT",(-4.2,-2.1,3.1),1750,(.42,.65,1.0),4.6)
area("SOFTBOX_REAR_RIM",(1.6,4.4,4.7),3000,(1.0,.55,.30),4.2)
area("SOFTBOX_ROOF_STRIP",(-.5,.1,7.2),2400,(.90,.96,1.0),5.4)
area("SOFTBOX_SIDE_CARD",(5.8,1.4,2.3),1450,(.30,.74,.88),3.8)
ground_mat=mat("KORA Studio | charcoal satin cyclorama",(.018,.025,.031),.25,.26)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,.005))
ground=bpy.context.object; ground.name="STUDIO_GROUND"; move(ground,STUDIO); assign(ground,ground_mat)
world=bpy.data.worlds.new("KORA A9 GT | CC0 photostudio") if not bpy.data.worlds else bpy.data.worlds[0]
scene.world=world; world.use_nodes=True
bg=world.node_tree.nodes.get("Background")
hdri_path=Path(os.environ.get("KORA_HDRI_PATH",Path(__file__).resolve().parent/"assets"/"pbr"/"HDRI"/"studio_small_03_2k.hdr"))
if hdri_path.is_file():
    hdri=bpy.data.images.load(str(hdri_path),check_existing=True)
    env=world.node_tree.nodes.new("ShaderNodeTexEnvironment"); env.image=hdri; env.interpolation="Linear"
    tc=world.node_tree.nodes.new("ShaderNodeTexCoord")
    mapping=world.node_tree.nodes.new("ShaderNodeMapping")
    mapping.inputs["Rotation"].default_value[2]=math.radians(28)
    world.node_tree.links.new(tc.outputs["Generated"],mapping.inputs["Vector"])
    world.node_tree.links.new(mapping.outputs["Vector"],env.inputs["Vector"])
    world.node_tree.links.new(env.outputs["Color"],bg.inputs["Color"])
    bg.inputs["Strength"].default_value=.42
else:
    bg.inputs["Color"].default_value=(.22,.25,.29,1); bg.inputs["Strength"].default_value=.35
scene.render.engine="BLENDER_EEVEE"
try: scene.eevee.taa_render_samples=96
except Exception: pass
try: scene.eevee.use_raytracing=True
except Exception: pass
scene.render.resolution_x,scene.render.resolution_y=1600,900
scene.render.resolution_percentage=100
scene.render.film_transparent=False
scene.view_settings.view_transform="AgX"
# Review imagery and turntable animation are rendered by render_kora_a9_gt_reviews.py after asset export.

# Select only game-visible vehicle collections for GLB; no collision or studio objects.
export_cols=(BODY_COL,GLASS,WHEELS,LIGHTS,THRUSTERS,UNDER,INTERIOR)
export_objects=[ob for col in export_cols for ob in col.objects]
bpy.ops.object.select_all(action="DESELECT")
for ob in export_objects: ob.hide_set(False); ob.select_set(True)
root.select_set(True)
bpy.context.view_layer.objects.active=body
glb=OUT/"KORA_A9_GT.glb"
props={p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
kwargs={"filepath":str(glb),"export_format":"GLB","use_selection":True,"export_apply":True,
        "export_yup":True,"export_cameras":False,"export_lights":False,"export_materials":"EXPORT"}
bpy.ops.export_scene.gltf(**{k:v for k,v in kwargs.items() if k in props})

def patch_glb_paint_color(path, material_name, rgba):
    """Preserve the Blender car-paint colour in standard glTF 2.0.

    Blender's procedural metallic-flake nodes are kept in the .blend master.
    glTF cannot represent that procedural node graph, so we write its intended
    base-coat colour as a standard baseColorFactor while retaining exported
    metallic, roughness, clearcoat and anisotropy properties.
    """
    raw=bytearray(Path(path).read_bytes())
    magic,version,total=struct.unpack_from("<4sII",raw,0)
    if magic!=b"glTF" or version!=2 or total!=len(raw):
        raise RuntimeError("Invalid GLB before paint material patch")
    chunks=[]
    offset=12
    json_doc=None
    for _ in range(2):
        chunk_len,chunk_type=struct.unpack_from("<II",raw,offset)
        offset+=8
        chunk=bytes(raw[offset:offset+chunk_len])
        offset+=chunk_len
        if chunk_type==0x4E4F534A:
            json_doc=json.loads(chunk.rstrip(b" \\t\\r\\n\\0"))
        chunks.append((chunk_type,chunk))
    if json_doc is None:
        raise RuntimeError("GLB JSON chunk is missing")

    # Blender can emit an invalid negative TEXCOORD set when an unused or
    # unassigned UV layer is present. glTF textureInfo defaults to UV set 0;
    # normalize those sentinels so the exported GLB remains spec-compliant.
    normalized_texcoords=[]
    def normalize_texcoords(value, location="$"):
        if isinstance(value,dict):
            for key,item in list(value.items()):
                if key=="texCoord" and isinstance(item,(int,float)) and item<0:
                    value[key]=0
                    normalized_texcoords.append(location+".texCoord")
                else:
                    normalize_texcoords(item,location+"."+key)
        elif isinstance(value,list):
            for index,item in enumerate(value):
                normalize_texcoords(item,f"{location}[{index}]")
    normalize_texcoords(json_doc)
    if normalized_texcoords:
        print("KORA_GLTF_TEXCOORD_NORMALIZED",json.dumps(normalized_texcoords),flush=True)

    matches=[m for m in json_doc.get("materials",[]) if m.get("name")==material_name]
    if len(matches)!=1:
        raise RuntimeError("Could not uniquely locate KORA body-paint material in GLB")
    material=matches[0]
    pbr=material.setdefault("pbrMetallicRoughness",{})
    pbr["baseColorFactor"]=list(rgba)
    pbr.setdefault("metallicFactor",0.88)
    pbr.setdefault("roughnessFactor",0.19)
    clearcoat=material.get("extensions",{}).get("KHR_materials_clearcoat")
    if not clearcoat:
        raise RuntimeError("KORA body-paint clearcoat extension was not exported")
    encoded=json.dumps(json_doc,separators=(",",":"),ensure_ascii=False).encode("utf-8")
    encoded+=b" "*((-len(encoded))%4)
    rebuilt=bytearray(struct.pack("<4sII",b"glTF",2,0))
    for chunk_type,chunk in chunks:
        if chunk_type==0x4E4F534A:
            chunk=encoded
        rebuilt+=struct.pack("<II",len(chunk),chunk_type)+chunk
    struct.pack_into("<I",rebuilt,8,len(rebuilt))
    Path(path).write_bytes(rebuilt)
    return len(rebuilt)

paint_bytes=patch_glb_paint_color(
    glb,
    "KORA A9 GT | deep Atlantic titanium metallic",
    (0.008,0.055,0.072,1.0)
)


scene.frame_set(1)
cam.location=(6.0,-7.9,3.25); look_at(cam,(0,0,.87))
try: bpy.ops.file.pack_all()
except Exception: pass
blend=OUT/"KORA_A9_GT.blend"
bpy.ops.wm.save_as_mainfile(filepath=str(blend),compress=True)

def dimensions(obj):
    pts=[obj.matrix_world @ Vector(c) for c in obj.bound_box]
    return [max(p[i] for p in pts)-min(p[i] for p in pts) for i in range(3)]
deps=bpy.context.evaluated_depsgraph_get()
tris=0; mesh_count=0
for ob in export_objects:
    if ob.type=="MESH":
        mesh_count+=1; ev=ob.evaluated_get(deps); me=ev.to_mesh()
        tris+=sum(max(0,len(poly.vertices)-2) for poly in me.polygons)
        ev.to_mesh_clear()
meta={
 "asset":"KORA A9 GT","status":"BUILT_PENDING_GLTF_VALIDATION",
 "blender_version":bpy.app.version_string,"body_dimensions_m":dimensions(body),
 "greenhouse_dimensions_m":dimensions(greenhouse),"mesh_objects":mesh_count,"estimated_triangles":tris,"triangle_budget_enforced":False,
 "wheel_pivots":["wheel_FL","wheel_FR","wheel_RL","wheel_RR"],
 "thruster_fx_anchors":["THRUSTER_FX_L","THRUSTER_FX_R"],
 "files":{"blend":blend.name,"glb":glb.name,"review_views":"rendered in separate review stage","turntable_frames":24},
 "pbr_assets":{"ambientCG":["Metal009","Rubber004"],"polyhaven_hdri":"Studio Small 03","license":"CC0 1.0"},"note":"KORA Mobility GT asset. Production game car remains untouched pending PlayCanvas approval."
}
(OUT/"build_metadata.json").write_text(json.dumps(meta,indent=2),encoding="utf-8")
print("KORA_A9_GT_BUILD_COMPLETE",json.dumps(meta),flush=True)
