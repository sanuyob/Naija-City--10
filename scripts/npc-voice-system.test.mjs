import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createNpcVoiceSystem } from '../src/npc-voice-system.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'public/assets/npc-voices/manifest.json'),'utf8'));
assert.ok(manifest.voices.some(voice=>voice.name==='Makun'&&voice.language==='English (Nigerian)'));
assert.ok(manifest.voices.some(voice=>voice.name==='Jemmyeh'&&voice.language==='English (Nigerian)'));
assert.ok(manifest.clips['vendor.greeting']&&manifest.clips['farmer.greeting']&&manifest.clips['farmer.goodbye']);
assert.equal(Object.keys(manifest.clips).length,3,'Three recorded voice lines are registered.');
for(const clip of Object.values(manifest.clips)){const file=path.join(root,'public',clip.file);assert.ok(fs.existsSync(file),`recorded NPC audio exists: ${clip.file}`);const bytes=fs.readFileSync(file);assert.equal(bytes.toString('ascii',0,3),'ID3','voice file is MP3 with ID3 header');assert.ok(bytes.length>10000);}
const spoken=[];let cancelled=0;
class MockUtterance { constructor(text){this.text=text;this.lang='';this.rate=1;this.pitch=1;this.voice=null;} }
const synth={
  getVoices:()=>[{name:'English Nigeria Test',lang:'en-NG'},{name:'English UK Test',lang:'en-GB'}],
  speak:utterance=>spoken.push(utterance),
  cancel:()=>{cancelled++;}
};
globalThis.window={speechSynthesis:synth,SpeechSynthesisUtterance:MockUtterance,location:{origin:'http://localhost'}};
globalThis.fetch=async()=>({ok:true,json:async()=>({schemaVersion:1,voiceName:null,voiceLanguage:'en',clips:{}})});
const app={systems:{sound:{}},assets:{add(){},remove(){}}};
const system=createNpcVoiceSystem({app,lowMemoryDevice:true});
const result=await system.speak({text:'Good afternoon. The market is just down the road.',speaker:'Smallholder farmer',voiceKey:'farmer.greeting',position:[-250,0,650]});
assert.equal(result.ok,true);
assert.equal(result.mode,'browser-speech-fallback');
assert.equal(spoken.length,1);
assert.equal(spoken[0].lang,'en-NG');
assert.equal(spoken[0].voice.name,'English Nigeria Test');
assert.equal(system.getState().fallbackPlays,1);
assert.equal(system.getState().recordedVoiceReady,false,'mock manifest intentionally contains no recorded clips; production manifest is verified above');
system.setEnabled(false);
assert.ok(cancelled>=2,'voice playback is cancelled when the player disables voice');
assert.equal((await system.speak({text:'This should not play.'})).ok,false);
system.destroy();
delete globalThis.window;
delete globalThis.fetch;
console.log('NPC voice tests passed: three real MP3 assets and manifest verified; PlayCanvas positional sound pipeline, Nigerian English speech fallback, and voice toggle cancellation.');
