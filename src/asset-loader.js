import * as pc from 'playcanvas';
import { loadSavedPlayerCharacter } from './player-character-store.js';
import { solveTwoBoneIK } from './two-bone-ik.js';
import { interpolateCharacterPose } from './character-recovery.js';

const base = import.meta.env.BASE_URL || '/';
const resolveAssetUrl = value => new URL(String(value).replace(/^\//, ''), new URL(base, window.location.origin)).href;

// Ara's source preset has no crouch take. Build two compact skeletal clips
// against her existing Mixamo-style rig; the game still owns root translation.
function createAraCrouchTracks(root) {
  const bones = new Map();
  for (const render of root.findComponents('render')) {
    for (const meshInstance of render.meshInstances || []) {
      for (const bone of meshInstance.skinInstance?.bones || []) {
        if (bone?.name) bones.set(bone.name.toLowerCase().replace(/[^a-z0-9]/g, ''), bone);
      }
    }
  }
  const pick = (...names) => {
    for (const name of names) {
      const target = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const [key, bone] of bones) if (key === target || key.endsWith(target)) return bone;
    }
    return null;
  };
  const roles = { hips: pick('Hips','Pelvis'), spine: pick('Spine2','Chest','Spine') };
  const pathFor = node => {
    const path = []; let current = node;
    while (current && current !== root) { path.unshift(current.name); current = current.parent; }
    return current === root && path.length ? path : null;
  };
  const times = [0, .25, .5, .75, 1];
  const duration = .96;
  const makeTrack = (name, walking) => {
    const input = new pc.AnimData(1, new Float32Array(times.map(t => t * duration)));
    const outputs = [], curves = [];
    const addCurve = (bone, property, components, frames) => {
      if (!bone) return;
      const path = pathFor(bone); if (!path) return;
      const data = [];
      if (property === 'localRotation') {
        const baseRotation = bone.getLocalRotation().clone();
        for (const angles of frames) {
          const delta = new pc.Quat().setFromEulerAngles(angles[0], angles[1], angles[2]);
          const rotation = baseRotation.clone().mul(delta);
          data.push(rotation.x, rotation.y, rotation.z, rotation.w);
        }
      } else {
        const basePosition = bone.getLocalPosition();
        for (const offset of frames) data.push(basePosition.x, basePosition.y + offset, basePosition.z);
      }
      const outputIndex = outputs.length;
      outputs.push(new pc.AnimData(components, new Float32Array(data)));
      curves.push(new pc.AnimCurve([{ entityPath: path, component: 'graph', propertyPath: [property] }], 0, outputIndex, pc.INTERPOLATION_LINEAR));
    };
    const phases = times.map(t => t * Math.PI * 2);
    // The source rig's bind pose already carries strong leg orientation.
    // Large extra thigh, knee and torso rotations collapsed its silhouette.
    const spine = times.map(() => walking ? [2.5, 0, 0] : [3.5, 0, 0]);
    addCurve(roles.hips, 'localPosition', 3,
      times.map(t => walking ? -.055 - .008 * Math.sin(t * Math.PI * 2) : -.07));
    addCurve(roles.spine, 'localRotation', 4, spine);
    if (!curves.length) throw new Error('Ara crouch animation could not bind to the character skeleton.');
    return new pc.AnimTrack(name, duration, [input], outputs, curves);
  };
  return [makeTrack('Ara_Crouch', false), makeTrack('Ara_CrouchWalk', true)];
}


// Ara's short door/vehicle interaction poses are local to her existing rig.
// Ladder mount, climb and dismount are authored and baked in Blender, then
// imported as ordinary GLB animation tracks (no runtime limb IK).
function createAraTraversalTracks(root) {
  const bones = new Map();
  for (const render of root.findComponents('render')) {
    for (const meshInstance of render.meshInstances || []) {
      for (const bone of meshInstance.skinInstance?.bones || []) {
        if (bone?.name) bones.set(bone.name.toLowerCase().replace(/[^a-z0-9]/g, ''), bone);
      }
    }
  }
  const pick = (...names) => {
    for (const name of names) {
      const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const [candidate, bone] of bones) if (candidate === key || candidate.endsWith(key)) return bone;
    }
    return null;
  };
  const roles = {
    hips: pick('Hips'), spine: pick('Spine2','Chest','Spine'),
    leftUpperArm: pick('LeftArm','UpperArm_L'), rightUpperArm: pick('RightArm','UpperArm_R'),
    leftForeArm: pick('LeftForeArm','LowerArm_L','ForeArm_L','forearm_L'), rightForeArm: pick('RightForeArm','LowerArm_R','ForeArm_R','forearm_R'),
    leftThigh: pick('LeftUpLeg','Thigh_L'), rightThigh: pick('RightUpLeg','Thigh_R'),
    leftKnee: pick('LeftLeg','Shin_L','Calf_L','calf_L'), rightKnee: pick('RightLeg','Shin_R','Calf_R','calf_R')
  };
  const pathFor = node => {
    const path=[]; let current=node;
    while(current&&current!==root){path.unshift(current.name);current=current.parent;}
    return current===root&&path.length?path:null;
  };
  const times=[0,.25,.5,.75,1];
  const makeTrack=(name,duration,pose)=>{
    const input=new pc.AnimData(1,new Float32Array(times.map(t=>t*duration)));
    const outputs=[],curves=[];
    const addRotation=(bone,frames)=>{
      if(!bone||!frames)return;
      const path=pathFor(bone);if(!path)return;
      const base=bone.getLocalRotation().clone(),data=[];
      for(const angles of frames){
        const delta=new pc.Quat().setFromEulerAngles(angles[0],angles[1],angles[2]);
        const q=base.clone().mul(delta);data.push(q.x,q.y,q.z,q.w);
      }
      const index=outputs.length;outputs.push(new pc.AnimData(4,new Float32Array(data)));
      curves.push(new pc.AnimCurve([{entityPath:path,component:'graph',propertyPath:['localRotation']}],0,index,pc.INTERPOLATION_LINEAR));
    };
    const addPosition=(bone,frames)=>{
      if(!bone||!frames)return;
      const path=pathFor(bone);if(!path)return;
      const base=bone.getLocalPosition(),data=[];
      for(const offset of frames)data.push(base.x+offset[0],base.y+offset[1],base.z+offset[2]);
      const index=outputs.length;outputs.push(new pc.AnimData(3,new Float32Array(data)));
      curves.push(new pc.AnimCurve([{entityPath:path,component:'graph',propertyPath:['localPosition']}],0,index,pc.INTERPOLATION_LINEAR));
    };
    addPosition(roles.hips,pose.hips);
    addRotation(roles.spine,pose.spine);
    addRotation(roles.leftUpperArm,pose.leftUpperArm);
    addRotation(roles.rightUpperArm,pose.rightUpperArm);
    addRotation(roles.leftForeArm,pose.leftForeArm);
    addRotation(roles.rightForeArm,pose.rightForeArm);
    addRotation(roles.leftThigh,pose.leftThigh);
    addRotation(roles.rightThigh,pose.rightThigh);
    addRotation(roles.leftKnee,pose.leftKnee);
    addRotation(roles.rightKnee,pose.rightKnee);
    if(!curves.length)throw new Error('Ara ladder animation could not bind to the character skeleton.');
    return new pc.AnimTrack(name,duration,[input],outputs,curves);
  };
  return [
    makeTrack('Ara_DoorOpen',.56,{
      spine:[[0,0,0],[-3,0,0],[-5,0,0],[-3,0,0],[0,0,0]],
      rightUpperArm:[[0,0,0],[-10,0,-22],[-12,0,-34],[-7,0,-25],[0,0,0]],
      rightForeArm:[[0,0,0],[0,0,-24],[0,0,-46],[0,0,-25],[0,0,0]],
      leftUpperArm:[[0,0,0],[-3,0,8],[-4,0,10],[-2,0,5],[0,0,0]]
    }),
    makeTrack('Ara_EnterVehicle',.78,{
      hips:[[0,0,0],[0,-.04,.015],[0,-.13,.07],[0,-.08,.04],[0,0,0]],
      spine:[[0,0,0],[9,0,0],[17,0,0],[11,0,0],[0,0,0]],
      rightUpperArm:[[0,0,0],[-12,0,-18],[-16,0,-30],[-8,0,-14],[0,0,0]],
      leftUpperArm:[[0,0,0],[-8,0,13],[-12,0,22],[-5,0,10],[0,0,0]],
      rightForeArm:[[0,0,0],[0,0,-24],[0,0,-38],[0,0,-18],[0,0,0]],
      leftForeArm:[[0,0,0],[0,0,18],[0,0,32],[0,0,12],[0,0,0]],
      leftThigh:[[0,0,0],[12,0,0],[32,0,0],[24,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[18,0,0],[46,0,0],[32,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[18,0,0],[34,0,0],[24,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[22,0,0],[48,0,0],[30,0,0],[0,0,0]]
    }),
    makeTrack('Ara_ExitVehicle',.72,{
      hips:[[0,0,0],[0,-.12,.06],[0,-.06,.02],[0,-.02,0],[0,0,0]],
      spine:[[0,0,0],[14,0,0],[10,0,0],[4,0,0],[0,0,0]],
      rightUpperArm:[[-5,0,-16],[-12,0,-28],[-10,0,-20],[-4,0,-8],[0,0,0]],
      leftUpperArm:[[-5,0,10],[-10,0,20],[-7,0,14],[-2,0,5],[0,0,0]],
      rightForeArm:[[0,0,-18],[0,0,-34],[0,0,-24],[0,0,-10],[0,0,0]],
      leftForeArm:[[0,0,16],[0,0,28],[0,0,18],[0,0,8],[0,0,0]],
      leftThigh:[[30,0,0],[22,0,0],[10,0,0],[4,0,0],[0,0,0]],
      rightThigh:[[42,0,0],[30,0,0],[14,0,0],[5,0,0],[0,0,0]],
      leftKnee:[[32,0,0],[24,0,0],[10,0,0],[2,0,0],[0,0,0]],
      rightKnee:[[46,0,0],[32,0,0],[14,0,0],[3,0,0],[0,0,0]]
    }),
    // These clips are authored on Ara's own Mixamo-compatible rig so the
    // traversal state machine never substitutes Hero 01's mismatched skeleton.
    makeTrack('Ara_StepUp',.62,{
      hips:[[0,0,0],[0,.08,0],[0,.20,.02],[0,.14,.03],[0,0,0]],
      spine:[[0,0,0],[5,0,0],[8,0,0],[3,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-8,0,-10],[-12,0,-15],[-5,0,-8],[0,0,0]],
      rightUpperArm:[[0,0,0],[-3,0,12],[-6,0,18],[-2,0,8],[0,0,0]],
      leftThigh:[[0,0,0],[-18,0,0],[-34,0,0],[-16,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[8,0,0],[18,0,0],[8,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[10,0,0],[22,0,0],[8,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[4,0,0],[10,0,0],[3,0,0],[0,0,0]]
    }),
    makeTrack('Ara_VaultLow',.92,{
      hips:[[0,0,0],[0,.14,.02],[0,.30,.06],[0,.20,.12],[0,0,.24]],
      spine:[[0,0,0],[9,0,0],[15,0,0],[8,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-35,0,-18],[-48,0,-28],[-28,0,-18],[0,0,0]],
      rightUpperArm:[[0,0,0],[-35,0,18],[-48,0,28],[-28,0,18],[0,0,0]],
      leftForeArm:[[0,0,0],[-8,0,-8],[-16,0,-12],[-8,0,-5],[0,0,0]],
      rightForeArm:[[0,0,0],[-8,0,8],[-16,0,12],[-8,0,5],[0,0,0]],
      leftThigh:[[0,0,0],[-18,0,0],[-42,0,0],[-24,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-24,0,0],[-46,0,0],[-18,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[18,0,0],[36,0,0],[18,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[20,0,0],[34,0,0],[16,0,0],[0,0,0]]
    }),
    makeTrack('Ara_VaultHigh',1.06,{
      hips:[[0,0,0],[0,.20,0],[0,.45,.04],[0,.34,.12],[0,0,.30]],
      spine:[[0,0,0],[12,0,0],[19,0,0],[10,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-48,0,-22],[-62,0,-30],[-38,0,-20],[0,0,0]],
      rightUpperArm:[[0,0,0],[-48,0,22],[-62,0,30],[-38,0,20],[0,0,0]],
      leftForeArm:[[0,0,0],[-12,0,-10],[-22,0,-14],[-10,0,-7],[0,0,0]],
      rightForeArm:[[0,0,0],[-12,0,10],[-22,0,14],[-10,0,7],[0,0,0]],
      leftThigh:[[0,0,0],[-25,0,0],[-52,0,0],[-28,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-30,0,0],[-55,0,0],[-24,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[24,0,0],[42,0,0],[18,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[26,0,0],[40,0,0],[16,0,0],[0,0,0]]
    }),
    makeTrack('Ara_Mantle',1.24,{
      hips:[[0,0,0],[0,.12,0],[0,.40,.04],[0,.48,.10],[0,0,.20]],
      spine:[[0,0,0],[14,0,0],[22,0,0],[14,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-62,0,-24],[-76,0,-34],[-54,0,-24],[0,0,0]],
      rightUpperArm:[[0,0,0],[-62,0,24],[-76,0,34],[-54,0,24],[0,0,0]],
      leftForeArm:[[0,0,0],[-22,0,-12],[-34,0,-18],[-18,0,-10],[0,0,0]],
      rightForeArm:[[0,0,0],[-22,0,12],[-34,0,18],[-18,0,10],[0,0,0]],
      leftThigh:[[0,0,0],[-28,0,0],[-48,0,0],[-28,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-16,0,0],[-35,0,0],[-22,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[20,0,0],[36,0,0],[18,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[12,0,0],[28,0,0],[15,0,0],[0,0,0]]
    }),
    makeTrack('Ara_LedgeHang',.62,{
      hips:[[0,0,0],[0,-.08,0],[0,-.12,0],[0,-.08,0],[0,0,0]],
      spine:[[0,0,0],[-8,0,0],[-12,0,0],[-8,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-100,0,-18],[-112,0,-22],[-100,0,-18],[0,0,0]],
      rightUpperArm:[[0,0,0],[-100,0,18],[-112,0,22],[-100,0,18],[0,0,0]],
      leftForeArm:[[0,0,0],[-12,0,-6],[-18,0,-8],[-12,0,-6],[0,0,0]],
      rightForeArm:[[0,0,0],[-12,0,6],[-18,0,8],[-12,0,6],[0,0,0]],
      leftThigh:[[0,0,0],[-15,0,0],[-24,0,0],[-15,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-15,0,0],[-24,0,0],[-15,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[24,0,0],[36,0,0],[24,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[24,0,0],[36,0,0],[24,0,0],[0,0,0]]
    }),
    makeTrack('Ara_LedgeShimmyLeft',.56,{
      hips:[[0,0,0],[0,0,-.08],[0,-.02,-.14],[0,0,-.08],[0,0,0]],
      spine:[[0,0,0],[0,0,-5],[0,0,-8],[0,0,-4],[0,0,0]],
      leftUpperArm:[[-100,0,-18],[-104,0,-22],[-112,0,-24],[-104,0,-20],[-100,0,-18]],
      rightUpperArm:[[-100,0,18],[-96,0,16],[-92,0,14],[-96,0,16],[-100,0,18]],
      leftForeArm:[[-12,0,-6],[-14,0,-8],[-18,0,-8],[-14,0,-7],[-12,0,-6]],
      rightForeArm:[[-12,0,6],[-10,0,8],[-8,0,7],[-10,0,6],[-12,0,6]],
      leftThigh:[[-15,0,0],[-18,0,0],[-22,0,0],[-18,0,0],[-15,0,0]],
      rightThigh:[[-15,0,0],[-12,0,0],[-10,0,0],[-12,0,0],[-15,0,0]],
      leftKnee:[[24,0,0],[28,0,0],[32,0,0],[28,0,0],[24,0,0]],
      rightKnee:[[24,0,0],[20,0,0],[18,0,0],[20,0,0],[24,0,0]]
    }),
    makeTrack('Ara_LedgePullUp',.82,{
      hips:[[0,-.12,0],[0,.02,0],[0,.28,.02],[0,.46,.10],[0,0,.20]],
      spine:[[0,0,0],[10,0,0],[18,0,0],[10,0,0],[0,0,0]],
      leftUpperArm:[[-100,0,-18],[-72,0,-22],[-38,0,-20],[-24,0,-12],[0,0,0]],
      rightUpperArm:[[-100,0,18],[-72,0,22],[-38,0,20],[-24,0,12],[0,0,0]],
      leftForeArm:[[-12,0,-6],[-30,0,-12],[-24,0,-12],[-12,0,-5],[0,0,0]],
      rightForeArm:[[-12,0,6],[-30,0,12],[-24,0,12],[-12,0,5],[0,0,0]],
      leftThigh:[[0,0,0],[-24,0,0],[-42,0,0],[-24,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-16,0,0],[-34,0,0],[-20,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[26,0,0],[40,0,0],[20,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[16,0,0],[30,0,0],[15,0,0],[0,0,0]]
    }),
    makeTrack('Ara_WallRun',.68,{
      hips:[[0,0,0],[0,.06,.02],[0,.10,.04],[0,.06,.08],[0,0,.12]],
      spine:[[0,0,0],[8,0,-8],[10,0,-12],[6,0,-7],[0,0,0]],
      leftUpperArm:[[0,0,0],[-24,0,-20],[-36,0,-26],[-20,0,-15],[0,0,0]],
      rightUpperArm:[[0,0,0],[28,0,22],[35,0,28],[18,0,16],[0,0,0]],
      leftThigh:[[0,0,0],[-34,0,0],[-16,0,0],[12,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[22,0,0],[38,0,0],[-18,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[26,0,0],[12,0,0],[8,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[8,0,0],[24,0,0],[28,0,0],[0,0,0]]
    }),
    makeTrack('Ara_WallHop',.52,{
      hips:[[0,0,0],[0,.12,0],[0,.34,.02],[0,.20,.08],[0,0,.14]],
      spine:[[0,0,0],[8,0,0],[12,0,0],[6,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-34,0,-20],[-52,0,-24],[-22,0,-12],[0,0,0]],
      rightUpperArm:[[0,0,0],[-26,0,20],[-48,0,26],[-18,0,12],[0,0,0]],
      leftThigh:[[0,0,0],[-16,0,0],[-42,0,0],[-20,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-20,0,0],[-38,0,0],[-16,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[18,0,0],[34,0,0],[12,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[20,0,0],[32,0,0],[10,0,0],[0,0,0]]
    }),
    makeTrack('Ara_LadderMount',.75,{
      hips:[[0,0,0],[0,.03,.05],[0,.05,.08],[0,.02,.04],[0,0,0]],
      spine:[[0,0,0],[-8,0,0],[-12,0,0],[-6,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-46,0,-14],[-62,0,-18],[-56,0,-16],[-48,0,-14]],
      rightUpperArm:[[0,0,0],[-46,0,14],[-62,0,18],[-56,0,16],[-48,0,14]],
      leftForeArm:[[0,0,0],[-26,0,-4],[-38,0,-8],[-32,0,-6],[-26,0,-4]],
      rightForeArm:[[0,0,0],[-26,0,4],[-38,0,8],[-32,0,6],[-26,0,4]],
      leftThigh:[[0,0,0],[8,0,0],[14,0,0],[8,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[8,0,0],[14,0,0],[8,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[10,0,0],[18,0,0],[10,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[10,0,0],[18,0,0],[10,0,0],[0,0,0]]
    }),
    makeTrack('Ara_LadderClimb',.958,{
      hips:[[0,0,0],[0,.035,.015],[0,.065,.025],[0,.035,.015],[0,0,0]],
      spine:[[0,0,0],[-7,0,0],[-11,0,0],[-7,0,0],[0,0,0]],
      leftUpperArm:[[-48,0,-14],[-72,0,-18],[-54,0,-16],[-40,0,-14],[-48,0,-14]],
      rightUpperArm:[[-40,0,14],[-48,0,16],[-72,0,18],[-54,0,16],[-40,0,14]],
      leftForeArm:[[-26,0,-4],[-38,0,-8],[-28,0,-6],[-22,0,-4],[-26,0,-4]],
      rightForeArm:[[-22,0,4],[-26,0,6],[-38,0,8],[-28,0,6],[-22,0,4]],
      leftThigh:[[0,0,0],[28,0,0],[12,0,0],[-8,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-8,0,0],[-12,0,0],[28,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[42,0,0],[20,0,0],[6,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[6,0,0],[20,0,0],[42,0,0],[0,0,0]]
    }),
    makeTrack('Ara_LadderDismount',.75,{
      hips:[[0,0,0],[0,.06,.04],[0,.22,.06],[0,.13,.08],[0,0,0]],
      spine:[[0,0,0],[12,0,0],[18,0,0],[10,0,0],[0,0,0]],
      leftUpperArm:[[-48,0,-14],[-22,0,-18],[8,0,-18],[18,0,-16],[0,0,0]],
      rightUpperArm:[[-48,0,14],[-22,0,18],[8,0,18],[18,0,16],[0,0,0]],
      leftForeArm:[[-26,0,-4],[-18,0,-8],[-8,0,-8],[-4,0,-4],[0,0,0]],
      rightForeArm:[[-26,0,4],[-18,0,8],[-8,0,8],[-4,0,4],[0,0,0]],
      leftThigh:[[0,0,0],[-12,0,0],[-28,0,0],[-14,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-12,0,0],[-28,0,0],[-14,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[12,0,0],[26,0,0],[12,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[12,0,0],[26,0,0],[12,0,0],[0,0,0]]
    }),
    makeTrack('Ara_DropDown',.58,{
      hips:[[0,0,0],[0,-.08,.02],[0,-.20,.04],[0,-.12,.08],[0,0,.12]],
      spine:[[0,0,0],[10,0,0],[16,0,0],[8,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-24,0,-18],[-38,0,-24],[-22,0,-14],[0,0,0]],
      rightUpperArm:[[0,0,0],[-24,0,18],[-38,0,24],[-22,0,14],[0,0,0]],
      leftThigh:[[0,0,0],[-22,0,0],[-38,0,0],[-18,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-22,0,0],[-38,0,0],[-18,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[22,0,0],[40,0,0],[16,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[22,0,0],[40,0,0],[16,0,0],[0,0,0]]
    }),
    makeTrack('Ara_Landing',.42,{
      hips:[[0,0,0],[0,-.12,.02],[0,-.18,.03],[0,-.08,.02],[0,0,0]],
      spine:[[0,0,0],[14,0,0],[18,0,0],[8,0,0],[0,0,0]],
      leftUpperArm:[[0,0,0],[-16,0,-18],[-24,0,-26],[-12,0,-14],[0,0,0]],
      rightUpperArm:[[0,0,0],[-16,0,18],[-24,0,26],[-12,0,14],[0,0,0]],
      leftThigh:[[0,0,0],[-12,0,0],[-24,0,0],[-8,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-12,0,0],[-24,0,0],[-8,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[20,0,0],[36,0,0],[12,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[20,0,0],[36,0,0],[12,0,0],[0,0,0]]
    }),
    makeTrack('Ara_Roll',.80,{
      hips:[[0,0,0],[0,-.08,.02],[0,-.14,.06],[0,-.10,.10],[0,0,.16]],
      spine:[[0,0,0],[22,0,18],[58,0,36],[82,0,18],[0,0,0]],
      leftUpperArm:[[0,0,0],[-16,0,-28],[-28,0,-45],[-16,0,-28],[0,0,0]],
      rightUpperArm:[[0,0,0],[-16,0,28],[-28,0,45],[-16,0,28],[0,0,0]],
      leftThigh:[[0,0,0],[-30,0,0],[-48,0,0],[-24,0,0],[0,0,0]],
      rightThigh:[[0,0,0],[-30,0,0],[-48,0,0],[-24,0,0],[0,0,0]],
      leftKnee:[[0,0,0],[32,0,0],[54,0,0],[24,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[32,0,0],[54,0,0],[24,0,0],[0,0,0]]
    }),
    makeTrack('Ara_DodgeLeft',.48,{
      hips:[[0,0,0],[-.12,.05,0],[-.28,.02,.02],[-.14,0,.02],[0,0,0]],
      spine:[[0,0,0],[0,0,9],[0,0,16],[0,0,8],[0,0,0]],
      leftUpperArm:[[0,0,0],[-10,0,-28],[-14,0,-34],[-8,0,-20],[0,0,0]],
      rightUpperArm:[[0,0,0],[-18,0,18],[-22,0,22],[-12,0,12],[0,0,0]],
      leftThigh:[[0,0,0],[-8,0,12],[-18,0,24],[-8,0,12],[0,0,0]],
      rightThigh:[[0,0,0],[8,0,-8],[18,0,-16],[8,0,-8],[0,0,0]],
      leftKnee:[[0,0,0],[8,0,0],[22,0,0],[10,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[4,0,0],[12,0,0],[5,0,0],[0,0,0]]
    }),
    makeTrack('Ara_DodgeRight',.48,{
      hips:[[0,0,0],[.12,.05,0],[.28,.02,.02],[.14,0,.02],[0,0,0]],
      spine:[[0,0,0],[0,0,-9],[0,0,-16],[0,0,-8],[0,0,0]],
      leftUpperArm:[[0,0,0],[-18,0,-18],[-22,0,-22],[-12,0,-12],[0,0,0]],
      rightUpperArm:[[0,0,0],[-10,0,28],[-14,0,34],[-8,0,20],[0,0,0]],
      leftThigh:[[0,0,0],[8,0,8],[18,0,16],[8,0,8],[0,0,0]],
      rightThigh:[[0,0,0],[-8,0,-12],[-18,0,-24],[-8,0,-12],[0,0,0]],
      leftKnee:[[0,0,0],[4,0,0],[12,0,0],[5,0,0],[0,0,0]],
      rightKnee:[[0,0,0],[8,0,0],[22,0,0],[10,0,0],[0,0,0]]
    }),
  ];
}


// Ara's source GLB does not contain dedicated prone get-up clips. These two
// compact, rig-bound tracks provide distinct front/back recovery movements
// without replacing the original authored locomotion or traversal clips.
function createAraGetUpTracks(root) {
  const bones = new Map();
  for (const render of root.findComponents('render')) {
    for (const meshInstance of render.meshInstances || []) {
      for (const bone of meshInstance.skinInstance?.bones || []) {
        if (bone?.name) bones.set(bone.name.toLowerCase().replace(/[^a-z0-9]/g, ''), bone);
      }
    }
  }
  const pick = (...names) => {
    for (const name of names) {
      const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const [candidate, bone] of bones) if (candidate === key || candidate.endsWith(key)) return bone;
    }
    return null;
  };
  const roles = {
    hips: pick('Hips','Pelvis'), spine: pick('Spine2','Chest','Spine'), head: pick('Head','head'),
    leftUpperArm: pick('LeftArm','UpperArm_L'), rightUpperArm: pick('RightArm','UpperArm_R'),
    leftForeArm: pick('LeftForeArm','LowerArm_L','ForeArm_L','forearm_L'), rightForeArm: pick('RightForeArm','LowerArm_R','ForeArm_R','forearm_R'),
    leftThigh: pick('LeftUpLeg','Thigh_L'), rightThigh: pick('RightUpLeg','Thigh_R'),
    leftKnee: pick('LeftLeg','Shin_L','Calf_L','calf_L'), rightKnee: pick('RightLeg','Shin_R','Calf_R','calf_R')
  };
  const pathFor = node => {
    const path=[]; let current=node;
    while(current&&current!==root){path.unshift(current.name);current=current.parent;}
    return current===root&&path.length?path:null;
  };
  const times=[0,.16,.38,.62,.82,1];
  const duration=1.16;
  const makeTrack=(name,pose)=>{
    const input=new pc.AnimData(1,new Float32Array(times.map(t=>t*duration)));
    const outputs=[],curves=[];
    const addRotation=(bone,frames)=>{
      if(!bone||!frames)return;
      const path=pathFor(bone);if(!path)return;
      const base=bone.getLocalRotation().clone(),data=[];
      for(const angles of frames){
        const delta=new pc.Quat().setFromEulerAngles(angles[0],angles[1],angles[2]);
        const q=base.clone().mul(delta);data.push(q.x,q.y,q.z,q.w);
      }
      const index=outputs.length;outputs.push(new pc.AnimData(4,new Float32Array(data)));
      curves.push(new pc.AnimCurve([{entityPath:path,component:'graph',propertyPath:['localRotation']}],0,index,pc.INTERPOLATION_LINEAR));
    };
    const addHipsPosition=(bone,frames)=>{
      if(!bone||!frames)return;
      const path=pathFor(bone);if(!path)return;
      const base=bone.getLocalPosition(),data=[];
      for(const offset of frames)data.push(base.x+offset[0],base.y+offset[1],base.z+offset[2]);
      const index=outputs.length;outputs.push(new pc.AnimData(3,new Float32Array(data)));
      curves.push(new pc.AnimCurve([{entityPath:path,component:'graph',propertyPath:['localPosition']}],0,index,pc.INTERPOLATION_LINEAR));
    };
    addHipsPosition(roles.hips,pose.hips);
    for(const key of ['spine','head','leftUpperArm','rightUpperArm','leftForeArm','rightForeArm','leftThigh','rightThigh','leftKnee','rightKnee'])
      addRotation(roles[key],pose[key]);
    if(!curves.length)throw new Error('Ara get-up animation could not bind to the character skeleton: '+name);
    return new pc.AnimTrack(name,duration,[input],outputs,curves);
  };
  const frames=(a,b,c,d,e,f)=>[a,b,c,d,e,f];
  return [
    makeTrack('Ara_GetUp_FaceUp',{
      hips:frames([0,-.20,0],[0,-.17,0],[0,-.12,.025],[0,-.065,.02],[0,-.02,0],[0,0,0]),
      spine:frames([-22,0,0],[-16,0,0],[-9,0,0],[-3,0,0],[0,0,0],[0,0,0]),
      head:frames([8,0,0],[6,0,0],[3,0,0],[1,0,0],[0,0,0],[0,0,0]),
      leftUpperArm:frames([0,0,-18],[8,0,-25],[20,0,-30],[12,0,-18],[3,0,-6],[0,0,0]),
      rightUpperArm:frames([0,0,18],[8,0,25],[20,0,30],[12,0,18],[3,0,6],[0,0,0]),
      leftForeArm:frames([0,0,-12],[0,0,-48],[0,0,-68],[0,0,-42],[0,0,-10],[0,0,0]),
      rightForeArm:frames([0,0,12],[0,0,48],[0,0,68],[0,0,42],[0,0,10],[0,0,0]),
      leftThigh:frames([12,0,0],[30,0,0],[58,0,0],[42,0,0],[14,0,0],[0,0,0]),
      rightThigh:frames([12,0,0],[30,0,0],[58,0,0],[42,0,0],[14,0,0],[0,0,0]),
      leftKnee:frames([5,0,0],[55,0,0],[96,0,0],[78,0,0],[30,0,0],[0,0,0]),
      rightKnee:frames([5,0,0],[55,0,0],[96,0,0],[78,0,0],[30,0,0],[0,0,0])
    }),
    makeTrack('Ara_GetUp_FaceDown',{
      hips:frames([0,-.19,0],[0,-.15,-.025],[0,-.10,-.015],[0,-.05,0],[0,-.015,0],[0,0,0]),
      spine:frames([18,0,0],[13,0,0],[7,0,0],[2,0,0],[0,0,0],[0,0,0]),
      head:frames([-6,0,0],[-4,0,0],[-2,0,0],[0,0,0],[0,0,0],[0,0,0]),
      leftUpperArm:frames([0,0,-12],[18,0,-18],[28,0,-24],[18,0,-16],[4,0,-6],[0,0,0]),
      rightUpperArm:frames([0,0,12],[18,0,18],[28,0,24],[18,0,16],[4,0,6],[0,0,0]),
      leftForeArm:frames([0,0,-8],[0,0,-36],[0,0,-58],[0,0,-38],[0,0,-8],[0,0,0]),
      rightForeArm:frames([0,0,8],[0,0,36],[0,0,58],[0,0,38],[0,0,8],[0,0,0]),
      leftThigh:frames([-5,0,0],[18,0,0],[48,0,0],[36,0,0],[12,0,0],[0,0,0]),
      rightThigh:frames([-5,0,0],[18,0,0],[48,0,0],[36,0,0],[12,0,0],[0,0,0]),
      leftKnee:frames([0,0,0],[46,0,0],[88,0,0],[72,0,0],[26,0,0],[0,0,0]),
      rightKnee:frames([0,0,0],[46,0,0],[88,0,0],[72,0,0],[26,0,0],[0,0,0])
    })
  ];
}

function loadAsset(app, name, type, url) {
  return new Promise((resolve, reject) => {
    const asset = new pc.Asset(name, type, { url: resolveAssetUrl(url) });
    app.assets.add(asset);
    asset.once('load', () => resolve(asset));
    asset.once('error', error => reject(new Error(`${name} (${url}): ${error?.message || error || 'unknown load error'}`)));
    app.assets.load(asset);
  });
}

function applyTexture(entity, texture, mapName = 'diffuseMap') {
  const components = entity.findComponents('render');
  let applied = 0;
  for (const component of components) {
    for (const instance of component.meshInstances || []) {
      const material = instance.material;
      if (!material) continue;
      if (mapName === 'diffuseMap') {
        material.diffuseMap = texture;
        material.diffuse = new pc.Color(1, 1, 1);
      } else if (mapName === 'emissiveMap') {
        material.emissiveMap = texture;
        material.emissive = new pc.Color(1, 1, 1);
      } else {
        if (!(mapName in material)) throw new Error(`Unsupported texture slot "${mapName}".`);
        material[mapName] = texture;
      }
      material.update();
      applied++;
    }
  }
  if (!applied) throw new Error(`No compatible material slot "${mapName}" found on target model.`);
  return applied;
}

export async function loadSceneAssets(app, { statusLabel } = {}) {
  const report = { modelsLoaded: 0, texturesLoaded: 0, failures: [], modelNames: [], textureNames: [] };
  const setStatus = (message, state = 'loading') => {
    if (!statusLabel) return;
    statusLabel.textContent = message;
    statusLabel.dataset.state = state;
  };
  let manifest;
  try {
    const response = await fetch(new URL('assets/manifest.json', new URL(base, window.location.origin)), { cache: 'force-cache' });
    if (!response.ok) throw new Error(`manifest HTTP ${response.status}`);
    manifest = await response.json();
  } catch (error) {
    const message = `Asset manifest failed: ${error.message}`;
    setStatus(message, 'error');
    report.failures.push(message);
    return report;
  }

  const models = Array.isArray(manifest.models) ? manifest.models : [];
  const textures = Array.isArray(manifest.textures) ? manifest.textures : [];
  const total = models.length + textures.length;
  if (!total) {
    setStatus('Assets: no external models configured; procedural scene active', 'ready');
    return report;
  }
  let completed = 0;
  const progress = name => {
    completed++;
    setStatus(`Loading assets ${completed}/${total} · ${Math.round(completed / total * 100)}% · ${name}`);
  };
  const modelEntities = new Map();

  for (const model of models) {
    try {
      const asset = await loadAsset(app, model.name, 'container', model.url);
      const entity = asset.resource.instantiateRenderEntity();
      entity.name = model.name;
      const p = model.position || [0, 0, 0], s = model.scale || [1, 1, 1];
      entity.setLocalPosition(p[0], p[1], p[2]);
      entity.setLocalScale(s[0], s[1], s[2]);
      app.root.addChild(entity);
      modelEntities.set(model.name, entity);
      report.modelsLoaded++;
      report.modelNames.push(model.name);
      progress(model.name);
    } catch (error) {
      const message = `GLB load failed: ${error.message}`;
      report.failures.push(message);
      setStatus(message, 'error');
    }
  }

  for (const item of textures) {
    try {
      const asset = await loadAsset(app, item.name, 'texture', item.url);
      if (item.applyTo) {
        const target = modelEntities.get(item.applyTo);
        if (!target) throw new Error(`target model "${item.applyTo}" did not load`);
        applyTexture(target, asset.resource, item.map || 'diffuseMap');
      }
      report.texturesLoaded++;
      report.textureNames.push(item.name);
      progress(item.name);
    } catch (error) {
      const message = `Texture load failed: ${error.message}`;
      report.failures.push(message);
      setStatus(message, 'error');
    }
  }

  if (report.failures.length) setStatus(`Asset error: ${report.failures.join(' | ')}`, 'error');
  else setStatus(`Assets: ${report.modelsLoaded} GLB + ${report.texturesLoaded} texture(s) loaded successfully`, 'ready');
  return report;
}


/**
 * Load Ara only from a validated conversion of the actual Ara 3D Gen FBX.
 * Hero 01 is loaded separately for the city NPC population.
 */
export async function loadHeroCharacter(app, {
  urls = ['assets/hero/NaijaCityHero01_60clips.glb.b64'],
  characterId = 'hero01',
  statusLabel,
  bundledUrl = null,
  bundledFallbackUrl = null
} = {}) {
  if (!['hero01', 'ara-female', 'male-player'].includes(characterId)) {
    throw new Error('Unknown character in player roster: ' + characterId);
  }
  const setStatus = message => {
    if (statusLabel) statusLabel.textContent = message;
  };

  let blobUrl = null;
  let asset = null;
  let source = 'bundled-hero-01';
  let metadata = null;

  try {
    if (characterId === 'ara-female') {
      setStatus('Loading Ara 3D Gen female character…');
      if (bundledUrl) {
        let prefetched=null;
        const earlyDownload=window.__NAIJA_ARA_PRELOAD__;
        if(earlyDownload?.url===bundledUrl&&earlyDownload.promise){
          prefetched=await earlyDownload.promise;
        }
        let buffer=prefetched?.buffer||null;
        let transferBytes=Number(prefetched?.transferBytes)||0;
        let contentEncoding=String(prefetched?.contentEncoding||'').toLowerCase();
        if(!buffer){
          const response=await fetch(resolveAssetUrl(bundledUrl),{cache:'force-cache'});
          if(!response.ok)throw new Error('Ara character GLB HTTP '+response.status);
          buffer=await response.arrayBuffer();
          transferBytes=Number(response.headers.get('content-length'))||buffer.byteLength;
          contentEncoding=String(response.headers.get('content-encoding')||'').toLowerCase();
        }
        if(String(bundledUrl).endsWith('.gz')){
          // Some static hosts automatically decompress Content-Encoding:gzip. Others
          // serve the .gz bytes as-is; use DecompressionStream only in that case.
          if(!contentEncoding.includes('gzip')){
            if(typeof DecompressionStream==='function'){
              try{buffer=await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();}
              catch(error){buffer=null;console.warn('Compressed Ara player could not be decompressed.',error);}
            }
            if(!buffer&&bundledFallbackUrl){
              const fallback=await fetch(resolveAssetUrl(bundledFallbackUrl),{cache:'force-cache'});
              if(!fallback.ok)throw new Error('Ara fallback GLB HTTP '+fallback.status);
              buffer=await fallback.arrayBuffer();
              transferBytes=Number(fallback.headers.get('content-length'))||buffer.byteLength;
            }
            if(!buffer)throw new Error('This browser cannot decompress the optimized Ara player and no fallback is configured.');
          }
        }
        const bytes = new Uint8Array(buffer);
        if (bytes.length < 20 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) throw new Error('Bundled Ara character is not a valid GLB.');
        metadata = { source: 'Ara 3D Gen · ready-made Female Executive preset', sourceFileName: 'Ara_Female_Executive_Animated_Ladder.glb', glbBytes: bytes.length, transferBytes };
        source = 'ara-3d-gen-female-preset';
        blobUrl = URL.createObjectURL(new Blob([buffer], { type: 'model/gltf-binary' }));
      } else {
        const saved = await loadSavedPlayerCharacter('ara-female');
        if (!(saved?.buffer instanceof ArrayBuffer) || saved.buffer.byteLength <= 20) throw new Error('Ara 3D female character asset is missing.');
        source = 'ara-3d-gen-female'; metadata = saved.metadata || null;
        blobUrl = URL.createObjectURL(new Blob([saved.buffer], { type: 'model/gltf-binary' }));
      }
    } else if (characterId === 'male-player') {
      setStatus('Loading Ara 3D Gen · The Gangster…');
      const earlyDownload=window.__NAIJA_GANGSTER_PRELOAD__;
      const prefetched=earlyDownload?.url===bundledUrl&&earlyDownload.promise?await earlyDownload.promise:null;
      let buffer=prefetched?.buffer||null;
      let transferBytes=Number(prefetched?.transferBytes)||0;
      if(!buffer){
        if(!bundledUrl)throw new Error('Male player GLB URL is not configured.');
        const response=await fetch(resolveAssetUrl(bundledUrl),{cache:'force-cache'});
        if(!response.ok)throw new Error('Male player GLB HTTP '+response.status);
        buffer=await response.arrayBuffer();
        transferBytes=Number(response.headers.get('content-length'))||buffer.byteLength;
      }
      const bytes=new Uint8Array(buffer);
      if(bytes.length<20||bytes[0]!==0x67||bytes[1]!==0x6c||bytes[2]!==0x54||bytes[3]!==0x46)throw new Error('Male player asset is not a valid GLB.');
      metadata={source:'Ara 3D Gen · The Gangster · African male skin',sourceFileName:'The_Gangster.glb',glbBytes:bytes.length,transferBytes,triangleCount:85432,skinJointCount:70,heightMetres:2.01,skinTexture:'skin_middleage_african_male.jpg',sourceUrl:'https://ara3dgen.com/characters/',generator:'Ara 3D Gen character generator'};
      source='ara3dgen-the-gangster';
      blobUrl=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}));
    } else {
      source = 'bundled-hero-01';
      setStatus('Loading Hero 01 character…');
      const responses = await Promise.all(urls.map(path => fetch(
        new URL(String(path).replace(/^\//, ''), new URL(base, window.location.origin)),
        { cache: 'force-cache' }
      )));
      for (let i = 0; i < responses.length; i++) {
        if (!responses[i].ok) throw new Error('Hero GLB payload part ' + (i + 1) + ' HTTP ' + responses[i].status);
      }
      const encoded = (await Promise.all(responses.map(response => response.text()))).join('').replace(/\s+/g, '');
      if (!encoded || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/=]+$/.test(encoded)) {
        throw new Error('Bundled Hero GLB payload is incomplete or invalid');
      }
      const binary = atob(encoded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (bytes.length < 20 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) {
        throw new Error('Decoded Hero asset is not a GLB file');
      }
      blobUrl = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }));
    }

    const assetName=characterId==='ara-female'?'naija-city-ara-female':characterId==='male-player'?'naija-city-the-gangster':'naija-city-hero-01';
    asset = new pc.Asset(assetName,'container',{url:blobUrl});

    app.assets.add(asset);
    await new Promise((resolve, reject) => {
      asset.once('load', resolve);
      asset.once('error', error => reject(new Error('Character GLB load failed: ' + (error?.message || error || 'unknown error'))));
      app.assets.load(asset);
    });

    const animationAssets = asset.resource.animations || [];
    const clipNames = [];
    const clipDurations = {};
    for (const animation of animationAssets) {
      const track = animation?.resource || animation;
      const name = track?.name || animation?.name;
      if (!name || !track) continue;
      clipNames.push(name);
      clipDurations[name] = Number.isFinite(track.duration) ? track.duration : 1.9;
    }
    if (!clipNames.length) throw new Error('The character GLB has no playable animation clips.');
    const usesProceduralPlayerActions=characterId==='ara-female'||characterId==='male-player';
    if (usesProceduralPlayerActions) {
      clipNames.push(
        'Ara_Crouch','Ara_CrouchWalk','Ara_DoorOpen','Ara_EnterVehicle','Ara_ExitVehicle',
        'Ara_GetUp_FaceUp','Ara_GetUp_FaceDown','Ara_LadderMount','Ara_LadderClimb','Ara_LadderDismount',
        'Ara_StepUp','Ara_VaultLow','Ara_VaultHigh',
        'Ara_Mantle','Ara_LedgeHang','Ara_LedgeShimmyLeft','Ara_LedgePullUp','Ara_WallRun',
        'Ara_WallHop','Ara_DropDown','Ara_Landing','Ara_Roll','Ara_DodgeLeft','Ara_DodgeRight'
      );

      Object.assign(clipDurations,{
        Ara_Crouch:.96,Ara_CrouchWalk:.96,Ara_DoorOpen:.56,Ara_EnterVehicle:.78,
        Ara_ExitVehicle:.72,Ara_GetUp_FaceUp:1.16,Ara_GetUp_FaceDown:1.16,
        Ara_LadderMount:.75,Ara_LadderClimb:.958,Ara_LadderDismount:.75,
        Ara_StepUp:.62,Ara_VaultLow:.92,Ara_VaultHigh:1.06,Ara_Mantle:1.24,
        Ara_LedgeHang:.62,Ara_LedgeShimmyLeft:.56,Ara_LedgePullUp:.82,
        Ara_WallRun:.68,Ara_WallHop:.52,Ara_DropDown:.58,Ara_Landing:.42,Ara_Roll:.80,
        Ara_DodgeLeft:.48,Ara_DodgeRight:.48
      });

    }

    const findClip = patterns => clipNames.find(name => patterns.some(pattern => pattern.test(name)));
    const defaultClips = {
      idle: findClip([/^idle$/i, /idle/i, /stand/i]) || clipNames[0],
      walk: findClip([/^walk$/i, /walk/i]) || findClip([/jog/i]) || findClip([/run|sprint/i]) || clipNames[0],
      run: findClip([/^run$/i, /run|sprint/i]) || findClip([/jog/i]) || findClip([/walk/i]) || clipNames[0],
      jumpStart: findClip([/jump.*start|take.?off/i]) || findClip([/^jump$/i]) || (usesProceduralPlayerActions?'Ara_WallHop':null),
      jump: findClip([/jump.*in.?air|in.?air/i]) || findClip([/^jump$/i]) || findClip([/jump|leap/i]) || (usesProceduralPlayerActions?'Ara_WallHop':null),
      landing: findClip([/^jump land$/i,/jump.*land|land(ing)?/i]) || (usesProceduralPlayerActions ? 'Ara_Landing' : (findClip([/idle/i]) || null)),
      vault: findClip([/^vault over obstacle$/i,/vault/i]) || (usesProceduralPlayerActions ? 'Ara_VaultLow' : null),
      climb: findClip([/^climb up ledge$/i,/climb up ledge|mantle/i]) || (usesProceduralPlayerActions ? 'Ara_Mantle' : (findClip([/^climb$/i, /climb(?!.*ladder)/i]) || null)),
      step: usesProceduralPlayerActions ? 'Ara_StepUp' : (findClip([/step.?up/i]) || null),
      ledgeHang: findClip([/^ledge hang$/i,/ledge.?hang/i]) || (usesProceduralPlayerActions ? 'Ara_LedgeHang' : null),
      ledgeShimmy: usesProceduralPlayerActions ? 'Ara_LedgeShimmyLeft' : (findClip([/ledge.?shimmy/i]) || null),
      ledgePullUp: findClip([/^climb up ledge$/i,/ledge.?pull.?up|pull.?up/i]) || (usesProceduralPlayerActions ? 'Ara_LedgePullUp' : null),
      wallRun: usesProceduralPlayerActions ? 'Ara_WallRun' : (findClip([/wall.?run/i]) || null),
      drop: findClip([/^fall$/i,/fall|drop.?down/i]) || (usesProceduralPlayerActions ? 'Ara_DropDown' : null),
      roll: findClip([/^forward roll$/i,/roll/i]) || (usesProceduralPlayerActions ? 'Ara_Roll' : null),
      dodgeLeft: findClip([/^side dodge left$/i,/dodge.*left|left.*dodge/i]) || (usesProceduralPlayerActions ? 'Ara_DodgeLeft' : null),
      dodgeRight: findClip([/^side dodge right$/i,/dodge.*right|right.*dodge/i]) || (usesProceduralPlayerActions ? 'Ara_DodgeRight' : null),
      crouch: findClip([/^crouch idle$/i,/crouch|duck/i]) || (usesProceduralPlayerActions ? 'Ara_Crouch' : null),
      crouchWalk: findClip([/crouch.*walk|duck.*walk/i]) || (usesProceduralPlayerActions ? 'Ara_CrouchWalk' : null),
      getUpFaceUp: findClip([/get up.*from back/i,/get.?up.*face.?up/i]) || (usesProceduralPlayerActions ? 'Ara_GetUp_FaceUp' : null),
      getUpFaceDown: findClip([/get up.*from front/i,/get.?up.*face.?down/i]) || (usesProceduralPlayerActions ? 'Ara_GetUp_FaceDown' : null),
      doorOpen: findClip([/^open door$/i,/door.*open/i]) || (usesProceduralPlayerActions ? 'Ara_DoorOpen' : null),
      enterVehicle: findClip([/^board convertible \(driver\)$/i,/board.*convertible.*driver/i,/board.*driver/i]) || (usesProceduralPlayerActions ? 'Ara_EnterVehicle' : null),
      exitVehicle: findClip([/^alight from convertible \(driver\)$/i,/alight.*convertible.*driver/i,/alight.*driver/i]) || (usesProceduralPlayerActions ? 'Ara_ExitVehicle' : null),
      enterVehicleSUV: findClip([/^board SUV \(driver\)$/i,/board.*SUV.*driver/i]) || null,
      exitVehicleSUV: findClip([/^alight from SUV \(driver\)$/i,/alight.*SUV.*driver/i]) || null,
      driveVehicle: findClip([/^drive car$/i,/drive car/i]) || null,
      driveSUV: findClip([/^drive SUV$/i,/drive SUV/i]) || null,
      ladderMount: findClip([/^climb ladder up$/i,/ladder.*up/i]) || (usesProceduralPlayerActions ? 'Ara_LadderMount' : null),
      ladderClimb: findClip([/^climb ladder up$/i,/ladder.*up/i]) || (usesProceduralPlayerActions ? 'Ara_LadderClimb' : null),
      ladderDismount: findClip([/^climb ladder down$/i,/ladder.*down/i]) || (usesProceduralPlayerActions ? 'Ara_LadderDismount' : null),
      talk: findClip([/^talk with gestures$/i,/talk.*gesture/i]) || null,
      phone: findClip([/^phone call$/i,/phone/i]) || null,
      punch: findClip([/^punch$/i,/punch/i]) || null,
      block: findClip([/^block \(unarmed\)$/i,/block.*unarmed/i]) || null
    };
    // Locomotion and idle clips must loop when this rig is used for either
    // the player or a route-driven city NPC.
    const loopable = new Set(clipNames.filter(name =>
      /idle|walk|jog|run|sprint|crouch|strafe|backwards/i.test(name)
    ));
    // A long ladder route repeats a short rung cycle until the character reaches the roof.
    loopable.add('Hero01_LadderClimb');
    loopable.add('Ara_LadderClimb');
    for (const name of [defaultClips.idle, defaultClips.walk, defaultClips.run, defaultClips.crouch, defaultClips.crouchWalk]) {
      if (name) loopable.add(name);
    }

    // The public clip list may include optional procedural aliases that this rig
    // cannot bind. Publish only clips that receive a real AnimTrack below.
    let availableClipNames = clipNames.slice();

    function createAnimatedInstance(instanceName, tint = [1, 1, 1]) {
      const instanceRoot = asset.resource.instantiateRenderEntity();
      instanceRoot.name = instanceName;
      instanceRoot.addComponent('anim', { activate: true });
      if (!instanceRoot.anim) throw new Error('PlayCanvas did not create animation component for ' + instanceName);
      if (usesProceduralPlayerActions) {
        const customTracks = [...createAraCrouchTracks(instanceRoot), ...createAraTraversalTracks(instanceRoot), ...createAraGetUpTracks(instanceRoot)];
        const tracks = new Map();
        for (const animation of animationAssets) {
          const track = animation?.resource || animation;
          const name = track?.name || animation?.name;
          if (name && track) tracks.set(name, track);
        }
        for (const track of customTracks) tracks.set(track.name, track);
        if (characterId === 'male-player') {
          const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const authoredAliases = {
            Ara_Crouch: ['crouchidle'],
            Ara_DoorOpen: ['opendoor'],
            Ara_EnterVehicle: ['boardsuvdriver', 'boardconvertibledriver'],
            Ara_ExitVehicle: ['alightfromsuvdriver', 'alightfromconvertibledriver'],
            Ara_LadderMount: ['climbladderup'],
            Ara_LadderClimb: ['climbladderup'],
            Ara_LadderDismount: ['climbladderdown'],
            Ara_GetUp_FaceUp: ['getupfromback'],
            Ara_GetUp_FaceDown: ['getupfromfront'],
            Ara_VaultLow: ['vaultoverobstacle'],
            Ara_VaultHigh: ['vaultoverobstacle'],
            Ara_Mantle: ['climbupledge'],
            Ara_LedgeHang: ['ledgehang'],
            Ara_LedgePullUp: ['climbupledge'],
            Ara_Landing: ['jumpland'],
            Ara_Roll: ['forwardroll'],
            Ara_DodgeLeft: ['sidedodgeleft'],
            Ara_DodgeRight: ['sidedodgeright'],
            Ara_DropDown: ['fall']
          };
          for (const [alias, candidates] of Object.entries(authoredAliases)) {
            const match = [...tracks.entries()].find(([name]) => candidates.includes(normalize(name)));
            if (!match) continue;
            tracks.set(alias, match[1]);
            if (!clipNames.includes(alias)) clipNames.push(alias);
            clipDurations[alias] = clipDurations[match[0]] || 1;
          }
        }

        // A synthetic alias is useful only when a real clip was imported or
        // generated for this rig. Never put an unbound state into the graph:
        // PlayCanvas' controller updates every state each frame.
        const fallbackByKey = {
          walk: defaultClips.idle, run: defaultClips.walk,
          jumpStart: defaultClips.jump, jump: defaultClips.idle, landing: defaultClips.idle,
          vault: defaultClips.jump, climb: defaultClips.walk, step: defaultClips.walk,
          ledgeHang: defaultClips.idle, ledgeShimmy: defaultClips.idle, ledgePullUp: defaultClips.walk,
          wallRun: defaultClips.run, wallHop: defaultClips.jump, drop: defaultClips.idle,
          roll: defaultClips.idle, dodgeLeft: defaultClips.idle, dodgeRight: defaultClips.idle,
          crouch: defaultClips.idle, crouchWalk: defaultClips.walk,
          getUpFaceUp: defaultClips.idle, getUpFaceDown: defaultClips.idle,
          doorOpen: defaultClips.idle, enterVehicle: defaultClips.idle, exitVehicle: defaultClips.idle,
          enterVehicleSUV: defaultClips.idle, exitVehicleSUV: defaultClips.idle,
          driveVehicle: defaultClips.idle, driveSUV: defaultClips.idle,
          ladderMount: defaultClips.walk, ladderClimb: defaultClips.walk, ladderDismount: defaultClips.walk,
          talk: defaultClips.idle, phone: defaultClips.idle, punch: defaultClips.idle, block: defaultClips.idle
        };
        for (const [key, name] of Object.entries(defaultClips)) {
          if (name && !tracks.has(name)) {
            const fallback = fallbackByKey[key] || defaultClips.idle;
            defaultClips[key] = tracks.has(fallback) ? fallback : defaultClips.idle;
          }
        }
        if (!tracks.has(defaultClips.idle)) throw new Error('The character has no bound idle AnimTrack.');
        availableClipNames = [...tracks.keys()];

        const actionNames = [...tracks.keys()].filter(name =>
          ![defaultClips.idle, defaultClips.walk, defaultClips.run, defaultClips.crouch, defaultClips.crouchWalk].includes(name)
        );
        // Keep idle/walk/run in one PlayCanvas 1D blend state. The controller
        // drives this parameter from measured Bullet velocity, while the clip
        // playback rates remain calibrated to Ara's exported foot-contact data.
        // syncAnimations is deliberately false: her walk/run cycles have
        // different authored stance phases and must not be forcibly time-warped
        // to a shared average cycle.
        const locomotionTree = {
          type: pc.ANIM_BLEND_1D,
          parameter: 'locomotionSpeed',
          syncAnimations: false,
          children: [
            { name: 'Idle', point: 0 },
            { name: 'Walk', point: 1.515 },
            { name: 'Run', point: 3.55 }
          ]
        };
        const stateNames = [...new Set([
          defaultClips.crouch, defaultClips.crouchWalk, ...actionNames
        ].filter(Boolean))];
        const states = [
          { name: 'START' },
          { name: 'Locomotion', loop: true, defaultState: true, blendTree: locomotionTree },
          ...stateNames.map(name => ({ name, loop: loopable.has(name) ||
            [defaultClips.crouch, defaultClips.crouchWalk].includes(name) }))
        ];
        instanceRoot.anim.loadStateGraph({
          layers: [{ name: 'Base', states, transitions: [{ from: 'START', to: 'Locomotion' }] }],
          parameters: {
            locomotionSpeed: { name: 'locomotionSpeed', type: pc.ANIM_PARAMETER_FLOAT, value: 0 }
          }
        });
        const layer = instanceRoot.anim.baseLayer;
        layer.assignAnimation('Locomotion.Idle', tracks.get(defaultClips.idle), 1, true);
        layer.assignAnimation('Locomotion.Walk', tracks.get(defaultClips.walk), 1, true);
        layer.assignAnimation('Locomotion.Run', tracks.get(defaultClips.run), 1, true);
        if (defaultClips.crouch && ![defaultClips.idle, defaultClips.walk, defaultClips.run].includes(defaultClips.crouch)) {
          layer.assignAnimation(defaultClips.crouch, tracks.get(defaultClips.crouch), 1, true);
        }
        if (defaultClips.crouchWalk && ![defaultClips.idle, defaultClips.walk, defaultClips.run, defaultClips.crouch].includes(defaultClips.crouchWalk)) {
          layer.assignAnimation(defaultClips.crouchWalk, tracks.get(defaultClips.crouchWalk), 1, true);
        }
        for (const name of actionNames) layer.assignAnimation(name, tracks.get(name), 1, loopable.has(name));
        layer.transition('Locomotion', .12);
      } else {
        for (const animation of animationAssets) {
          const track = animation?.resource || animation;
          const name = track?.name || animation?.name;
          if (name && track) instanceRoot.anim.assignAnimation(name, track, undefined, 1, loopable.has(name));
        }
        instanceRoot.anim.baseLayer.transition(defaultClips.idle, 0.12);
      }
      for (const render of instanceRoot.findComponents('render')) {
        for (const meshInstance of render.meshInstances || []) {
          if (!meshInstance.material) continue;
          const material = meshInstance.material.clone();
          const name = material.name.toLowerCase();
          if (tint.some(value => value !== 1) &&
              (name.includes('shirt') || name.includes('overshirt') || name.includes('trouser') || name.includes('bag'))) {
            material.diffuse = new pc.Color(
              material.diffuse.r * tint[0],
              material.diffuse.g * tint[1],
              material.diffuse.b * tint[2]
            );
            material.update();
            meshInstance.material = material;
          }
        }
      }
      return instanceRoot;
    }

    const root = createAnimatedInstance(characterId==='ara-female'?'Ara3DFemale':characterId==='male-player'?'TheGangster':'NaijaCityHero01');
    const renderMeshInstances = root.findComponents('render').flatMap(component => component.meshInstances || []);
    const skinnedMeshCount = renderMeshInstances.filter(mesh => !!mesh.skinInstance).length;
    if (!renderMeshInstances.length) throw new Error('The character GLB loaded but contains no visible render meshes.');
    if ((characterId === 'ara-female'||characterId==='male-player') && !skinnedMeshCount) throw new Error('Player character loaded without a skinned mesh.');
    const morphInstances = [];
    const morphNames = new Set();
    for (const render of root.findComponents('render')) {
      for (const meshInstance of render.meshInstances || []) {
        const morphInstance = meshInstance.morphInstance;
        if (!morphInstance) continue;
        morphInstances.push(morphInstance);
        for (const target of morphInstance.morph?.targets || []) {
          if (target.name) morphNames.add(target.name);
        }
      }
    }

    // Ara parkour actions are now exported as real skeletal animation clips during FBX import.
    // Do not add Euler offsets after animation playback: that accumulates joint rotation and corrupts the pose.
    const setProceduralPose = () => false;


    const getVisualBounds = () => {
      const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(const render of root.findComponents('render'))for(const mesh of render.meshInstances||[]){
        const bounds=mesh.aabb;if(!bounds)continue;const lo=bounds.getMin(),hi=bounds.getMax();
        min[0]=Math.min(min[0],lo.x);min[1]=Math.min(min[1],lo.y);min[2]=Math.min(min[2],lo.z);
        max[0]=Math.max(max[0],hi.x);max[1]=Math.max(max[1],hi.y);max[2]=Math.max(max[2],hi.z);
      }
      return Number.isFinite(min[0])?{min,max}:null;
    };

    const bindPoseBounds=getVisualBounds();
    // The updated Walk/Run clips are foot-locked against the shoe-sole markers.
    // Do not lift the whole character to hide the old toe dip; keep only a
    // bind-pose correction when the model itself extends below its floor plane.
    const rawVisualHeight=bindPoseBounds?Math.max(0,bindPoseBounds.max[1]-bindPoseBounds.min[1]):0;
    const visualScale=characterId==='male-player'&&rawVisualHeight>0?Math.min(1,1.8/rawVisualHeight):1;
    const visualGroundOffset=bindPoseBounds?.min?.[1]<0?Math.max(0,-bindPoseBounds.min[1]*visualScale+.015):0;

    const getRenderMeshSnapshot = () => renderMeshInstances.map((meshInstance, index) => ({
      index,
      entityName: meshInstance.node?.name || meshInstance.mesh?.name || 'unnamed-render-node',
      meshName: meshInstance.mesh?.name || null,
      materialName: meshInstance.material?.name || null,
      skinned: Boolean(meshInstance.skinInstance),
      vertexCount: meshInstance.mesh?.vertexBuffer?.numVertices || 0,
      armBoneNames: (meshInstance.skinInstance?.bones || [])
        .map(bone => bone?.name).filter(name => name && /(arm|hand|wrist|shoulder|finger)/i.test(name))
    }));

    const getRigSnapshot = () => {
      const boneMap = new Map();
      let skinnedMeshCount = 0, weightedVertexCount = 0;
      for (const render of root.findComponents('render')) for (const meshInstance of render.meshInstances || []) {
        if (!meshInstance.skinInstance) continue;
        skinnedMeshCount++;
        weightedVertexCount += meshInstance.mesh?.vertexBuffer?.numVertices || 0;
        for (const bone of meshInstance.skinInstance.bones || []) if (bone?.name) boneMap.set(bone.name, bone);
      }
      return {
        skinnedMeshCount, weightedVertexCount,
        boneCount: boneMap.size,
        bones: [...boneMap.values()].map(node => {
          const p = node.getLocalPosition?.(), rotation = node.getLocalEulerAngles?.();
          const path = []; let parent = node;
          while (parent && parent !== root) { path.unshift(parent.name); parent = parent.parent; }
          return { name: node.name, path, position: p ? [p.x, p.y, p.z] : [0, 0, 0],
            rotation: rotation ? [rotation.x, rotation.y, rotation.z] : [0, 0, 0] };
        })
      };
    };

    const skinBones = renderMeshInstances.flatMap(mesh => mesh.skinInstance?.bones || []);
    const normalizedBoneName = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const findBone = (...aliases) => {
      // Prefer the actual instantiated scene-graph joints. Some glTF skins
      // expose a separate zero-transform palette-node array on mesh instances;
      // those are valid for skinning but not for world-space IK/ragdoll poses.
      for (const alias of aliases) {
        const graphBone = root.findByName?.(alias);
        if (graphBone) return graphBone;
      }
      const targets = aliases.map(normalizedBoneName);
      return skinBones.find(bone => targets.includes(normalizedBoneName(bone?.name))) || null;
    };
    const hipsBone = findBone('Hips','hips','Pelvis');
    const leftFootBone = findBone('LeftToeBase','LeftFoot','Foot_L','LFoot','foot_L') || root.findByName('LeftToeBase') || root.findByName('foot_L');
    const rightFootBone = findBone('RightToeBase','RightFoot','Foot_R','RFoot','foot_R') || root.findByName('RightToeBase') || root.findByName('foot_R');
    // Keep the support point used by footstep/raycast effects, and expose the
    // actual toe-tip joints separately for stance/sliding diagnostics.
    const leftToeTipBone = findBone('LeftToe_End','LeftToeEnd','Toe_L','toe_L') || leftFootBone;
    const rightToeTipBone = findBone('RightToe_End','RightToeEnd','Toe_R','toe_R') || rightFootBone;
    // Blender-authored sole landmarks are ordinary non-rendered glTF nodes,
    // bone-parented to the actual foot joints. They measure the shoe contact
    // surface without adding runtime IK or influencing the skinned mesh.
    const leftSoleToe = root.findByName('Ara_Left_SoleToe') || leftToeTipBone || null;
    const leftSoleHeel = root.findByName('Ara_Left_SoleHeel') || leftFootBone || null;
    const rightSoleToe = root.findByName('Ara_Right_SoleToe') || rightToeTipBone || null;
    const rightSoleHeel = root.findByName('Ara_Right_SoleHeel') || rightFootBone || null;
    const leftHandBone = findBone('LeftHand','Hand_L','LHand','LeftWrist','hand_L');
    const rightHandBone = findBone('RightHand','Hand_R','RHand','RightWrist','hand_R');
    const leftHandTipBone = findBone('LeftHandIndex1','LeftHandMiddle1','LeftHand','hand_L');
    const rightHandTipBone = findBone('RightHandIndex1','RightHandMiddle1','RightHand','hand_R');
    const leftAnkleBone = findBone('LeftFoot','Foot_L','foot_L');
    const rightAnkleBone = findBone('RightFoot','Foot_R','foot_R');
    const leftUpperArm = findBone('LeftArm','UpperArm_L','upperarm_L');
    const rightUpperArm = findBone('RightArm','UpperArm_R','upperarm_R');
    const leftForeArm = findBone('LeftForeArm','LowerArm_L','ForeArm_L','forearm_L');
    const rightForeArm = findBone('RightForeArm','LowerArm_R','ForeArm_R','forearm_R');
    const leftUpperLeg = findBone('LeftUpLeg','Thigh_L','thigh_L');
    const rightUpperLeg = findBone('RightUpLeg','Thigh_R','thigh_R');
    const leftLowerLeg = findBone('LeftLeg','Shin_L','Calf_L','calf_L');
    const rightLowerLeg = findBone('RightLeg','Shin_R','Calf_R','calf_R');
    const readRigPoint = bone => {
      if (!bone) return null;
      const p = bone.getPosition();
      return [p.x, p.y, p.z];
    };
    const getFootPositions = () => ({ left: readRigPoint(leftFootBone), right: readRigPoint(rightFootBone) });
    const describeMarker = node => {
      if (!node) return null;
      const local=node.getLocalPosition?.();
      return {name:node.name,parent:node.parent?.name||null,parentType:node._parent?._type||null,
        localPosition:local?[local.x,local.y,local.z]:null};
    };
    const getSoleMarkerInfo = () => ({leftToe:describeMarker(leftSoleToe),leftHeel:describeMarker(leftSoleHeel),
      rightToe:describeMarker(rightSoleToe),rightHeel:describeMarker(rightSoleHeel)});
    const applyHipsWorldOffset = offset => {
      if (!hipsBone || !Array.isArray(offset) || offset.length < 3 || !offset.every(Number.isFinite)) return false;
      const parent=hipsBone.parent;
      if (!parent?.getWorldTransform) return false;
      const inverse=parent.getWorldTransform().clone().invert();
      const local=inverse.transformVector(new pc.Vec3(offset[0],offset[1],offset[2]),new pc.Vec3());
      const p=hipsBone.getLocalPosition();
      hipsBone.setLocalPosition(p.x+local.x,p.y+local.y,p.z+local.z);
      // Refresh world-space bone transforms immediately so the foot-lock
      // correction is reflected in same-frame contact sampling and rendering.
      root.syncHierarchy?.();
      return true;
    };
    const getLimbPositions = () => ({
      leftHand: readRigPoint(leftHandBone), rightHand: readRigPoint(rightHandBone),
      leftHandTip: readRigPoint(leftHandTipBone), rightHandTip: readRigPoint(rightHandTipBone),
      leftFoot: readRigPoint(leftFootBone), rightFoot: readRigPoint(rightFootBone),
      leftToeTip: readRigPoint(leftToeTipBone), rightToeTip: readRigPoint(rightToeTipBone),
      leftSoleToe: readRigPoint(leftSoleToe), leftSoleHeel: readRigPoint(leftSoleHeel),
      rightSoleToe: readRigPoint(rightSoleToe), rightSoleHeel: readRigPoint(rightSoleHeel),
      leftAnkle: readRigPoint(leftAnkleBone), rightAnkle: readRigPoint(rightAnkleBone)
    });

    // Solve a real animated leg chain and write the resulting world rotations
    // back to Ara's thigh and shin nodes. This runs from the controller after
    // PlayCanvas has evaluated the current animation pose.
    const legChains = {
      left: { upper: leftUpperLeg, lower: leftLowerLeg, end: leftAnkleBone || leftFootBone, soleLocalNormal: null },
      right: { upper: rightUpperLeg, lower: rightLowerLeg, end: rightAnkleBone || rightFootBone, soleLocalNormal: null }
    };
    const readPoint = node => {
      const p = node?.getPosition?.();
      return p ? [p.x, p.y, p.z] : null;
    };
    const vectorBetween = (from, to) => new pc.Vec3(to[0]-from[0], to[1]-from[1], to[2]-from[2]);
    const applyLimbIK = (side, targetWorld, weight = 1, surfaceNormal = null) => {
      const chain = legChains[side];
      const blend = Math.max(0, Math.min(1, Number(weight)));
      if (!chain?.upper || !chain?.lower || !chain?.end ||
          !Array.isArray(targetWorld) || targetWorld.length !== 3 ||
          !targetWorld.every(Number.isFinite) || blend <= 0) return { applied: false, reason: 'invalid-chain-or-target' };
      root.syncHierarchy?.();
      const hip = readPoint(chain.upper), knee = readPoint(chain.lower), foot = readPoint(chain.end);
      if (!hip || !knee || !foot) return { applied: false, reason: 'missing-world-pose' };
      const upperLength = Math.hypot(knee[0]-hip[0], knee[1]-hip[1], knee[2]-hip[2]);
      const lowerLength = Math.hypot(foot[0]-knee[0], foot[1]-knee[1], foot[2]-knee[2]);
      if (upperLength < 0.08 || lowerLength < 0.08) return { applied: false, reason: 'degenerate-chain' };
      const solved = solveTwoBoneIK(hip, targetWorld, upperLength, lowerLength, [knee[0]-hip[0], knee[1]-hip[1], knee[2]-hip[2]]);
      const currentUpperDirection = vectorBetween(hip, knee).normalize();
      const desiredUpperDirection = vectorBetween(hip, solved.joint).normalize();
      const upperDelta = new pc.Quat().setFromDirections(currentUpperDirection, desiredUpperDirection);
      const upperStartRotation = chain.upper.getRotation().clone();
      const upperTargetRotation = new pc.Quat().mul2(upperDelta, upperStartRotation);
      const upperBlendedRotation = new pc.Quat().slerp(upperStartRotation, upperTargetRotation, blend);
      chain.upper.setRotation(upperBlendedRotation);
      root.syncHierarchy?.();

      const solvedKnee = readPoint(chain.lower), currentFoot = readPoint(chain.end);
      if (!solvedKnee || !currentFoot) return { applied: false, reason: 'pose-refresh-failed' };
      const currentLowerDirection = vectorBetween(solvedKnee, currentFoot).normalize();
      const desiredLowerDirection = vectorBetween(solvedKnee, solved.effector).normalize();
      const lowerDelta = new pc.Quat().setFromDirections(currentLowerDirection, desiredLowerDirection);
      const lowerStartRotation = chain.lower.getRotation().clone();
      const lowerTargetRotation = new pc.Quat().mul2(lowerDelta, lowerStartRotation);
      chain.lower.setRotation(new pc.Quat().slerp(lowerStartRotation, lowerTargetRotation, blend));
      root.syncHierarchy?.();

      // Keep the sole aligned to the measured support plane. The source rig's
      // foot bones do not share one guaranteed local up axis, so determine the
      // most vertical local basis once and retain it for this leg.
      if (Array.isArray(surfaceNormal) && surfaceNormal.length === 3 && surfaceNormal.every(Number.isFinite)) {
        const normal = new pc.Vec3(surfaceNormal[0], surfaceNormal[1], surfaceNormal[2]);
        if (normal.length() > 1e-4) {
          normal.normalize();
          const footStartRotation = chain.end.getRotation().clone();
          if (!chain.soleLocalNormal) {
            const axes = [new pc.Vec3(1,0,0), new pc.Vec3(0,1,0), new pc.Vec3(0,0,1)];
            let best = axes[1], bestWorld = footStartRotation.transformVector(best.clone(), new pc.Vec3());
            for (const axis of axes) {
              const worldAxis = footStartRotation.transformVector(axis.clone(), new pc.Vec3());
              if (Math.abs(worldAxis.y) > Math.abs(bestWorld.y)) { best = axis; bestWorld = worldAxis; }
            }
            chain.soleLocalNormal = best.clone().scale(bestWorld.y < 0 ? -1 : 1);
          }
          const currentNormal = footStartRotation.transformVector(chain.soleLocalNormal.clone(), new pc.Vec3()).normalize();
          const footDelta = new pc.Quat().setFromDirections(currentNormal, normal);
          const footTargetRotation = new pc.Quat().mul2(footDelta, footStartRotation);
          chain.end.setRotation(new pc.Quat().slerp(footStartRotation, footTargetRotation, blend));
          root.syncHierarchy?.();
        }
      }
      const actual = readPoint(chain.end);
      const error = actual ? Math.hypot(actual[0]-targetWorld[0], actual[1]-targetWorld[1], actual[2]-targetWorld[2]) : Infinity;
      return { applied: true, reachable: solved.reachable, error, target: targetWorld.slice(), actual, upperLength, lowerLength };
    };

    const getFootSoleNormal = side => {
      const chain = legChains[side];
      if (!chain?.end || !chain.soleLocalNormal) return null;
      root.syncHierarchy?.();
      const normal = chain.end.getRotation().transformVector(chain.soleLocalNormal.clone(), new pc.Vec3()).normalize();
      return [normal.x, normal.y, normal.z];
    };
    const ragdollBoneNodes = () => ({
      hips: hipsBone, spine2: findBone('Spine2','Chest','Spine','chest'), neck: findBone('Neck','neck'), head: findBone('Head','head'),
      leftUpperArm, leftForeArm, leftHand: leftHandBone,
      rightUpperArm: rightUpperArm, rightForeArm, rightHand: rightHandBone,
      leftThigh: leftUpperLeg, leftShin: leftLowerLeg, leftFoot: leftAnkleBone,
      rightThigh: rightUpperLeg, rightShin: rightLowerLeg, rightFoot: rightAnkleBone
    });
    const getRagdollPose = () => {
      root.syncHierarchy?.();
      const pose = {};
      for (const [key, node] of Object.entries(ragdollBoneNodes())) {
        if (!node?.getPosition || !node?.getRotation) continue;
        const p = node.getPosition(), q = node.getRotation();
        pose[key] = { position: [p.x, p.y, p.z], rotation: [q.x, q.y, q.z, q.w] };
      }
      return pose;
    };
    const applyBlendedRagdollPose = (fromPose, toPose, weight) => {
      const blended = interpolateCharacterPose(fromPose, toPose, weight);
      return blended ? applyRagdollPose(blended) : false;
    };
    const applyRagdollPose = pose => {
      if (!pose || typeof pose !== 'object') return false;
      const nodes = ragdollBoneNodes();
      // Parent-first application preserves the world pose of descendants.
      for (const key of ['hips','spine2','neck','head','leftUpperArm','leftForeArm','leftHand','rightUpperArm','rightForeArm','rightHand','leftThigh','leftShin','leftFoot','rightThigh','rightShin','rightFoot']) {
        const item = pose[key], node = nodes[key];
        if (!node || !Array.isArray(item?.position) || !Array.isArray(item?.rotation) ||
            !item.position.every(Number.isFinite) || !item.rotation.every(Number.isFinite)) continue;
        node.setPosition(item.position[0], item.position[1], item.position[2]);
        node.setRotation(new pc.Quat(item.rotation[0], item.rotation[1], item.rotation[2], item.rotation[3]));
      }
      root.syncHierarchy?.();
      return true;
    };
    const getFacingDirection = () => {
      const head = findBone('Head','head');
      const leftEye = findBone('LeftEye','eye_L');
      const rightEye = findBone('RightEye','eye_R');
      if (!head || !leftEye || !rightEye) return null;
      const h = head.getPosition(), l = leftEye.getPosition(), r = rightEye.getPosition();
      const x = (l.x + r.x) * .5 - h.x;
      const y = (l.y + r.y) * .5 - h.y;
      const z = (l.z + r.z) * .5 - h.z;
      const length = Math.hypot(x, y, z) || 1;
      return [x / length, y / length, z / length];
    };
    // The bundled Ara preset's face points along local +Z. The game controller
    // moves forward along -Z, so rotate the visual root once to align them.
    const initialFacing = getFacingDirection();
    let forwardAxisCorrectionDegrees = 0;
    if (initialFacing) {
      const heading = Math.atan2(initialFacing[0], initialFacing[2]);
      forwardAxisCorrectionDegrees = (Math.PI - heading) * 180 / Math.PI;
      root.setLocalEulerAngles(0, forwardAxisCorrectionDegrees, 0);
    }

    const setFaceExpression = (name, weight = 1) => {
      const normalized = Math.max(0, Math.min(1, Number(weight) || 0));
      let applied = false;
      for (const morphInstance of morphInstances) {
        if (!(morphInstance.morph?.targets || []).some(target => target.name === name)) continue;
        morphInstance.setWeight(name, normalized);
        applied = true;
      }
      return applied;
    };

    const displayName=characterId==='ara-female'?'Ara 3D Female':characterId==='male-player'?'The Gangster':'Hero 01';
    setStatus(displayName+' ready · '+availableClipNames.length+' animation clips');
    return {
      root, asset, characterId, displayName, clipNames: availableClipNames, clipDurations, defaultClips, source, metadata,
      renderMeshCount: renderMeshInstances.length, skinnedMeshCount, visualGroundOffset, visualScale, rawVisualHeight,
      morphNames: Array.from(morphNames).sort(),
      setFaceExpression, getRigSnapshot, getRenderMeshSnapshot, getVisualBounds, getFootPositions, getLimbPositions, getSoleMarkerInfo, applyHipsWorldOffset, getFacingDirection, forwardAxisCorrectionDegrees, createInstance: createAnimatedInstance,
      setProceduralPose, applyLimbIK, getFootSoleNormal, getRagdollPose, getRagdollBones: ragdollBoneNodes, applyRagdollPose, applyBlendedRagdollPose, hasAnimation: name => availableClipNames.includes(name),
      proceduralPoseNames: [], semanticBoneCount: 0
    };
  } catch (error) {
    if (asset) {
      asset.unload?.();
      app.assets.remove(asset);
    }
    throw error;
  } finally {
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  }
}
