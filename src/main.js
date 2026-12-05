import './style.css';

// Keep the HTML entry lean: the HUD and scene inventory are separate cached
// chunks. Both are mounted before the 3D simulation starts.
const uiReady = Promise.all([
  import('./rpg-ui.js'),
  import('./asset-inventory.js')
]).then(([rpg, inventory]) => {
  window.__NAIJA_RPG_UI__ = rpg.mountRPGInterface();
  window.__NAIJA_ASSET_INVENTORY__ = inventory.mountAssetInventory();
});
const statusLabel=document.getElementById('status')||document.createElement('div');
const assetStatusLabel=document.getElementById('asset-status');
// Start the required male player download before importing the game engine.
// The character loader reuses this cached response instead of issuing a second request.
const malePlayerBundle='assets/hero/NaijaCity_Male_Player_CasualWalker_v1.glb';
const malePlayerUrl=new URL(malePlayerBundle,new URL(import.meta.env.BASE_URL||'/',window.location.origin));
window.__NAIJA_MALE_PRELOAD__={url:malePlayerBundle,promise:fetch(malePlayerUrl,{cache:'force-cache'}).then(async response=>{
  if(!response.ok)throw new Error('Male player bundle HTTP '+response.status);
  return {buffer:await response.arrayBuffer(),transferBytes:Number(response.headers.get('content-length'))||0,contentEncoding:String(response.headers.get('content-encoding')||'').toLowerCase()};
}).catch(error=>{console.warn('Early male player download failed; the character loader will retry.',error);return null;})};
async function start(){
  await uiReady;
  // These controls are created by mountRPGInterface(), so query them only
  // after its lazy-loaded chunk has mounted the HUD into #rpg-interface.
  const perfToggle=document.getElementById('perf-toggle');
  const perfPanel=document.getElementById('perf-panel');
  const assetStatusLabel=document.getElementById('asset-status');
  statusLabel.textContent='Loading the city simulation…';
  const {startGame}=await import('./game.js');
  await startGame({statusLabel,perfToggle,perfPanel,assetStatusLabel});
}
start().catch(error=>{console.error('Naija City failed to start:',error);statusLabel.textContent='Could not start the 3D scene: '+error.message;assetStatusLabel.textContent='Environment startup failed — see browser diagnostics.';assetStatusLabel.dataset.state='error';});