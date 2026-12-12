import bpy, math
from mathutils import Vector

# EV explainer master scene. Units: metres, Z up. Built for inspection and shot animation.
# Run in a clean Blender scene. All primary parts have stable names for bl-mcp checks.

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.meshes, bpy.data.curves, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
    pass

scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.render.engine = "BLENDER_EEVEE_NEXT"
scene.render.resolution_x = 1080
scene.render.resolution_y = 1920
scene.render.resolution_percentage = 50
scene.render.fps = 30
scene.frame_start, scene.frame_end = 1, 1950
scene.render.image_settings.file_format = "PNG"
scene.render.film_transparent = False

def mat(name, color, metallic=0.0, rough=0.4, emission=0.0):
    m=bpy.data.materials.new(name); m.diffuse_color=(*color,1)
    m.use_nodes=True; p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Metallic"].default_value=metallic
    p.inputs["Roughness"].default_value=rough
    if emission:
        p.inputs["Emission Color"].default_value=(*color,1)
        p.inputs["Emission Strength"].default_value=emission
    return m
paint=mat("Obsidian graphite automotive paint",(0.035,0.052,0.072),0.82,0.22)
glass=mat("Smoked panoramic glass",(0.012,0.025,0.04),0.35,0.12)
rubber=mat("Tyre rubber",(0.012,0.014,0.017),0.0,0.82)
alloy=mat("Machined alloy",(0.42,0.48,0.55),0.88,0.23)
copper=mat("Copper stator windings",(0.78,0.27,0.08),0.72,0.28)
steel=mat("Electrical steel",(0.23,0.29,0.34),0.82,0.3)
magnet=mat("Permanent magnet",(0.08,0.22,0.52),0.4,0.3)
cyan=mat("Drive energy cyan",(0.02,0.62,0.95),0.25,0.25,2.0)
green=mat("Recovered energy green",(0.05,0.72,0.28),0.2,0.25,1.6)
amber=mat("Torque amber",(1.0,0.38,0.04),0.25,0.25,1.2)
floor_mat=mat("Studio floor",(0.025,0.033,0.045),0.2,0.48)

def assign(o,m):
    if m: o.data.materials.append(m)
    return o
def cube(name, loc, scale, material, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o=bpy.context.object; o.name=name
    o.dimensions=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=o.modifiers.new("Precision edge radii","BEVEL"); mod.width=bevel; mod.segments=3
        o.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
    return assign(o,material)
def cyl(name, loc, radius, depth, material, axis="X", vertices=48):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc)
    o=bpy.context.object; o.name=name
    if axis=="Y": o.rotation_euler[0]=math.pi/2
    elif axis=="X": o.rotation_euler[1]=math.pi/2
    return assign(o,material)
def torus(name, loc, major, minor, material, axis="X"):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=64, minor_segments=16, location=loc)
    o=bpy.context.object; o.name=name
    if axis=="X": o.rotation_euler[1]=math.pi/2
    return assign(o,material)
def collection(name):
    c=bpy.data.collections.new(name); scene.collection.children.link(c); return c
collections={n:collection(n) for n in ["VEHICLE","BATTERY","INVERTER","MOTOR_PMSM","REDUCTION_GEAR","DIFFERENTIAL","ROAD","CAMERAS","LIGHTS","FX_GUIDES"]}
def move_to(o, col):
    for c in list(o.users_collection): c.objects.unlink(o)
    collections[col].objects.link(o); return o

# Sedan exterior: 4.75 x 1.92 x 1.42 m, front at -Y.
body=move_to(cube("EV_Body_Shell",(0,0,0.77),(1.88,4.55,0.58),paint,0.22),"VEHICLE")
hood=move_to(cube("EV_Front_Hood",(0,-1.62,1.02),(1.78,1.25,0.16),paint,0.12),"VEHICLE")
roof=move_to(cube("EV_Glass_Roof",(0,0.18,1.49),(1.52,2.05,0.10),glass,0.22),"VEHICLE")
for side in [-1,1]:
    sill=move_to(cube(f"EV_Side_Sill_{side}",(side*0.91,0,0.58),(0.09,3.5,0.2),alloy,0.035),"VEHICLE")
    for y in [-1.42,1.42]:
        wheel=move_to(cyl(f"Wheel_{'L' if side<0 else 'R'}_{'Front' if y<0 else 'Rear'}",(side*0.94,y,0.48),0.39,0.22,rubber,"X"),"VEHICLE")
        rim=move_to(cyl(f"Alloy_Rim_{side}_{y}",(side*1.06,y,0.48),0.235,0.235,alloy,"X"),"VEHICLE")
        hub=move_to(cyl(f"Wheel_Hub_{side}_{y}",(side*1.19,y,0.48),0.07,0.24,steel,"X"),"VEHICLE")
        for i in range(5):
            a=i*2*math.pi/5
            spoke=move_to(cube(f"Rim_Spoke_{side}_{y}_{i}",(side*1.19,y+math.sin(a)*0.12,0.48+math.cos(a)*0.12),(0.035,0.22,0.035),alloy,0.012),"VEHICLE")
for y in [-1.95,1.95]:
    lamp=move_to(cube(f"LED_Lightbar_{y}",(0,y,0.83),(1.28,0.045,0.07),cyan,0.025),"VEHICLE")
# interior silhouette and window pillars
for side in [-1,1]:
    for y in [-0.78,0.82]:
        move_to(cube(f"Glass_Pillar_{side}_{y}",(side*0.73,y,1.32),(0.055,0.08,0.47),alloy,0.018),"VEHICLE")

# Traction battery under floor, modular pack cells.
battery=move_to(cube("Traction_Battery_Enclosure",(0,0.02,0.38),(1.28,2.55,0.22),steel,0.06),"BATTERY")
for x in [-0.43,-0.14,0.14,0.43]:
    for y in [-0.92,-0.48,-0.04,0.40,0.84]:
        move_to(cube(f"Battery_Module_{x}_{y}",(x,y,0.525),(0.22,0.34,0.075),alloy,0.025),"BATTERY")
# orange high-voltage bus to inverter
move_to(cube("HV_Busbar",(0.0,-1.0,0.65),(0.055,0.95,0.045),amber,0.018),"BATTERY")

# Inverter box near front axle
inv=move_to(cube("Traction_Inverter",(0,-1.42,0.62),(0.58,0.62,0.28),steel,0.055),"INVERTER")
for i in range(3):
    move_to(cube(f"Inverter_Phase_Terminal_{i+1}",(-0.18+i*0.18,-1.42,0.79),(0.07,0.11,0.055),copper,0.012),"INVERTER")

# PMSM motor: stationary stator, rotating shaft/rotor on Y axis
motor_center=(0,-0.36,0.68)
stator=move_to(cyl("PMSM_Stator_Core",motor_center,0.43,0.66,steel,"Y"),"MOTOR_PMSM")
# hollow appearance via central bore plus visible copper coil blocks around circumference
for i in range(12):
    a=2*math.pi*i/12
    coil=move_to(cube(f"Stator_Copper_Winding_{i:02d}",(0.37*math.cos(a),motor_center[1],motor_center[2]+0.37*math.sin(a)),(0.12,0.72,0.12),copper,0.025),"MOTOR_PMSM")
rotor=move_to(cyl("PMSM_Rotor_Core",(0,motor_center[1],motor_center[2]),0.22,0.78,alloy,"Y"),"MOTOR_PMSM")
shaft=move_to(cyl("Motor_Output_Shaft",(0,-0.86,0.68),0.075,0.48,steel,"Y"),"MOTOR_PMSM")
for i in range(4):
    a=i*math.pi/2
    move_to(cube(f"Rotor_Permanent_Magnet_{i}",(0.18*math.cos(a),motor_center[1],motor_center[2]+0.18*math.sin(a)),(0.10,0.70,0.075),magnet,0.012),"MOTOR_PMSM")

# reduction gear pair and differential, placed aft of motor for clean explainer cutaway
gear_a=move_to(cyl("Reduction_Input_Gear",(0,0.18,0.68),0.19,0.18,alloy,"Y"),"REDUCTION_GEAR")
gear_b=move_to(cyl("Reduction_Output_Gear",(0,0.55,0.68),0.39,0.18,alloy,"Y"),"REDUCTION_GEAR")
for i in range(16):
    a=2*math.pi*i/16
    move_to(cube(f"Input_Gear_Tooth_{i}",(0.19*math.cos(a),0.18,0.68+0.19*math.sin(a)),(0.085,0.20,0.07),steel,0.008),"REDUCTION_GEAR")
for i in range(32):
    a=2*math.pi*i/32
    move_to(cube(f"Output_Gear_Tooth_{i}",(0.39*math.cos(a),0.55,0.68+0.39*math.sin(a)),(0.08,0.20,0.075),steel,0.008),"REDUCTION_GEAR")
diff=move_to(cube("Differential_Housing",(0,0.98,0.68),(0.65,0.42,0.34),steel,0.09),"DIFFERENTIAL")
for side in [-1,1]:
    move_to(cyl(f"Half_Shaft_{side}",(side*0.58,0.98,0.68),0.055,0.72,alloy,"X"),"DIFFERENTIAL")

# Road platform and studio
move_to(cube("Road_Plane",(0,0,-0.055),(8,10,0.1),floor_mat,0.02),"ROAD")
# Animation: rotor spins; wheels spin; drive energy guide and regen guide are animated along timeline.
for frame,angle in [(1,0),(195,math.tau*3),(870,math.tau*15),(1290,math.tau*15),(1485,math.tau*16),(1815,math.tau*18),(1950,math.tau*18)]:
    rotor.rotation_euler[1]=angle; rotor.keyframe_insert(data_path="rotation_euler",frame=frame)
    shaft.rotation_euler[1]=angle; shaft.keyframe_insert(data_path="rotation_euler",frame=frame)
    for o in bpy.data.objects:
        if o.name.startswith("Wheel_"):
            o.rotation_euler[1]=angle*0.45; o.keyframe_insert(data_path="rotation_euler",frame=frame)
# energy-flow arrows represented as emissive bars; visibility keyed per phase
drive=move_to(cube("Drive_Energy_Flow",(0,-1.0,1.05),(0.06,1.7,0.06),cyan,0.02),"FX_GUIDES")
regen=move_to(cube("Regenerative_Energy_Flow",(0,-0.6,1.13),(0.06,1.6,0.06),green,0.02),"FX_GUIDES")
for frame,hide_drive,hide_regen in [(1,False,True),(435,False,True),(1485,False,True),(1486,True,False),(1815,True,False),(1816,True,True),(1950,True,True)]:
    drive.hide_render=hide_drive; drive.keyframe_insert(data_path="hide_render",frame=frame)
    regen.hide_render=hide_regen; regen.keyframe_insert(data_path="hide_render",frame=frame)

# Camera, lights, world
bpy.ops.object.camera_add(location=(7,-8,5))
cam=bpy.context.object; cam.name="Camera_EV_Hero"
direction=Vector((0,0.0,0.7))-cam.location; cam.rotation_euler=direction.to_track_quat("-Z","Y").to_euler()
cam.data.lens=52; scene.camera=cam; move_to(cam,"CAMERAS")
def area(name,loc,power,size,color):
    bpy.ops.object.light_add(type="AREA",location=loc); o=bpy.context.object; o.name=name
    o.data.energy=power; o.data.shape="DISK"; o.data.size=size; o.data.color=color
    o.rotation_euler=(Vector((0,0,0.7))-o.location).to_track_quat("-Z","Y").to_euler()
    move_to(o,"LIGHTS")
area("Key_Softbox",(4,-4,6),1800,5,(0.72,0.84,1.0))
area("Fill_Softbox",(-4,-1,3),1200,4,(0.35,0.65,1.0))
area("Rear_Rim",(0,4,5),2200,3,(1.0,0.48,0.2))
scene.world.color=(0.025,0.03,0.04)
scene.render.filepath="//previews/ev_hero.png"
scene.frame_set(1)
# Keep all parts selectable and inspectable; save a native scene.
bpy.ops.wm.save_as_mainfile(filepath="//EV_Explainer_Master.blend")
print("EV explainer master scene built:", len(bpy.data.objects), "objects")
