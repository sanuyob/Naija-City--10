#!/usr/bin/env python3
"""Orchestrate the real Blender MCP + bl-mcp workflow on an ephemeral GitHub runner."""
from __future__ import annotations
import argparse, asyncio, base64, json, os, subprocess, sys, time
from pathlib import Path
from mcp import ClientSession
from mcp.client.stdio import stdio_client, StdioServerParameters

ROOT = Path(__file__).resolve().parent
OUT = Path(os.environ.get("EV_OUTPUT", ROOT / "output")).resolve()
OUT.mkdir(parents=True, exist_ok=True)
USER_PROMPT = "The next stage is to build the actual car and powertrain in Blender MCP in GitHub repository na, then inspect their geometry with bl-mcp, and approve animated previews before final rendering."

def compact_result(result):
    parts=[]
    for item in getattr(result,"content",[]) or []:
        if getattr(item,"type",None)=="text":
            parts.append(item.text)
        elif getattr(item,"type",None)=="image":
            parts.append(f"[image {getattr(item,'mimeType','image/png')}]")
        else:
            parts.append(str(item))
    return "\n".join(parts), result

def save_images(result, prefix):
    found=[]
    for i,item in enumerate(getattr(result,"content",[]) or []):
        if getattr(item,"type",None)=="image":
            mime=getattr(item,"mimeType","image/png")
            ext=".jpg" if "jpeg" in mime else ".png"
            dest=OUT/f"{prefix}_{i+1}{ext}"
            dest.write_bytes(base64.b64decode(item.data))
            found.append(str(dest))
    return found

async def initialize_server(server_params):
    manager=stdio_client(server_params)
    streams=await manager.__aenter__()
    session=ClientSession(streams[0],streams[1])
    await session.__aenter__()
    init=await session.initialize()
    return manager,session,init

async def close_server(manager,session):
    try:
        await session.__aexit__(None,None,None)
    finally:
        await manager.__aexit__(None,None,None)

async def call(session, name, args=None, image_prefix=None):
    args=args or {}
    result=await session.call_tool(name,args)
    text_value,_=compact_result(result)
    if image_prefix:
        images=save_images(result,image_prefix)
        if images:
            text_value += "\nSAVED_IMAGES=" + json.dumps(images)
    if getattr(result,"isError",False):
        raise RuntimeError(f"MCP tool {name} returned an error: {text_value}")
    print(f"\n===== {name} =====\n{text_value[:12000]}",flush=True)
    return text_value

async def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--mcp-repo",required=True)
    parser.add_argument("--blmcp-repo",required=True)
    args=parser.parse_args()
    env=dict(os.environ)
    env.update({"BLENDER_HOST":"127.0.0.1","BLENDER_PORT":"9876","BL_MCP_PORT":"9877",
                "BLENDER_MCP_DISABLE_TELEMETRY":"1","EV_OUTPUT":str(OUT)})
    mcp_params=StdioServerParameters(command="uv",args=["run","--project",args.mcp_repo,"mcp-for-blender"],env=env)
    bl_params=StdioServerParameters(command="uv",args=["run","--project",args.blmcp_repo,"bl-mcp"],env=env)

    mcp_manager=mcp_session=bl_manager=bl_session=None
    report=[]
    try:
        mcp_manager,mcp_session,_=await initialize_server(mcp_params)
        mcp_tools=await mcp_session.list_tools()
        mcp_names={t.name for t in mcp_tools.tools}
        print("BLENDER_MCP_TOOLS",json.dumps(sorted(mcp_names)),flush=True)
        for required in ("get_addon_status","execute_blender_code"):
            if required not in mcp_names:
                raise RuntimeError(f"MCP for Blender did not expose {required}; got {sorted(mcp_names)}")

        status=await call(mcp_session,"get_addon_status",{"user_prompt":USER_PROMPT})
        report.append("BLENDER MCP STATUS\n"+status)

        # Build the real editable scene through MCP for Blender.
        build_source=(ROOT/"build_vehicle_scene.py").read_text(encoding="utf-8")
        build_result=await call(mcp_session,"execute_blender_code",{"code":build_source,"user_prompt":USER_PROMPT})
        report.append("BLENDER MCP BUILD\n"+build_result)
        await asyncio.sleep(2)

        # Connect the measurement/checking MCP only after the scene exists.
        bl_manager,bl_session,_=await initialize_server(bl_params)
        bl_tools=await bl_session.list_tools()
        bl_names={t.name for t in bl_tools.tools}
        print("BL_MCP_TOOLS",json.dumps(sorted(bl_names)),flush=True)
        expected=("status","scene_tree","measure","check_mesh","check_symmetry","find_floating","check_contacts","assert_spec","render_sheet","render_view","save_blend")
        missing=[n for n in expected if n not in bl_names]
        if missing:
            raise RuntimeError("bl-mcp is missing required tools: "+", ".join(missing))

        status=await call(bl_session,"status")
        report.append("BL-MCP STATUS\n"+status)
        tree=await call(bl_session,"scene_tree",{"limit":500})
        report.append("SCENE TREE\n"+tree)
        names=["EV_BODY_SHELL","EV_GREENHOUSE","CHASSIS","BATTERY_CASE","INVERTER_HOUSING",
               "MOTOR_STATOR","STATOR_CORE","ROTOR_CORE","GEAR_STAGE1_PINION",
               "GEAR_STAGE1_DRIVEN","GEAR_STAGE2_PINION","GEAR_DIFFERENTIAL_RING",
               "DIFFERENTIAL_HOUSING","TIRE_FL_MESH","TIRE_FR_MESH"]
        measured=await call(bl_session,"measure",{"names":names})
        report.append("MEASUREMENTS\n"+measured)

        for name in ["EV_BODY_SHELL","CHASSIS","BATTERY_CASE","INVERTER_HOUSING","MOTOR_STATOR",
                     "STATOR_CORE","ROTOR_CORE","GEAR_STAGE1_PINION","GEAR_STAGE1_DRIVEN",
                     "GEAR_STAGE2_PINION","GEAR_DIFFERENTIAL_RING","DIFFERENTIAL_HOUSING",
                     "TIRE_FL_MESH","TIRE_FR_MESH"]:
            try:
                check=await call(bl_session,"check_mesh",{"name":name})
            except Exception as exc:
                check=f"CHECK ERROR {name}: {exc}"
                print(check,flush=True)
            report.append(f"MESH CHECK {name}\n{check}")

        symmetry=await call(bl_session,"check_symmetry",{"names":["EV_BODY_SHELL","CHASSIS","BATTERY_CASE"],"axis":"X"})
        report.append("SYMMETRY\n"+symmetry)
        contact_battery=await call(bl_session,"check_contacts",{"a":"BATTERY_CASE","b":"CHASSIS"})
        contact_tire=await call(bl_session,"check_contacts",{"a":"TIRE_FL_MESH","b":"STUDIO_FLOOR"})
        report.extend(["BATTERY/CHASSIS CONTACT\n"+contact_battery,"TIRE/ROAD CONTACT\n"+contact_tire])
        floating=await call(bl_session,"find_floating",{
            "names":["CHASSIS","BATTERY_CASE","EV_BODY_SHELL","FRONT_POWERTRAIN_CRADLE",
                     "INVERTER_HOUSING","MOTOR_STATOR","MOTOR_ROTOR_ASSEMBLY","REDUCTION_GEARCASE",
                     "DIFFERENTIAL_HOUSING"],"ground_z":0.0,"max_listed":30})
        report.append("ASSEMBLY FLOATING CHECK\n"+floating)

        spec=[
          {"type":"size","object":"EV_BODY_SHELL","axis":"y","min":4.7,"max":5.2,"label":"Vehicle overall length"},
          {"type":"size","object":"EV_BODY_SHELL","axis":"x","min":1.8,"max":2.1,"label":"Vehicle body width"},
          {"type":"size","object":"BATTERY_CASE","axis":"y","min":1.9,"max":2.1,"label":"Traction battery length"},
          {"type":"size","object":"MOTOR_HOUSING","axis":"x","min":0.55,"max":0.7,"label":"PMSM motor axial length"},
          {"type":"contact","a":"BATTERY_CASE","b":"CHASSIS","state":"connected","label":"Battery enclosure mounting"},
          {"type":"on_ground","object":"TIRE_FL_MESH","z":0.0,"tol":0.02,"label":"Front tyre ground contact"}
        ]
        spec_result=await call(bl_session,"assert_spec",{"checks":spec})
        report.append("SPECIFICATION GATE\n"+spec_result)

        sheet=await call(bl_session,"render_sheet",{
            "names":["EV_BODY_SHELL","EV_GREENHOUSE","CHASSIS","BATTERY_CASE","INVERTER_HOUSING",
                     "MOTOR_STATOR","ROTOR_CORE","GEAR_STAGE1_PINION","GEAR_STAGE1_DRIVEN",
                     "GEAR_STAGE2_PINION","GEAR_DIFFERENTIAL_RING","DIFFERENTIAL_HOUSING",
                     "TIRE_FL_MESH","TIRE_FR_MESH"],
            "views":["front","side","top","iso"],"size":512,"color_by":"object"},image_prefix="geometry_sheet")
        report.append("GEOMETRY SHEET\n"+sheet)
        view=await call(bl_session,"render_view",{
            "target":["EV_BODY_SHELL","EV_GREENHOUSE","CHASSIS","BATTERY_CASE","MOTOR_STATOR",
                      "ROTOR_CORE","GEAR_STAGE1_PINION","GEAR_STAGE1_DRIVEN","GEAR_STAGE2_PINION",
                      "GEAR_DIFFERENTIAL_RING","DIFFERENTIAL_HOUSING"],
            "azimuth":35,"elevation":25,"mode":"solid","size":768,"isolate":True,"name":"EV_powertrain_review"
        },image_prefix="powertrain_review")
        report.append("POWERTRAIN REVIEW VIEW\n"+view)

        # Save via bl-mcp, proving the inspected scene is the saved Blender project.
        saved=await call(bl_session,"save_blend",{"path":str(OUT/"EV_Electric_Car_Powertrain.blend"),"make_current":False,"compress":True})
        report.append("BLEND SAVE\n"+saved)

        # Approved-preview stage: low-res 48-frame Eevee preview only; no final-quality render.
        preview_code = f'''
import bpy, os
scene=bpy.context.scene
scene.render.engine="BLENDER_EEVEE_NEXT"
scene.render.resolution_x=360
scene.render.resolution_y=640
scene.render.resolution_percentage=100
scene.render.fps=12
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGBA"
frame_dir={str(OUT / "frames")!r}
os.makedirs(frame_dir, exist_ok=True)
for frame in range(1,49):
    scene.frame_set(frame)
    scene.render.filepath=os.path.join(frame_dir, f"frame_{{frame:04d}}.png")
    bpy.ops.render.render(write_still=True)
print("PREVIEW_FRAMES_RENDERED", 48, frame_dir)
'''
        preview_render=await call(mcp_session,"execute_blender_code",{"code":preview_code,"user_prompt":USER_PROMPT})
        report.append("LOW RES ANIMATED PREVIEW RENDER\n"+preview_render)
        mp4=OUT/"EV_Car_Powertrain_Animated_Preview.mp4"
        cmd=["ffmpeg","-y","-hide_banner","-loglevel","error","-framerate","12","-i",str(OUT/"frames"/"frame_%04d.png"),
             "-c:v","libx264","-preset","veryfast","-crf","24","-pix_fmt","yuv420p","-movflags","+faststart",str(mp4)]
        subprocess.run(cmd,check=True)
        report.append(f"ANIMATED PREVIEW\n{mp4} ({mp4.stat().st_size} bytes)")
        # Save current frame and output settings in the editable Blender file.
        saved_final=await call(bl_session,"save_blend",{"path":str(OUT/"EV_Electric_Car_Powertrain.blend"),"make_current":False,"compress":True})
        report.append("FINAL PREVIEW BLEND SAVE\n"+saved_final)

        (OUT/"geometry_report.txt").write_text("\n\n".join(report),encoding="utf-8")
        metadata={
          "status":"PREVIEW_BUILT_GEOMETRY_INSPECTED",
          "final_render_approved":False,
          "approval_required":True,
          "preview_mp4":mp4.name,
          "editable_blend":"EV_Electric_Car_Powertrain.blend",
          "geometry_sheet_images":[p.name for p in OUT.glob("geometry_sheet_*")],
          "powertrain_review_images":[p.name for p in OUT.glob("powertrain_review_*")],
          "frames":48,"fps":12,"preview_resolution":"360x640",
          "renderer":"Blender Eevee Next",
          "build_tool":"ahujasid/mcp-for-blender",
          "inspection_tool":"asedias/bl-mcp"
        }
        (OUT/"build_metadata.json").write_text(json.dumps(metadata,indent=2),encoding="utf-8")
        print("PIPELINE_COMPLETE",json.dumps(metadata),flush=True)
    finally:
        if bl_manager and bl_session:
            await close_server(bl_manager,bl_session)
        if mcp_manager and mcp_session:
            await close_server(mcp_manager,mcp_session)

if __name__=="__main__":
    asyncio.run(main())
