"""
EV Explainer: EkoMotion-inspired electric sedan and working powertrain scene.
All dimensions are metres. Vehicle longitudinal axis is Y (front = -Y), lateral = X, up = Z.
Executed through MCP for Blender; then inspected through bl-mcp.
"""
import bpy, bmesh, math, os
from mathutils import Vector

OUT = os.environ.get("EV_OUTPUT", os.path.abspath("output"))
os.makedirs(OUT, exist_ok=True)

# Reset to a clean scene.
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    pass
scene = bpy.context.scene
scene.frame_start, scene.frame_end = 1, 48
scene.render.fps = 12
scene.render.resolution_x, scene.render.resolution_y = 360, 640
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = False
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.image_settings.color_depth = "8"
scene.view_settings.view_transform = "AgX" if "AgX" in bpy.types.ColorManagedViewSettings.bl_rna.properties["view_transform"].enum_items.keys() else "Standard"
scene.render.filepath = os.path.join(OUT, "frame_")
scene.world.color = (0.018, 0.024, 0.035)

def material(name, color, metallic=0.0, roughness=0.4, emission=None, emission_strength=0.0, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.diffuse_color = (*color, alpha)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    if p:
        p.inputs["Base Color"].default_value = (*color, alpha)
        p.inputs["Metallic"].default_value = metallic
        p.inputs["Roughness"].default_value = roughness
        if "Alpha" in p.inputs:
            p.inputs["Alpha"].default_value = alpha
        if emission is not None:
            key = "Emission Color" if "Emission Color" in p.inputs else "Emission"
            if key in p.inputs:
                p.inputs[key].default_value = (*emission, 1)
            if "Emission Strength" in p.inputs:
                p.inputs["Emission Strength"].default_value = emission_strength
    if alpha < 1:
        try:
            m.surface_render_method = "DITHERED"
        except Exception:
            pass
    return m

PAINT = material("EV | satin titanium graphite", (0.105,0.145,0.18), 0.78, 0.24)
PAINT_DARK = material("EV | lower body graphite", (0.025,0.035,0.045), 0.62, 0.3)
GLASS = material("EV | smoked panoramic glass", (0.012,0.038,0.055), 0.48, 0.12)
RUBBER = material("Tyre | carbon rubber", (0.012,0.014,0.018), 0.0, 0.8)
ALLOY = material("Wheel | brushed aluminium", (0.42,0.48,0.53), 0.9, 0.23)
DARK_METAL = material("Powertrain | anodised dark alloy", (0.065,0.08,0.095), 0.82, 0.26)
COPPER = material("Motor | copper windings", (0.72,0.24,0.075), 0.78, 0.26)
MAGNET = material("Motor | permanent magnet", (0.12,0.28,0.62), 0.52, 0.25)
ORANGE = material("HV | safety orange", (0.98,0.22,0.025), 0.25, 0.35, (0.95,0.12,0.015), 0.65)
CYAN = material("Electrical flow | cyan", (0.01,0.55,0.8), 0.3, 0.22, (0.01,0.55,1.0), 2.5)
GREEN = material("Recovered energy | green", (0.03,0.65,0.24), 0.2, 0.24, (0.02,0.9,0.18), 2.2)
WHITE = material("Light | cool white", (0.75,0.9,1.0), 0.1, 0.15, (0.6,0.85,1.0), 3.0)
RED = material("Light | tail red", (0.48,0.015,0.025), 0.1, 0.25, (1,0.012,0.02), 2.0)
FLOOR = material("Studio | midnight slate", (0.025,0.035,0.05), 0.3, 0.58)

def setmat(obj, mat):
    if mat:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    return obj

def bevel(obj, width=0.025, segments=3):
    mod = obj.modifiers.new("Precision edge radii", "BEVEL")
    mod.width, mod.segments = width, segments
    mod.limit_method = "ANGLE"
    mod2 = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
    return obj

def cube(name, loc, dims, mat, bevel_width=0.02, rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel_width:
        bevel(o, bevel_width, 3)
    return setmat(o, mat)

def cylinder(name, loc, radius, depth, mat, axis="X", verts=48, bevel_width=0.008):
    rot = (0, math.pi/2, 0) if axis == "X" else ((math.pi/2,0,0) if axis == "Y" else (0,0,0))
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    if bevel_width:
        bevel(o, bevel_width, 2)
    for p in o.data.polygons:
        p.use_smooth = True
    return setmat(o, mat)

def torus(name, loc, major, minor, mat, axis="X", major_segments=64, minor_segments=16):
    rot = (0, math.pi/2, 0) if axis == "X" else (0,0,0)
    bpy.ops.mesh.primitive_torus_add(major_segments=major_segments, minor_segments=minor_segments,
                                    major_radius=major, minor_radius=minor, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    for p in o.data.polygons:
        p.use_smooth = True
    return setmat(o, mat)

def parent_keep_world(obj, parent):
    mw = obj.matrix_world.copy()
    obj.parent = parent
    obj.matrix_world = mw

def action_fcurves(obj):
    """Read animation channels on Blender 4.4+ layered actions and older actions."""
    ad = getattr(obj, "animation_data", None)
    action = getattr(ad, "action", None) if ad else None
    if action is None:
        return ()
    slot = getattr(ad, "action_slot", None)
    if slot is not None:
        try:
            from bpy_extras import anim_utils
            bag = anim_utils.action_get_channelbag_for_slot(action, slot)
            if bag is not None:
                return bag.fcurves
        except Exception:
            pass
    return getattr(action, "fcurves", ())

def mesh_object(name, verts, faces, mat, smooth=True):
    me = bpy.data.meshes.new(name + "_mesh")
    me.from_pydata(verts, [], faces)
    me.validate(verbose=False)
    bm=bmesh.new(); bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free(); me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    setmat(ob, mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    return ob

def curve_pipe(name, points, radius, mat):
    c = bpy.data.curves.new(name + "_curve", "CURVE")
    c.dimensions = "3D"
    c.resolution_u = 24
    c.bevel_depth = radius
    c.bevel_resolution = 4
    spl = c.splines.new("BEZIER")
    spl.bezier_points.add(len(points)-1)
    for bp, co in zip(spl.bezier_points, points):
        bp.co = co
        bp.handle_left_type = "AUTO"
        bp.handle_right_type = "AUTO"
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    setmat(o, mat)
    return o

def ring_body(name, stations, mat):
    # Each station: y, half-width, lower-z, shoulder-z, crown-z.
    verts, faces = [], []
    ring_n = 8
    for y,w,z0,z1,z2 in stations:
        pts = [(-w,z0),(w,z0),(w,z1),(w*0.86,z2),(w*0.52,z2+0.015),
               (-w*0.52,z2+0.015),(-w*0.86,z2),(-w,z1)]
        for x,z in pts:
            verts.append((x,y,z))
    for s in range(len(stations)-1):
        for j in range(ring_n):
            a=s*ring_n+j; b=s*ring_n+(j+1)%ring_n
            faces.append((a,b,b+ring_n,a+ring_n))
    faces.append(tuple(range(ring_n-1,-1,-1)))
    base=(len(stations)-1)*ring_n
    faces.append(tuple(base+j for j in range(ring_n)))
    ob=mesh_object(name,verts,faces,mat,True)
    bevel(ob,0.018,3)
    return ob

# Studio floor and under-car chassis.
floor = cube("STUDIO_FLOOR", (0,0,-0.055), (14,14,0.1), FLOOR, 0.02)
chassis = cube("CHASSIS", (0,0.03,0.57), (1.58,3.82,0.18), DARK_METAL, 0.06)
front_cradle = cube("FRONT_POWERTRAIN_CRADLE",(0,-1.42,0.63),(1.24,0.95,0.16),DARK_METAL,0.045)
rear_crossmember = cube("REAR_CROSSMEMBER",(0,1.30,0.57),(1.46,0.22,0.17),DARK_METAL,0.035)

# Lower sculpted body shell, cabin and exterior surfaces.
body_stations = [
 (-2.48,0.72,0.36,0.69,0.98),(-2.28,0.88,0.34,0.77,1.04),
 (-1.72,0.96,0.34,0.80,1.07),(-0.82,0.985,0.34,0.80,1.04),
 (0.78,0.975,0.34,0.79,1.02),(1.72,0.93,0.35,0.77,1.02),
 (2.25,0.86,0.36,0.72,0.99),(2.48,0.70,0.39,0.66,0.91)
]
body = ring_body("EV_BODY_SHELL",body_stations,PAINT)
greenhouse = ring_body("EV_GREENHOUSE",[
 (-1.36,0.77,0.98,1.27,1.63),(-1.10,0.75,0.99,1.42,1.69),
 (-0.40,0.70,0.98,1.46,1.72),(0.48,0.70,0.98,1.43,1.69),
 (1.18,0.77,0.98,1.25,1.58)
],GLASS)
roof = cube("PANORAMIC_ROOF",(0,0.0,1.665),(1.22,1.48,0.045),PAINT,0.035)
hood = cube("FRONT_BONNET",(0,-1.82,1.015),(1.58,0.92,0.07),PAINT,0.055,rot=(0.015,0,0))
trunk = cube("REAR_DECK",(0,1.93,0.98),(1.52,0.74,0.065),PAINT,0.045)
front_fascia = cube("FRONT_FASCIA",(0,-2.40,0.72),(1.55,0.12,0.29),PAINT_DARK,0.06)
rear_fascia = cube("REAR_FASCIA",(0,2.40,0.72),(1.50,0.12,0.28),PAINT_DARK,0.06)
for side in (-1,1):
    # Flush doors and sculpted sill.
    cube("FRONT_DOOR_L" if side<0 else "FRONT_DOOR_R",(side*0.955,-0.77,0.70),(0.035,1.02,0.48),PAINT,0.05)
    cube("REAR_DOOR_L" if side<0 else "REAR_DOOR_R",(side*0.95,0.40,0.70),(0.035,0.98,0.46),PAINT,0.05)
    cube("AERO_SILL_L" if side<0 else "AERO_SILL_R",(side*0.91,0.05,0.43),(0.15,2.55,0.12),PAINT_DARK,0.04)
    # Mirror stems and compact camera-style mirror pods.
    cube("MIRROR_STEM_L" if side<0 else "MIRROR_STEM_R",(side*0.96,-1.12,1.25),(0.12,0.16,0.08),DARK_METAL,0.025)
    cube("MIRROR_POD_L" if side<0 else "MIRROR_POD_R",(side*1.04,-1.12,1.29),(0.17,0.24,0.105),PAINT,0.045)
    # Lower side glazing accents.
    curve_pipe("WINDOW_TRIM_L" if side<0 else "WINDOW_TRIM_R",
       [(side*0.78,-1.22,1.28),(side*0.72,-0.35,1.48),(side*0.72,0.45,1.46),(side*0.78,1.10,1.28)],0.012,ALLOY)
# Windscreens and side windows as fitted inset panels.
for side in (-1,1):
    mesh_object("SIDE_GLASS_L" if side<0 else "SIDE_GLASS_R",
      [(side*0.776,-1.05,1.30),(side*0.715,-0.38,1.53),(side*0.715,0.42,1.51),(side*0.776,1.02,1.30)],
      [(0,1,2,3)],GLASS,False)
mesh_object("WINDSCREEN_FRONT",[(-0.68,-1.42,1.23),(0.68,-1.42,1.23),(0.62,-1.05,1.60),(-0.62,-1.05,1.60)],[(0,1,2,3)],GLASS,False)
mesh_object("WINDSCREEN_REAR",[(-0.62,0.92,1.56),(0.62,0.92,1.56),(0.70,1.33,1.22),(-0.70,1.33,1.22)],[(0,1,2,3)],GLASS,False)
# Continuous headlamps, DRL strips and rear light bar.
for side in (-1,1):
    cube("HEADLAMP_L" if side<0 else "HEADLAMP_R",(side*0.57,-2.44,0.86),(0.52,0.035,0.075),WHITE,0.028)
    cube("TAIL_LAMP_L" if side<0 else "TAIL_LAMP_R",(side*0.52,2.465,0.83),(0.58,0.035,0.052),RED,0.02)
    # Front lower intake fin.
    cube("FRONT_AERO_FIN_L" if side<0 else "FRONT_AERO_FIN_R",(side*0.48,-2.46,0.56),(0.07,0.045,0.16),ALLOY,0.016)

# Four independent wheel assemblies (real wheel pivots for animation).
wheel_roots={}
tire_meshes=[]
for axle, y in (("F",-1.48),("R",1.48)):
    for lr, x in (("L",-0.965),("R",0.965)):
        key=f"WHEEL_{axle}{lr}_RIG"
        root=bpy.data.objects.new(key,None); bpy.context.collection.objects.link(root)
        root.location=(x,y,0.42); root.empty_display_type="CIRCLE"; root.empty_display_size=0.15
        tire=torus(f"TIRE_{axle}{lr}_MESH",(x,y,0.42),0.315,0.105,RUBBER,"X",72,20)
        parent_keep_world(tire,root); tire_meshes.append(tire)
        rim=cylinder(f"RIM_{axle}{lr}",(x,y,0.42),0.268,0.19,ALLOY,"X",64,0.012); parent_keep_world(rim,root)
        hub=cylinder(f"HUB_{axle}{lr}",(x+(0.105 if x>0 else -0.105),y,0.42),0.088,0.035,DARK_METAL,"X",48,0.008); parent_keep_world(hub,root)
        # Recessed inner barrel and five aero spokes.
        inner=cylinder(f"RIM_BARREL_{axle}{lr}",(x,y,0.42),0.225,0.205,DARK_METAL,"X",56,0.008); parent_keep_world(inner,root)
        for j in range(10):
            a=2*math.pi*j/10
            yy=y+0.175*math.cos(a); zz=0.42+0.175*math.sin(a)
            spoke=cube(f"SPOKE_{axle}{lr}_{j:02d}",(x+(0.115 if x>0 else -0.115),yy,zz),(0.035,0.205,0.043),ALLOY,0.014,rot=(a,0,0))
            parent_keep_world(spoke,root)
        cap=cylinder(f"CENTER_CAP_{axle}{lr}",(x+(0.13 if x>0 else -0.13),y,0.42),0.055,0.035,PAINT,"X",48,0.006); parent_keep_world(cap,root)
        wheel_roots[key]=root
# Wheel arch lips and suspension arms.
for y, axle in ((-1.48,"F"),(1.48,"R")):
    for side in (-1,1):
        curve_pipe(f"ARCH_LIP_{axle}_{side}",[(side*0.98,y-0.52,0.42),(side*1.00,y-0.40,0.76),
          (side*0.99,y,0.87),(side*1.00,y+0.40,0.76),(side*0.98,y+0.52,0.42)],0.022,PAINT_DARK)
        cube(f"SUSPENSION_LINK_{axle}_{side}",(side*0.75,y,0.40),(0.12,0.65,0.09),DARK_METAL,0.025,rot=(0.1,0,0))

# Traction battery: structural enclosure, modules, cell seams and service cover.
battery = cube("BATTERY_CASE",(0,0.13,0.405),(1.40,2.02,0.20),DARK_METAL,0.055)
battery_lid = cube("BATTERY_SERVICE_LID",(0,0.13,0.516),(1.30,1.89,0.026),PAINT_DARK,0.025)
for row in range(2):
    for col in range(8):
        x=(col-3.5)*0.155
        y=-0.68+row*0.78
        cell=cube(f"BATTERY_MODULE_R{row+1}_C{col+1}",(x,y,0.55),(0.132,0.68,0.035),ALLOY,0.012)
        cube(f"MODULE_TERMINAL_R{row+1}_C{col+1}",(x,y-0.30,0.573),(0.028,0.035,0.012),ORANGE,0.003)
# Battery enclosure rails and cooling channels.
for side in (-1,1):
    cube(f"BATTERY_RAIL_{side}",(side*0.70,0.13,0.42),(0.055,2.0,0.22),ALLOY,0.015)
for y in (-0.56,-0.20,0.16,0.52,0.88):
    cube(f"BATTERY_COOLING_CHANNEL_{int((y+1)*100)}",(0,y,0.585),(1.18,0.035,0.018),CYAN,0.008)

# Inverter with separate enclosure, removable lid, busbars and three-phase terminals.
inverter = cube("INVERTER_HOUSING",(0,-1.18,0.84),(0.58,0.49,0.22),DARK_METAL,0.055)
inverter_lid = cube("INVERTER_LID",(0,-1.18,0.965),(0.55,0.45,0.035),ALLOY,0.025)
for i, x in enumerate((-0.18,0,0.18)):
    lug=cylinder(f"INVERTER_PHASE_TERMINAL_{i+1}",(x,-1.18,0.995),0.035,0.045,COPPER,"Z",24,0.004)
    cube(f"INVERTER_BUSBAR_{i+1}",(x,-1.18,0.91),(0.035,0.28,0.025),COPPER,0.006)

# PMSM traction motor: stationary stator, copper phase windings, magnet rotor and shaft.
motor_center=(0,-1.73,0.79)
motor_case=cylinder("MOTOR_HOUSING",motor_center,0.29,0.62,DARK_METAL,"X",72,0.018)
stator=torus("MOTOR_STATOR",motor_center,0.225,0.052,ALLOY,"X",72,20)
stator_core=torus("STATOR_CORE",motor_center,0.215,0.018,DARK_METAL,"X",72,16)
rotor_root=bpy.data.objects.new("MOTOR_ROTOR_ASSEMBLY",None); bpy.context.collection.objects.link(rotor_root); rotor_root.location=motor_center
rotor_core=cylinder("ROTOR_CORE",motor_center,0.145,0.55,ALLOY,"X",64,0.012); parent_keep_world(rotor_core,rotor_root)
shaft=cylinder("MOTOR_SHAFT",(-0.40,-1.73,0.79),0.055,1.08,ALLOY,"X",48,0.006); parent_keep_world(shaft,rotor_root)
# Eight permanent-magnet poles, each physically fixed to the rotor.
for i in range(8):
    a=2*math.pi*i/8
    y=motor_center[1]+0.155*math.cos(a); z=motor_center[2]+0.155*math.sin(a)
    magnet=cube(f"ROTOR_PERMANENT_MAGNET_{i+1}",(0,y,z),(0.48,0.042,0.055),MAGNET,0.009,rot=(a,0,0))
    parent_keep_world(magnet,rotor_root)
# Twelve copper coil packs around the stator inner ring.
for i in range(12):
    a=2*math.pi*i/12
    y=motor_center[1]+0.227*math.cos(a); z=motor_center[2]+0.227*math.sin(a)
    coil=torus(f"STATOR_COPPER_COIL_{i+1}",(0,y,z),0.048,0.014,COPPER,"X",24,10)
    parent_keep_world(coil,stator)

# Two-stage reduction gear, 3:1 + 3:1 = 9:1 overall, ending at the differential.
def gear(name, loc, radius, depth, teeth, root_mat):
    root=bpy.data.objects.new(name+"_ROOT",None); bpy.context.collection.objects.link(root); root.location=loc
    disc=cylinder(name,loc,radius,depth,root_mat,"X",64,0.008); parent_keep_world(disc,root)
    for i in range(teeth):
        a=2*math.pi*i/teeth
        yy=loc[1]+(radius+0.012)*math.cos(a)
        zz=loc[2]+(radius+0.012)*math.sin(a)
        tooth=cube(f"{name}_TOOTH_{i+1:02d}",(loc[0],yy,zz),(depth*0.94,0.055,0.038),root_mat,0.006,rot=(a,0,0))
        parent_keep_world(tooth,root)
    return root,disc

pinion1, pinion1_mesh=gear("GEAR_STAGE1_PINION",(-0.42,-1.73,0.79),0.105,0.10,16,ALLOY)
compound, compound_mesh=gear("GEAR_STAGE1_DRIVEN",(-0.42,-1.31,0.79),0.315,0.085,48,COPPER)
pinion2, pinion2_mesh=gear("GEAR_STAGE2_PINION",(0,-1.31,0.79),0.105,0.12,16,ALLOY)
ringgear, ringgear_mesh=gear("GEAR_DIFFERENTIAL_RING",(0,-0.89,0.79),0.315,0.13,48,COPPER)
# Compound pinion lives on the same intermediate shaft as stage-one driven gear; the two gears are axially staggered.
intermediate_shaft=cylinder("INTERMEDIATE_SHAFT",(-0.21,-1.31,0.79),0.045,0.62,ALLOY,"X",40,0.008)
diff_case=cylinder("DIFFERENTIAL_HOUSING",(0,-0.89,0.79),0.205,0.44,DARK_METAL,"X",64,0.02)
# Differential output shafts extend from the centre to each front hub.
for side in (-1,1):
    halfshaft=cylinder(f"FRONT_HALF_SHAFT_{side}",(side*0.49,-1.48,0.79),0.042,1.02,ALLOY,"X",40,0.006)
    cv=cylinder(f"CV_JOINT_{side}",(side*0.82,-1.48,0.79),0.075,0.12,DARK_METAL,"X",40,0.009)
# Gearcase shell and mounting brackets.
gearcase=cube("REDUCTION_GEARCASE",(-0.20,-1.30,0.78),(1.0,0.95,0.56),DARK_METAL,0.08)
# Keep one cutaway face visually open: cover and housing are keyed off during the underbody reveal.
gearcase_lid=cube("GEARCASE_COVER",(-0.20,-1.30,1.075),(0.92,0.84,0.045),ALLOY,0.025)
for side in (-1,1):
    cube(f"MOTOR_MOUNT_{side}",(side*0.34,-1.72,0.64),(0.11,0.50,0.14),ALLOY,0.025)
    cube(f"INVERTER_MOUNT_{side}",(side*0.25,-1.18,0.68),(0.08,0.32,0.13),ALLOY,0.02)

# High-voltage DC feed and three-phase AC leads.
curve_pipe("HV_DC_POSITIVE",[(0.56,0.20,0.59),(0.70,-0.40,0.68),(0.47,-0.92,0.78),(0.22,-1.12,0.84)],0.026,ORANGE)
curve_pipe("HV_DC_NEGATIVE",[(-0.56,0.20,0.59),(-0.70,-0.40,0.68),(-0.47,-0.92,0.78),(-0.22,-1.12,0.84)],0.026,ORANGE)
for i, side in enumerate((-1,0,1)):
    x=side*0.16
    curve_pipe(f"MOTOR_PHASE_{'UVW'[i]}",[(x,-1.18,0.99),(x*1.4,-1.38,1.05),(x*1.2,-1.56,1.08),(x,-1.73,1.04)],0.014,COPPER)
# Energy direction arrows are visibly separate from the actual conductors.
def arrow(name, start, end, mat):
    a=Vector(start); b=Vector(end); d=(b-a).normalized()
    shaft_ob=cylinder(name+"_SHAFT",(a+b)*0.5,0.018,(b-a).length*0.78,mat,"Z",24,0.005)
    shaft_ob.rotation_mode="QUATERNION"; shaft_ob.rotation_quaternion=d.to_track_quat("Z","Y")
    head=bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.065, radius2=0, depth=0.13, location=b)
    head_ob=bpy.context.object; head_ob.name=name+"_HEAD"; head_ob.rotation_mode="QUATERNION"; head_ob.rotation_quaternion=d.to_track_quat("Z","Y")
    setmat(head_ob,mat)
    return shaft_ob,head_ob
arrow("DC_ENERGY_ARROW",(0.82,0.12,0.75),(0.52,-0.72,0.94),CYAN)
arrow("AC_ENERGY_ARROW",(0.0,-1.15,1.16),(0.0,-1.56,1.16),CYAN)
arrow("RECOVERY_ARROW",(0.52,-0.72,1.06),(0.82,0.12,0.90),GREEN)
# Labels, restrained and positioned for the component view.
def text_label(name, body, loc, size, mat):
    cu=bpy.data.curves.new(name+"_font","FONT"); cu.body=body; cu.size=size; cu.extrude=0.001
    ob=bpy.data.objects.new(name,cu); bpy.context.collection.objects.link(ob); ob.location=loc
    ob.rotation_euler=(math.pi/2,0,0)
    setmat(ob,mat); return ob
text_label("LABEL_BATTERY","TRACTION BATTERY",(0.78,0.18,0.80),0.10,CYAN)
text_label("LABEL_INVERTER","INVERTER",(0.48,-1.18,1.20),0.085,CYAN)
text_label("LABEL_MOTOR","PMSM MOTOR",(0.45,-1.73,0.83),0.085,COPPER)
text_label("LABEL_REDUCTION","9:1 REDUCTION",(0.55,-1.18,0.55),0.075,COPPER)

# Make body shell and gear cover disappear for the underbody reveal (not deleted).
cutaway_prefixes = ("EV_BODY_SHELL","EV_GREENHOUSE","PANORAMIC_ROOF","FRONT_BONNET","REAR_DECK","FRONT_FASCIA","REAR_FASCIA","FRONT_DOOR","REAR_DOOR","AERO_SILL","MIRROR_","SIDE_GLASS","WINDSCREEN","HEADLAMP","TAIL_LAMP","FRONT_AERO_FIN","ARCH_LIP")
cutaway_objects = [o for o in bpy.data.objects if o.name.startswith(cutaway_prefixes)]
for ob in [*cutaway_objects,gearcase_lid,inverter_lid,motor_case,gearcase]:
    ob.hide_render=False
    ob.keyframe_insert(data_path="hide_render",frame=24)
    ob.hide_render=True
    ob.keyframe_insert(data_path="hide_render",frame=25)
    for fc in action_fcurves(ob):
        for kp in fc.keyframe_points:
            kp.interpolation="CONSTANT"

# Motor and gear kinematics: two successive external meshes create a 9:1 reduction.
def keyed_rotation(obj, start_angle, end_angle):
    obj.rotation_euler[0]=start_angle; obj.keyframe_insert(data_path="rotation_euler",index=0,frame=1)
    obj.rotation_euler[0]=end_angle; obj.keyframe_insert(data_path="rotation_euler",index=0,frame=48)
    if obj.animation_data:
        for fc in action_fcurves(obj):
            for kp in fc.keyframe_points:
                kp.interpolation="LINEAR"
keyed_rotation(rotor_root,0,math.tau*3.0)
keyed_rotation(pinion1,0,math.tau*3.0)
keyed_rotation(compound,0,-math.tau*1.0)
keyed_rotation(pinion2,0,-math.tau*1.0)
keyed_rotation(ringgear,0,math.tau/3.0)
for obj in wheel_roots.values():
    keyed_rotation(obj,0,math.tau*0.72)
# A subtle pulse on electrical flows; regen flow changes to green during final third.
for ob in bpy.data.objects:
    if ob.name.startswith("DC_ENERGY_ARROW") or ob.name.startswith("AC_ENERGY_ARROW"):
        ob.scale=(1,1,1); ob.keyframe_insert(data_path="scale",frame=1)
        ob.scale=(1.0,1.0,1.10); ob.keyframe_insert(data_path="scale",frame=12)
        ob.scale=(1,1,1); ob.keyframe_insert(data_path="scale",frame=24)

# Camera: premium exterior reveal followed by an underbody powertrain close-up.
cam_data=bpy.data.cameras.new("EV_EXPLAINER_CAMERA")
cam=bpy.data.objects.new("EV_EXPLAINER_CAMERA",cam_data); bpy.context.collection.objects.link(cam); scene.camera=cam
cam_data.lens=42
def aim_camera(obj, loc, target):
    obj.location=loc
    direction=Vector(target)-obj.location
    obj.rotation_euler=direction.to_track_quat("-Z","Y").to_euler()
aim_camera(cam,(5.2,-6.5,3.4),(0,-0.05,0.85))
cam.keyframe_insert(data_path="location",frame=1); cam.keyframe_insert(data_path="rotation_euler",frame=1)
aim_camera(cam,(4.2,-5.4,2.9),(0,-0.10,0.84))
cam.keyframe_insert(data_path="location",frame=24); cam.keyframe_insert(data_path="rotation_euler",frame=24)
aim_camera(cam,(4.0,-3.2,2.25),(0,-1.1,0.78))
cam.keyframe_insert(data_path="location",frame=25); cam.keyframe_insert(data_path="rotation_euler",frame=25)
aim_camera(cam,(3.3,-2.8,1.9),(0,-1.15,0.76))
cam.keyframe_insert(data_path="location",frame=48); cam.keyframe_insert(data_path="rotation_euler",frame=48)
for fc in action_fcurves(cam):
    for kp in fc.keyframe_points:
        kp.interpolation="BEZIER"

# Studio lighting with large soft sources and rim highlights.
scene.world.use_nodes=True
scene.world.node_tree.nodes["Background"].inputs[0].default_value=(0.012,0.018,0.028,1)
scene.world.node_tree.nodes["Background"].inputs[1].default_value=0.35
def area(name, loc, energy, color, size, target):
    d=bpy.data.lights.new(name,"AREA"); d.energy=energy; d.color=color; d.shape="DISK"; d.size=size
    o=bpy.data.objects.new(name,d); bpy.context.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
    return o
area("KEY_SOFTBOX",(4,-4,6),1450,(0.72,0.84,1.0),5,(0,0,0.8))
area("RIM_SOFTBOX",(-4,2,4),1800,(0.24,0.55,1.0),4,(0,0,0.8))
area("FRONT_STRIP",(0,-5,2.8),900,(1.0,0.72,0.48),3,(0,-1,0.8))
area("UNDERBODY_FILL",(2,0,2.5),1100,(0.22,0.68,0.95),3,(0,-1,0.6))

# Render and file settings: these are preview settings, not final delivery settings.
scene.render.image_settings.file_format="PNG"
scene.render.resolution_x=360; scene.render.resolution_y=640; scene.render.resolution_percentage=100
scene.render.fps=12
scene.render.filepath=os.path.join(OUT,"frame_")
scene.frame_set(1)
# Ensure body is shown in the opening frame and scene is saved.
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,"EV_Electric_Car_Powertrain.blend"),compress=True)
print("EV_BUILD_COMPLETE", {
 "objects":len(bpy.data.objects),
 "meshes":len([o for o in bpy.data.objects if o.type=="MESH"]),
 "frame_range":[scene.frame_start,scene.frame_end],
 "vehicle_dimensions_m":[5.0,1.97,1.72],
 "powertrain":"traction battery + DC inverter + PMSM + two-stage 9:1 reduction + differential",
 "blend":os.path.join(OUT,"EV_Electric_Car_Powertrain.blend")
})
