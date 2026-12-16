#!/usr/bin/env python3
"""EkoMotion V1 premium fastback sedan. Blender 5.2+; front = -Y, up = +Z.

Run from a clean scene:
EKOMOTION_OUTPUT=/path/to/output blender -b --factory-startup --python build_ekomotion_v1_redesign.py

Game nodes: wheel_FL / wheel_FR / wheel_RL / wheel_RR
Thruster effect anchors: THRUSTER_FX_L / THRUSTER_FX_R
"""
import bpy, bmesh, math, os, json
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

OUT=Path(os.environ.get("EKOMOTION_OUTPUT",Path.cwd()/"ekomotion-v1-output")).resolve()
for p in ("reviews","turntable_frames"):
    (OUT/p).mkdir(parents=True,exist_ok=True)
scene=bpy.context.scene
scene.unit_settings.system="METRIC"
scene.unit_settings.scale_length=1.0
scene.render.fps=12
scene.frame_start=1
scene.frame_end=32
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGBA"

def coll(name,parent=None):
    c=bpy.data.collections.new(name)
    (parent or scene.collection).children.link(c)
    return c
ROOT=coll("EkoMotion_V1")
BODY_COL=coll("01_Body_Surfacing",ROOT)
GLASS=coll("02_Glass_And_Greenhouse",ROOT)
WHEELS=coll("03_Wheel_Assemblies",ROOT)
LIGHTS=coll("04_Lighting",ROOT)
THRUSTERS=coll("05_Integrated_Thrusters",ROOT)
UNDER=coll("06_Underbody_And_Aero",ROOT)
COLLISION=coll("90_Collision_Proxies",ROOT)
STUDIO=coll("91_Studio_And_Review")
root=bpy.data.objects.new("EkoMotion_V1_Root",None)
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
PAINT=mat("EkoMotion | obsidian titanium graphite",(.125,.155,.175),.78,.24)
DARK=mat("EkoMotion | satin lower graphite",(.018,.026,.034),.72,.28)
GLASS_M=mat("EkoMotion | smoked panoramic glass",(.012,.035,.048),.42,.12)
RUBBER=mat("EkoMotion | performance tyre rubber",(.009,.012,.015),.02,.78)
ALLOY=mat("EkoMotion | machined turbine alloy",(.47,.55,.60),.92,.20)
DARK_ALLOY=mat("EkoMotion | dark anodised alloy",(.07,.09,.105),.86,.27)
BRAKE=mat("EkoMotion | ventilated brake steel",(.19,.22,.24),.80,.32)
WHITE=mat("EkoMotion | cool white LED",(.72,.88,1),.18,.16,(.62,.82,1),3.2)
RED=mat("EkoMotion | laser red rear LED",(.56,.025,.035),.22,.18,(1,.012,.025),3)
CYAN=mat("EkoMotion | thruster ion cyan",(.02,.48,.72),.30,.18,(.02,.55,1),2.8)
AMBER=mat("EkoMotion | amber marker",(.9,.22,.035),.25,.25,(1,.15,.01),1.4)
CARBON=mat("EkoMotion | forged carbon aero",(.025,.032,.038),.45,.30)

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
    data=bpy.data.curves.new(name+"_Curve","CURVE"); data.dimensions="3D"; data.resolution_u=3
    data.bevel_depth=radius; data.bevel_resolution=2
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
    ring=[(0,0),(.42,0),(.70,.012),(.86,.04),(.95,.12),(.985,.24),(1,.42),(1,.58),
          (.985,.72),(.95,.84),(.86,.93),(.68,.99),(.40,1.01),(0,1.015),
          (-.40,1.01),(-.68,.99),(-.86,.93),(-.95,.84),(-.985,.72),(-1,.58),
          (-1,.42),(-.985,.24),(-.95,.12),(-.86,.04),(-.70,.012),(-.42,0)]
    verts=[]; faces=[]; y0,y1=stations[0][0],stations[-1][0]; n=len(ring)
    for i in range(samples):
        y=y0+(y1-y0)*i/(samples-1)
        w,bottom,side,shoulder,top=interp(stations,y)
        if arch:
            for wy in (-1.48,1.48):
                d=abs(y-wy)
                if d<.56: side=max(side,.43+.46*math.sqrt(max(0,1-(d/.56)**2)))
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
 (-2.55,.54,.40,.50,.66,.80),(-2.42,.72,.39,.52,.86,.96),(-2.15,.91,.37,.54,.99,1.07),
 (-1.70,.985,.37,.52,1.05,1.13),(-1.05,1.01,.37,.50,1.04,1.11),(-.20,1.02,.37,.49,1.03,1.10),
 (.80,1.00,.37,.48,1.02,1.09),(1.52,.97,.38,.47,1.00,1.07),(2.10,.89,.40,.50,.95,1.02),
 (2.42,.72,.42,.53,.86,.94),(2.55,.53,.45,.57,.72,.81)
]
body=loft("EV_BODY_SHELL",BODY_STATIONS,BODY_COL,PAINT,72,True)
body["design_role"]="continuous sculpted shell"
body["vehicle"]="EkoMotion V1"
CABIN=[
 (-1.56,.58,1.035,1.10,1.15,1.19),(-1.32,.68,1.045,1.16,1.27,1.34),(-.92,.715,1.055,1.18,1.42,1.54),
 (-.38,.70,1.055,1.18,1.45,1.585),(.34,.69,1.045,1.17,1.41,1.55),(.86,.685,1.035,1.16,1.32,1.44),
 (1.25,.63,1.02,1.10,1.18,1.27),(1.48,.52,1.00,1.04,1.10,1.15)
]
greenhouse=loft("EV_GREENHOUSE_FRAME",CABIN,GLASS,DARK,48,False)
greenhouse["design_role"]="sloped fastback greenhouse with separate glazing"

def window(name,side,coords):
    return mesh_obj(name,[(side*x,y,z) for x,y,z in coords],[(0,1,2,3)],GLASS_M,GLASS,False)
for side,suffix in ((-1,"L"),(1,"R")):
    window(f"SIDE_GLASS_FRONT_{suffix}",side,[(.682,-1.245,1.175),(.695,-.90,1.475),(.684,-.18,1.505),(.704,-.13,1.175)])
    window(f"SIDE_GLASS_REAR_{suffix}",side,[(.704,-.015,1.175),(.684,.02,1.505),(.655,.93,1.375),(.675,1.19,1.12)])
    window(f"QUARTER_GLASS_{suffix}",side,[(.675,1.02,1.13),(.652,1.10,1.34),(.59,1.40,1.17),(.615,1.40,1.08)])
mesh_obj("WINDSCREEN_FRONT",[(-.59,-1.49,1.135),(.59,-1.49,1.135),(.625,-.91,1.515),(-.625,-.91,1.515)],[(0,1,2,3)],GLASS_M,GLASS,False)
mesh_obj("WINDSCREEN_REAR",[(-.625,.83,1.48),(.625,.83,1.48),(.64,1.42,1.13),(-.64,1.42,1.13)],[(0,1,2,3)],GLASS_M,GLASS,False)
mesh_obj("PANORAMIC_ROOF_GLASS",[(-.57,-.77,1.572),(.57,-.77,1.572),(.56,.48,1.558),(-.56,.48,1.558)],[(0,1,2,3)],GLASS_M,GLASS,False)

# A/B/C pillars, window rails, door gaps, flush handles and aerodynamic mirrors.
for side,suffix in ((-1,"L"),(1,"R")):
    pipe(f"WINDOW_BELT_RAIL_{suffix}",[(side*.70,-1.28,1.15),(side*.72,-.70,1.17),(side*.71,.35,1.16),(side*.68,1.18,1.10)],.018,ALLOY,GLASS)
    pipe(f"A_PILLAR_{suffix}",[(side*.70,-1.30,1.12),(side*.685,-1.10,1.31),(side*.65,-.91,1.51)],.026,PAINT,GLASS)
    pipe(f"B_PILLAR_{suffix}",[(side*.71,-.15,1.16),(side*.70,-.12,1.34),(side*.68,-.10,1.53)],.025,PAINT,GLASS)
    pipe(f"C_PILLAR_{suffix}",[(side*.68,.98,1.12),(side*.66,1.18,1.22),(side*.60,1.42,1.15)],.028,PAINT,GLASS)
    pipe(f"ROOF_EDGE_RAIL_{suffix}",[(side*.60,-.85,1.56),(side*.61,-.30,1.59),(side*.60,.30,1.56),(side*.58,.70,1.50)],.016,ALLOY,GLASS)
    pipe(f"HOOD_CHARACTER_LINE_{suffix}",[(side*.58,-2.36,1.015),(side*.66,-2.08,1.09),(side*.65,-1.64,1.12),(side*.60,-1.27,1.12)],.009,DARK_ALLOY,BODY_COL)
    pipe(f"FRONT_DOOR_SEAM_{suffix}",[(side*.985,-1.12,.49),(side*1.002,-1.02,.86),(side*.99,-.86,1.055),(side*.99,-.18,1.055),(side*.99,.03,.50)],.006,DARK,BODY_COL)
    pipe(f"REAR_DOOR_SEAM_{suffix}",[(side*.99,.09,.50),(side*.985,.20,1.055),(side*.975,.93,1.02),(side*.965,1.17,.48)],.006,DARK,BODY_COL)
    pipe(f"REAR_QUARTER_SHOULDER_{suffix}",[(side*.91,1.18,.98),(side*.99,1.48,.99),(side*.97,1.84,.94),(side*.82,2.25,.88)],.012,ALLOY,BODY_COL)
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
        pipe(f"FENDER_ARCH_LIP_{axle}_{suffix}",pts,.024,DARK,BODY_COL)

# Front: tapered, sealed EV nose, black shield and swept light blades.
cube("FRONT_FASCIA_CARRIER",(0,-2.475,.72),(1.48,.10,.27),DARK,BODY_COL,.055)
mesh_obj("FRONT_EV_SHIELD",[(-.52,-2.535,.69),(.52,-2.535,.69),(.43,-2.54,.91),(-.43,-2.54,.91)],[(0,1,2,3)],CARBON,BODY_COL,False)
pipe("FRONT_LOWER_AERO_LIP",[(-.80,-2.49,.53),(-.48,-2.53,.50),(0,-2.545,.49),(.48,-2.53,.50),(.80,-2.49,.53)],.025,CARBON,BODY_COL)
for side,suffix in ((-1,"L"),(1,"R")):
    pipe(f"HEADLIGHT_BLADE_{suffix}",[(side*.34,-2.535,.94),(side*.58,-2.49,.99),(side*.80,-2.43,1.015),(side*.92,-2.34,.98)],.025,WHITE,LIGHTS)
    pipe(f"HEADLIGHT_LOWER_SIGNATURE_{suffix}",[(side*.72,-2.49,.79),(side*.88,-2.43,.81)],.010,CYAN,LIGHTS)
    cube(f"FRONT_CORNER_SENSOR_{suffix}",(side*.39,-2.53,.63),(.16,.025,.045),DARK_ALLOY,BODY_COL,.012)

# Rear lightbar and bumper.
cube("REAR_FASCIA_CARRIER",(0,2.475,.72),(1.46,.10,.26),DARK,BODY_COL,.055)
pipe("REAR_LIGHTBAR",[(-.78,2.515,.91),(-.48,2.535,.95),(0,2.54,.96),(.48,2.535,.95),(.78,2.515,.91)],.028,RED,LIGHTS)
for side,suffix in ((-1,"L"),(1,"R")):
    pipe(f"REAR_CORNER_LAMP_{suffix}",[(side*.56,2.51,.94),(side*.82,2.47,.90),(side*.91,2.40,.82)],.018,RED,LIGHTS)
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
            torus("TIRE_"+wid+"_MESH",(wx,wy,wz),.275,.095,RUBBER,WHEELS,"X",48,10),
            cyl("WHEEL_BARREL_"+wid,(wx,wy,wz),.248,.205,DARK_ALLOY,WHEELS,"X",32,.012),
            cyl("BRAKE_DISC_"+wid,(wx+side*.045,wy,wz),.205,.035,BRAKE,WHEELS,"X",32,.004),
            cyl("RIM_"+wid+"_FACE",(wx+side*.115,wy,wz),.224,.035,ALLOY,WHEELS,"X",32,.009),
            cyl("CENTER_CAP_"+wid,(wx+side*.14,wy,wz),.067,.04,PAINT,WHEELS,"X",24,.006)
        ]: parent_keep_world(ob,rig)
        for j in range(8):
            a=2*math.pi*j/8
            spoke=cube(f"AERO_SPOKE_{wid}_{j:02d}",(wx+side*.145,wy+.156*math.cos(a),wz+.156*math.sin(a)),
              (.026,.168,.044),ALLOY,WHEELS,.009,rot=(a+.22,0,0))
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

# Blender-only collision proxies (excluded from the GLB export).
p=cube("COLLISION_BODY",(0,0,.69),(2.22,4.88,.70),None,COLLISION,0)
p.display_type="WIRE"; p.hide_render=True; p.hide_viewport=True
for side,suffix in ((-1,"L"),(1,"R")):
    for axle,wy in (("F",-1.48),("R",1.48)):
        p=cyl(f"COLLISION_WHEEL_{axle}_{suffix}",(side*.92,wy,.43),.36,.20,None,COLLISION,"X",24,0)
        p.display_type="WIRE"; p.hide_render=True; p.hide_viewport=True

# Group body, glazing, lights, thrusters and underbody under a single vehicle root.
for col in (BODY_COL,GLASS,LIGHTS,THRUSTERS,UNDER):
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
    bevel(ob,.0035,2)

# Review camera and large softboxes.
def look_at(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
cam_data=bpy.data.cameras.new("EKOMOTION_REVIEW_CAMERA")
cam=bpy.data.objects.new("EKOMOTION_REVIEW_CAMERA",cam_data); STUDIO.objects.link(cam); scene.camera=cam
cam_data.lens=55
def area(name,loc,power,color,size):
    d=bpy.data.lights.new(name,"AREA"); d.energy=power; d.color=color; d.shape="DISK"; d.size=size
    o=bpy.data.objects.new(name,d); STUDIO.objects.link(o); o.location=loc; look_at(o,(0,0,.82))
area("KEY_SOFTBOX",(4.5,-4,6),1800,(.73,.84,1),5)
area("FILL_SOFTBOX",(-4,-1,3.4),1250,(.32,.58,1),4)
area("REAR_RIM",(0,4.5,4.5),2100,(1,.48,.22),3.5)
area("TOP_STRIP",(0,0,6.8),1300,(.9,.95,1),4)
world=bpy.data.worlds.new("EkoMotion | midnight studio") if not bpy.data.worlds else bpy.data.worlds[0]
scene.world=world; world.use_nodes=True
world.node_tree.nodes["Background"].inputs[0].default_value=(.014,.021,.03,1)
world.node_tree.nodes["Background"].inputs[1].default_value=.45

# Workbench renders are deterministic on headless CI and expose surface transitions and silhouette.
scene.render.engine="BLENDER_WORKBENCH"
scene.display.shading.light="STUDIO"
scene.display.shading.color_type="MATERIAL"
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type="BOTH"
scene.render.resolution_x,scene.render.resolution_y=960,540
scene.render.resolution_percentage=100
views={
 "hero":((5.6,-7.2,3.3),(0,0,.82)),
 "front":((0,-8.5,2),(0,0,.82)),
 "rear":((0,8.5,2),(0,0,.82)),
 "side":((8.8,0,1.9),(0,0,.82)),
 "top":((0,0,9.5),(0,0,.4)),
 "front_three_quarter":((5.8,-7.2,3),(0,0,.82)),
 "rear_three_quarter":((5.8,7.2,3),(0,0,.82))
}
for name,(loc,target) in views.items():
    cam.location=loc; look_at(cam,target)
    scene.render.filepath=str(OUT/"reviews"/(name+".png"))
    bpy.ops.render.render(write_still=True)

# 32-frame turntable preview: encode PNGs as MP4 in the GitHub workflow.
scene.render.resolution_x,scene.render.resolution_y=480,270
for frame in range(32):
    t=2*math.pi*frame/32
    cam.location=(7.8*math.sin(t),-7.8*math.cos(t),2.9)
    look_at(cam,(0,0,.82))
    scene.render.filepath=str(OUT/"turntable_frames"/f"frame_{frame+1:03d}.png")
    bpy.ops.render.render(write_still=True)

# Select only game-visible vehicle collections for GLB; no collision or studio objects.
export_cols=(BODY_COL,GLASS,WHEELS,LIGHTS,THRUSTERS,UNDER)
export_objects=[ob for col in export_cols for ob in col.objects]
bpy.ops.object.select_all(action="DESELECT")
for ob in export_objects: ob.hide_set(False); ob.select_set(True)
root.select_set(True)
bpy.context.view_layer.objects.active=body
glb=OUT/"EkoMotion_V1_Redesigned.glb"
props={p.identifier for p in bpy.ops.export_scene.gltf.get_rna_type().properties}
kwargs={"filepath":str(glb),"export_format":"GLB","use_selection":True,"export_apply":True,
        "export_yup":True,"export_cameras":False,"export_lights":False,"export_materials":"EXPORT"}
bpy.ops.export_scene.gltf(**{k:v for k,v in kwargs.items() if k in props})

scene.frame_set(1)
cam.location=(5.8,-7.2,3); look_at(cam,(0,0,.82))
blend=OUT/"EkoMotion_V1_Redesigned.blend"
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
 "asset":"EkoMotion V1","status":"BUILT_PREVIEW_PENDING_GAME_INTEGRATION",
 "blender_version":bpy.app.version_string,"body_dimensions_m":dimensions(body),
 "greenhouse_dimensions_m":dimensions(greenhouse),"mesh_objects":mesh_count,"estimated_triangles":tris,
 "wheel_pivots":["wheel_FL","wheel_FR","wheel_RL","wheel_RR"],
 "thruster_fx_anchors":["THRUSTER_FX_L","THRUSTER_FX_R"],
 "files":{"blend":blend.name,"glb":glb.name,"review_views":sorted(p.name for p in (OUT/"reviews").glob("*.png")),"turntable_frames":32},
 "note":"Separate source and game asset; existing game model is not replaced."
}
(OUT/"build_metadata.json").write_text(json.dumps(meta,indent=2),encoding="utf-8")
print("EKOMOTION_BUILD_COMPLETE",json.dumps(meta),flush=True)
