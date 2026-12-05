const CATEGORY = {
  shop:{label:'SHOP',symbol:'$',color:'#e5c27d'}, home:{label:'HOME',symbol:'⌂',color:'#9bc6e8'},
  office:{label:'OFFICE',symbol:'▦',color:'#8bc9b1'}, hotel:{label:'HOTEL',symbol:'H',color:'#e9a97d'},
  activity:{label:'ACTIVITY',symbol:'★',color:'#d9a7e8'}, barber:{label:'BARBER',symbol:'✂',color:'#e9a2b5'},
  restaurant:{label:'RESTAURANT',symbol:'♨',color:'#e6a56e'}, bank:{label:'BANK',symbol:'₦',color:'#9eb7e8'},
  hospital:{label:'HOSPITAL',symbol:'+',color:'#e58e9a'}, public:{label:'PUBLIC',symbol:'P',color:'#c7c5a2'},
  mechanic:{label:'MECHANIC',symbol:'⚙',color:'#a7c6d8'}, pharmacy:{label:'PHARMACY',symbol:'+',color:'#a4d5bd'},
  fuel:{label:'FUEL',symbol:'F',color:'#e4d07b'}, transport:{label:'TRANSPORT',symbol:'↗',color:'#9ac9d8'},
  service:{label:'SERVICE',symbol:'⚙',color:'#a7c6d8'}, landmark:{label:'LANDMARK',symbol:'◆',color:'#d8d9c4'}
};

export function mountWorldMapUI(root) {
  const overlay=document.createElement('section');
  overlay.id='world-map-overlay';
  overlay.className='world-map-overlay';
  overlay.hidden=true;
  overlay.innerHTML=`
    <header class="world-map-header"><div><small>NAIJA CITY · CITY ATLAS</small><h2>WORLD MAP</h2></div><button type="button" data-map-close aria-label="Close map">×</button></header>
    <div class="world-map-toolbar">
      <label>SEARCH CITY<input id="world-map-search" type="search" placeholder="Find a place or district…" autocomplete="off"></label>
      <div class="world-map-filters" role="group" aria-label="Filter map locations">
        <button data-map-filter="all" class="active">ALL</button><button data-map-filter="shop">SHOPS</button><button data-map-filter="home">HOMES</button><button data-map-filter="office">OFFICES</button><button data-map-filter="hotel">HOTELS</button><button data-map-filter="activity">ACTIVITIES</button><button data-map-filter="service">SERVICES</button><button data-map-filter="restaurant">FOOD</button><button data-map-filter="bank">BANKS</button><button data-map-filter="hospital">HEALTH</button><button data-map-filter="public">PUBLIC</button><button data-map-filter="mechanic">MECHANICS</button><button data-map-filter="fuel">FUEL</button><button data-map-filter="transport">TRANSPORT</button><button data-map-filter="barber">BARBERS</button><button data-map-filter="pharmacy">PHARMACY</button><button data-map-filter="landmark">LANDMARKS</button>
      </div>
    </div>
    <nav class="world-map-visits" aria-label="Quick visit districts">
      <span>VISIT DISTRICT</span>
      <button type="button" data-visit-district="yaba">YABA</button>
      <button type="button" data-visit-district="ikeja">IKEJA</button>
      <button type="button" data-visit-district="alimosho">ALIMOSHO</button>
      <button type="button" data-visit-district="lekki">LEKKI</button>
      <button type="button" data-visit-district="victoriaIsland">VI</button>
      <button type="button" data-visit-district="ekoAtlantic">EKO ATLANTIC</button>
      <button type="button" data-visit-district="ekiti">EKITI</button>
    </nav>
    <div class="world-map-layout">
      <div class="world-map-frame"><canvas id="city-world-map" width="1100" height="760" aria-label="Interactive Naija City map. Pan, zoom and select locations."></canvas>
        <div class="world-map-zoom"><button data-map-action="zoom-in" aria-label="Zoom in">+</button><button data-map-action="zoom-out" aria-label="Zoom out">−</button><button data-map-action="recenter" aria-label="Center on player">◎</button></div><span class="world-map-north">N ↑</span>
      </div>
      <aside class="world-map-info"><small id="world-map-district">CITY OVERVIEW</small><h3 id="world-map-place-title">Select a location</h3><p id="world-map-place-description">Choose a map symbol to inspect a destination.</p><div class="world-map-status" id="world-map-place-status">MAP LOCATION</div><button id="world-map-set-waypoint" disabled>SET GPS DESTINATION</button><div class="world-map-distance" id="world-map-distance">Your position is shown by the white arrow.</div><div class="world-map-legend"><b>MAP LEGEND</b><span><i class="legend-enterable"></i> Enterable building</span><span><i class="legend-exterior"></i> Exterior-only location</span><span><i class="legend-player"></i> Your position</span><span><i class="legend-waypoint"></i> GPS destination</span></div></aside>
    </div>
    <footer class="world-map-footer">WORLD ATLAS · TERRAIN / WATER / CONNECTED DISTRICT ROADS · NORTH UP <span>DRAG TO PAN · WHEEL TO ZOOM · LAGOS CORE INSET</span></footer>`;
  root.appendChild(overlay);

  const canvas=overlay.querySelector('#city-world-map'),ctx=canvas.getContext('2d');
  const search=overlay.querySelector('#world-map-search');
  let records=[],roads=[],player=[-6.1,.12,-40],heading=0,filter='all',query='',zoom=1,pan={x:0,y:0},selected=null,waypoint=null,drag=null;
  const bounds={minX:-6200,maxX:700,minZ:-2200,maxZ:3000},districts=[
    {name:'YABA',x:0,z:-5,rx:68,rz:155},
    {name:'IKEJA',x:0,z:320,rx:110,rz:150},
    {name:'ALIMOSHO',x:-3300,z:390,rx:2500,rz:2500},
    {name:'EKITI',x:-250,z:650,rx:96,rz:88},
    {name:'LEKKI',x:250,z:270,rx:92,rz:78},
    {name:'VICTORIA ISLAND',x:250,z:45,rx:90,rz:74},
    {name:'EKO ATLANTIC',x:500,z:45,rx:112,rz:78}
  ];
  function visible(){return records.filter(r=>(filter==='all'||r.category===filter)&&(!query||(r.name+' '+r.district+' '+r.category).toLowerCase().includes(query)));}
  function transform(){
    const w=canvas.width,h=canvas.height,m=42;
    const scale=Math.min((w-m*2)/(bounds.maxX-bounds.minX),(h-m*2)/(bounds.maxZ-bounds.minZ))*zoom;
    return {scale,left:(w-(bounds.maxX-bounds.minX)*scale)/2+pan.x,top:(h-(bounds.maxZ-bounds.minZ)*scale)/2+pan.y};
  }
  function point(x,z,t){return {x:t.left+(x-bounds.minX)*t.scale,y:t.top+(bounds.maxZ-z)*t.scale};}
  function updateInfo(){
    const name=overlay.querySelector('#world-map-place-title');if(!name)return;
    const noResults=!selected&&visible().length===0;
    name.textContent=selected?.name||(noResults?'No matching locations':'Select a location');
    overlay.querySelector('#world-map-district').textContent=selected?selected.district.toUpperCase()+' · '+selected.category.toUpperCase():'CITY OVERVIEW';
    overlay.querySelector('#world-map-place-description').textContent=selected?.description||(noResults?'No '+(query||filter)+' locations are registered in the current city build yet.':'Choose a map symbol to inspect a destination.');
    const status=overlay.querySelector('#world-map-place-status');status.textContent=selected?(selected.enterable?'ENTERABLE BUILDING':'EXTERIOR LOCATION'):'MAP LOCATION';status.classList.toggle('is-enterable',Boolean(selected?.enterable));
    overlay.querySelector('#world-map-set-waypoint').disabled=!selected;
    const distance=overlay.querySelector('#world-map-distance');
    if(selected){const d=Math.hypot(player[0]-selected.position[0],player[2]-selected.position[2]);distance.textContent='DISTANCE · '+(d>=1000?(d/1000).toFixed(2)+' km':Math.round(d)+' m');}
    else distance.textContent=waypoint?'GPS · '+waypoint.name:'Your position is shown by the white arrow.';
  }
  function draw(){
    if(overlay.hidden)return;
    const w=canvas.width,h=canvas.height,t=transform();
    ctx.clearRect(0,0,w,h);
    const background=ctx.createLinearGradient(0,0,w,h);
    background.addColorStop(0,'#162a25');background.addColorStop(.52,'#10211f');background.addColorStop(1,'#0d1a1c');
    ctx.fillStyle=background;ctx.fillRect(0,0,w,h);
    const xy=(x,z)=>point(x,z,t);
    const path=(points,stroke,width=1,fill=null)=>{
      if(!points.length)return;
      ctx.beginPath();const first=xy(points[0][0],points[0][1]);ctx.moveTo(first.x,first.y);
      for(let i=1;i<points.length;i++){const p=xy(points[i][0],points[i][1]);ctx.lineTo(p.x,p.y);}
      if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=Math.max(.65,width*t.scale);ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();}
    };
    const road=(points,width=16,major=false)=>{
      path(points,major?'rgba(8,18,18,.86)':'rgba(8,17,17,.62)',width+5);
      path(points,major?'rgba(200,184,142,.82)':'rgba(135,145,124,.67)',width+1.5);
      path(points,major?'rgba(77,91,80,.96)':'rgba(50,65,58,.96)',width);
      if(major){ctx.save();ctx.setLineDash([7,7]);path(points,'rgba(225,204,147,.72)',1.1);ctx.restore();}
    };
    const polygon=(points,fill,stroke=null)=>path(points,stroke,1.4,fill);

    ctx.strokeStyle='rgba(189,205,184,.045)';ctx.lineWidth=1;
    for(let x=0;x<w;x+=48){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
    for(let y=0;y<h;y+=48){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}

    // Lagoon edge and Atlantic water are represented as an irregular coastline.
    ctx.save();ctx.beginPath();let p=xy(118,-210);ctx.moveTo(p.x,p.y);
    p=xy(220,-164);ctx.bezierCurveTo(p.x-12,p.y-38,p.x+42,p.y-24,p.x,p.y);
    p=xy(380,-95);ctx.bezierCurveTo(p.x-72,p.y-38,p.x+15,p.y+12,p.x,p.y);
    p=xy(735,-118);ctx.bezierCurveTo(p.x-60,p.y-10,p.x+38,p.y+44,p.x,p.y);
    p=xy(735,-410);ctx.lineTo(p.x,p.y);p=xy(95,-410);ctx.lineTo(p.x,p.y);ctx.closePath();
    const water=ctx.createLinearGradient(0,h*.42,w,h);water.addColorStop(0,'rgba(23,83,91,.76)');water.addColorStop(1,'rgba(7,42,51,.94)');
    ctx.fillStyle=water;ctx.fill();ctx.strokeStyle='rgba(104,171,173,.36)';ctx.lineWidth=2;ctx.stroke();ctx.restore();

    const palettes={
      yaba:{fill:'rgba(155,132,93,.22)',edge:'rgba(214,177,121,.62)'},
      ikeja:{fill:'rgba(121,151,123,.18)',edge:'rgba(169,202,157,.60)'},
      alimosho:{fill:'rgba(118,157,111,.14)',edge:'rgba(172,194,143,.62)'},
      ekiti:{fill:'rgba(83,145,91,.28)',edge:'rgba(147,201,126,.70)'},
      lekki:{fill:'rgba(79,142,133,.25)',edge:'rgba(126,199,177,.67)'},
      victoriaIsland:{fill:'rgba(135,156,166,.22)',edge:'rgba(174,205,208,.70)'},
      ekoAtlantic:{fill:'rgba(119,151,168,.24)',edge:'rgba(180,214,223,.68)'}
    };
    for(const d of districts){
      const p=xy(d.x,d.z),key=d.name.toLowerCase().replaceAll(' ','');
      const style=palettes[key]||palettes.alimosho;
      ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(9,d.rx*t.scale),Math.max(9,d.rz*t.scale),0,0,Math.PI*2);
      ctx.fillStyle=style.fill;ctx.fill();ctx.lineWidth=1.6;ctx.strokeStyle=style.edge;ctx.stroke();
    }

    // Alimosho's true 5km tile, market corridors and denser residential street lattice.
    const alimosho=[[-5800,-2110],[-1050,-2110],[-820,-1860],[-800,2490],[-1100,2890],[-5480,2890],[-5800,2570]];
    polygon(alimosho,'rgba(113,158,104,.035)','rgba(181,207,151,.70)');
    for(let row=0;row<8;row++){const z=-1710+row*570;road([[-5660,z],[-5000,z-35],[-4310,z+28],[-3620,z-16],[-2940,z+44],[-2250,z-24],[-1560,z+20],[-940,z+5]],row%3===0?22:13,row%3===0);}
    for(let col=0;col<7;col++){const x=-5310+col*690;road([[x,-1950],[x-55,-1280],[x+36,-660],[x-28,0],[x+48,680],[x-42,1330],[x+10,2020],[x+75,2750]],col%2===0?15:10);}
    for(let i=0;i<18;i++){const x=-5450+(i%6)*760+(Math.floor(i/6)%2)*120,z=-1560+Math.floor(i/6)*1240;road([[x,z],[x+115,z+42],[x+245,z+28],[x+325,z+130]],6);}

    // Draw the real imported building placements from Stage 08P/08Q.
    // The map no longer invents substitute block footprints: each outline is
    // derived from the same model position, footprint size and yaw as the GLB.
    const footprintColours={
      home:'rgba(202,170,120,.62)',shop:'rgba(229,190,117,.72)',
      public:'rgba(145,183,187,.68)',office:'rgba(149,186,173,.68)',
      landmark:'rgba(207,207,184,.60)'
    };
    for(const record of records){
      if(!Array.isArray(record.position)||!Array.isArray(record.size)||record.size.length<3)continue;
      const width=Math.max(.7,Math.abs(Number(record.size[0])||0)*t.scale*.90);
      const depth=Math.max(.7,Math.abs(Number(record.size[2])||0)*t.scale*.90);
      if(width<.42&&depth<.42)continue;
      const center=xy(record.position[0],record.position[2]);
      if(center.x<-Math.max(width,16)||center.x>w+Math.max(width,16)||center.y<-Math.max(depth,16)||center.y>h+Math.max(depth,16))continue;
      const yaw=-(Number(record.rotationY)||0)*Math.PI/180;
      const zoomDetail=zoom>=2.2;
      ctx.save();
      ctx.translate(center.x,center.y);
      ctx.rotate(yaw);
      ctx.beginPath();
      ctx.rect(-width/2,-depth/2,width,depth);
      ctx.fillStyle=footprintColours[record.category]||footprintColours.landmark;
      ctx.fill();
      ctx.strokeStyle=zoomDetail?'rgba(244,234,201,.76)':'rgba(226,218,190,.34)';
      ctx.lineWidth=Math.max(.45,Math.min(1.35,t.scale*(zoomDetail?1.1:.62)));
      ctx.stroke();
      if(zoomDetail&&width>3.5&&depth>3.5){
        ctx.beginPath();
        ctx.moveTo(-width*.34,-depth*.22);
        ctx.lineTo(width*.34,-depth*.22);
        ctx.strokeStyle='rgba(246,239,211,.36)';
        ctx.lineWidth=Math.max(.45,.75*t.scale);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Alimosho neighbourhood labels are anchored to the authored resident
    // hubs used by the NPC roster, not arbitrarily scattered map decorations.
    const neighbourhoods=[
      {name:'KATANGOWA',x:-5360,z:-1560},
      {name:'OKE-ODO',x:-5028,z:-1260},
      {name:'IYANA-IPAJA',x:-4590,z:-890},
      {name:'IKOTUN',x:-4775,z:-1086},
      {name:'EGBEDA',x:-2140,z:-560},
      {name:'SHASHA',x:-3028,z:2070}
    ];
    for(const area of neighbourhoods){
      const point=xy(area.x,area.z);
      if(point.x<16||point.x>w-16||point.y<16||point.y>h-16)continue;
      ctx.save();
      ctx.font=zoom>=2.2?'700 11px Arial':'700 8px Arial';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='rgba(8,22,19,.72)';
      const labelWidth=ctx.measureText(area.name).width+10;
      ctx.fillRect(point.x-labelWidth/2,point.y-7,labelWidth,14);
      ctx.fillStyle='rgba(235,240,220,.88)';
      ctx.fillText(area.name,point.x,point.y);
      ctx.restore();
    }

    const alimoshoLabel=xy(-3300,390);
    ctx.fillStyle='rgba(232,239,218,.90)';ctx.font='700 15px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText('ALIMOSHO · 5KM DISTRICT',alimoshoLabel.x,alimoshoLabel.y-10);

    // Ekiti ridge contours and granite outcrops.
    const ek=xy(-250,650);
    for(let i=0;i<9;i++){ctx.beginPath();ctx.ellipse(ek.x,ek.y,(18+i*11)*t.scale,(22+i*9)*t.scale,-.35,0,Math.PI*2);ctx.strokeStyle='rgba(172,207,139,'+(.20-i*.012)+')';ctx.lineWidth=1.2;ctx.stroke();}
    for(let i=0;i<7;i++){const x=-330+i*24,z=560+(i%3)*58;polygon([[x,z],[x+12,z+18],[x+35,z+10],[x+27,z-8]],'rgba(151,158,132,.17)','rgba(185,190,165,.28)');}

    // Lekki gated-estate crescents, retention wetland fingers and access loops.
    road([[145,338],[188,317],[230,304],[280,288],[340,264],[395,247]],8);
    road([[178,216],[215,244],[259,254],[304,248],[350,222],[391,198]],7);
    for(let ring=0;ring<3;ring++){const c=xy(250,270);ctx.beginPath();ctx.ellipse(c.x,c.y,(44+ring*12)*t.scale,(35+ring*10)*t.scale,-.16,0,Math.PI*2);ctx.strokeStyle='rgba(180,207,171,.34)';ctx.lineWidth=Math.max(1,2.5*t.scale);ctx.stroke();}
    for(let i=0;i<5;i++){const x=180+i*42,z=302-i*13;const a=xy(x-12,z-20),b=xy(x+18,z-18);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.quadraticCurveTo(a.x+18*t.scale,a.y-18*t.scale,b.x,b.y);ctx.strokeStyle='rgba(75,157,151,.55)';ctx.lineWidth=Math.max(1,3*t.scale);ctx.stroke();}

    // Older irregular Yaba frontages, Ikeja's electronics plaza streets,
    // VI boulevard and the planned Eko Atlantic waterfront superblocks.
    road([[-70,-153],[-36,-110],[-4,-82],[30,-46],[66,-12],[78,38],[90,85],[84,142]],13,true);
    road([[-66,-96],[-20,-66],[22,-37],[64,-4]],7);road([[-60,35],[-18,16],[18,28],[57,57]],7);road([[-74,-30],[-46,-3],[-20,34],[-12,73]],6);
    road([[-100,244],[-62,278],[-30,316],[0,350],[44,385],[85,430],[113,468]],16,true);
    road([[-95,385],[-52,354],[-7,326],[44,294],[95,270]],10);road([[-105,280],[-62,311],[-22,344],[12,385],[58,424],[98,450]],7);
    road([[156,336],[193,305],[230,270],[267,236],[304,201],[345,169],[384,134]],13,true);
    road([[180,200],[215,222],[252,240],[294,240],[340,226],[383,203]],8);
    road([[158,45],[198,53],[237,62],[282,68],[331,68],[386,62],[438,48],[492,42]],18,true);
    road([[190,106],[222,81],[256,53],[293,18],[332,-15],[370,-45]],8);
    road([[398,116],[430,89],[462,61],[500,34],[540,12],[585,-6]],10,true);
    road([[508,90],[545,58],[585,22],[622,-15]],7);

    const blockSets=[
      {cx:0,cz:-5,cols:5,rows:7,dx:23,dz:37,jitter:8,fill:'rgba(193,158,112,.24)'},
      {cx:0,cz:320,cols:6,rows:6,dx:27,dz:34,jitter:6,fill:'rgba(167,185,155,.20)'},
      {cx:250,cz:45,cols:4,rows:4,dx:39,dz:31,jitter:5,fill:'rgba(190,210,210,.22)'},
      {cx:500,cz:45,cols:4,rows:3,dx:45,dz:32,jitter:5,fill:'rgba(191,216,223,.20)'},
      {cx:-250,cz:650,cols:3,rows:3,dx:46,dz:42,jitter:13,fill:'rgba(115,174,103,.24)'}
    ];
    for(const set of blockSets)for(let row=0;row<set.rows;row++)for(let col=0;col<set.cols;col++){
      const seed=(row*17+col*31+Math.round(set.cx*3)+Math.round(set.cz))||1;
      const jx=((Math.abs(seed*13)%11)-5)*set.jitter*.1,jz=((Math.abs(seed*7)%13)-6)*set.jitter*.1;
      const x=set.cx+(col-(set.cols-1)/2)*set.dx+jx,z=set.cz+(row-(set.rows-1)/2)*set.dz+jz;
      const bw=set.dx*(.52+((seed%4)*.055)),bd=set.dz*(.48+((seed%3)*.07));
      polygon([[x-bw/2,z-bd/2],[x+bw/2,z-bd/2+2],[x+bw/2-2,z+bd/2],[x-bw/2+1,z+bd/2-2]],set.fill,'rgba(205,207,183,.22)');
    }

    road([[-820,390],[-650,370],[-475,345],[-290,325],[-105,320],[0,320]],15,true);
    road([[-105,320],[-72,253],[-40,175],[-9,90],[0,-5],[86,-15],[164,26],[250,45],[382,45],[500,45]],12,true);

    // Draw reviewed Alimosho road-centrelines from the same collider metadata
    // used by the playable road mesh, rather than a decorative placeholder.
    for(const segment of roads){
      const center=segment.position||[0,0,0],half=segment.halfExtents||[10,0,100];
      const yaw=(Number(segment.rotationY)||0)*Math.PI/180;
      const dx=Math.sin(yaw)*Number(half[2]||0),dz=Math.cos(yaw)*Number(half[2]||0);
      const roadWidth=Math.max(3,Number(half[0]||10)*2);
      road([[center[0]-dx,center[2]-dz],[center[0]+dx,center[2]+dz]],roadWidth,false);
    }

    // Core inset makes the compact Lagos districts readable without lying
    // about the actual 5km Alimosho footprint in the main atlas.
    const inset={x:w-326,y:18,width:306,height:230};
    ctx.save();ctx.fillStyle='rgba(7,19,19,.94)';ctx.strokeStyle='rgba(190,210,186,.54)';ctx.lineWidth=2;
    ctx.beginPath();ctx.roundRect(inset.x,inset.y,inset.width,inset.height,12);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.roundRect(inset.x+5,inset.y+5,inset.width-10,inset.height-10,9);ctx.clip();
    ctx.fillStyle='rgba(25,45,39,.98)';ctx.fillRect(inset.x+5,inset.y+5,inset.width-10,inset.height-10);
    ctx.fillStyle='rgba(220,231,211,.92)';ctx.font='700 11px Arial';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillText('LAGOS CORE · DISTRICT DETAIL',inset.x+14,inset.y+12);
    const coreScale=.205,corePoint=(x,z)=>({x:inset.x+inset.width/2+(x+140)*coreScale,y:inset.y+inset.height/2-(z-430)*coreScale+7});
    const coreRoad=(points,width=3)=>{ctx.beginPath();const p=corePoint(points[0][0],points[0][1]);ctx.moveTo(p.x,p.y);for(let i=1;i<points.length;i++){const q=corePoint(points[i][0],points[i][1]);ctx.lineTo(q.x,q.y);}ctx.strokeStyle='rgba(189,176,136,.82)';ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();};
    ctx.beginPath();let q=corePoint(138,240);ctx.moveTo(q.x,q.y);q=corePoint(730,210);ctx.bezierCurveTo(q.x-30,q.y-25,q.x+40,q.y+15,q.x,q.y);q=corePoint(730,-5);ctx.lineTo(q.x,q.y);q=corePoint(140,-5);ctx.lineTo(q.x,q.y);ctx.closePath();ctx.fillStyle='rgba(20,91,102,.78)';ctx.fill();
    const coreDistricts=[
      {name:'YABA',x:0,z:-5,rx:64,rz:145,color:'rgba(189,147,99,.37)'},
      {name:'IKEJA',x:0,z:320,rx:105,rz:142,color:'rgba(159,185,148,.30)'},
      {name:'LEKKI',x:250,z:270,rx:92,rz:78,color:'rgba(99,164,149,.36)'},
      {name:'VI',x:250,z:45,rx:88,rz:70,color:'rgba(165,194,198,.32)'},
      {name:'EKO ATLANTIC',x:500,z:45,rx:110,rz:75,color:'rgba(158,194,210,.34)'},
      {name:'EKITI',x:-250,z:650,rx:92,rz:88,color:'rgba(115,175,104,.34)'}
    ];
    for(const d of coreDistricts){const p=corePoint(d.x,d.z);ctx.beginPath();ctx.ellipse(p.x,p.y,d.rx*coreScale,d.rz*coreScale,0,0,Math.PI*2);ctx.fillStyle=d.color;ctx.fill();ctx.strokeStyle='rgba(216,226,205,.55)';ctx.lineWidth=1;ctx.stroke();}
    coreRoad([[-86,320],[-50,272],[-20,200],[0,125],[0,-5],[75,-3],[160,20],[250,45],[382,45],[500,45]]);
    coreRoad([[-85,372],[-40,340],[0,320],[44,285],[90,262]]);
    coreRoad([[150,340],[210,302],[260,250],[315,210],[365,176]]);
    coreRoad([[160,45],[215,52],[270,63],[330,65],[390,51],[455,45],[530,42]]);
    coreRoad([[-320,650],[-270,670],[-220,640],[-180,655]]);
    ctx.fillStyle='rgba(235,239,224,.88)';ctx.font='700 8px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const d of coreDistricts){const p=corePoint(d.x,d.z);ctx.fillText(d.name,p.x,p.y);}
    ctx.restore();

    // A live scale bar makes the city overview and 5km Alimosho tile legible
    // at every zoom level.
    const scaleMetres=500,scalePixels=scaleMetres*t.scale;
    ctx.save();
    ctx.fillStyle='rgba(5,15,16,.78)';
    ctx.fillRect(18,h-42,Math.max(112,scalePixels+24),26);
    ctx.strokeStyle='rgba(237,225,191,.88)';ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(28,h-25);ctx.lineTo(28+scalePixels,h-25);ctx.moveTo(28,h-30);ctx.lineTo(28,h-20);ctx.moveTo(28+scalePixels,h-30);ctx.lineTo(28+scalePixels,h-20);ctx.stroke();
    ctx.fillStyle='rgba(243,239,222,.92)';ctx.font='700 10px Arial';ctx.textAlign='left';ctx.textBaseline='bottom';
    ctx.fillText('500 m',30+scalePixels,h-29);
    ctx.restore();

    if(waypoint){const a=xy(player[0],player[2]),b=xy(waypoint.position[0],waypoint.position[2]);ctx.setLineDash([9,8]);ctx.strokeStyle='#ffc76d';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);}
    const shown=visible(),clusters=new Map();
    for(const item of shown){const p=xy(item.position[0],item.position[2]);if(p.x<8||p.x>w-8||p.y<8||p.y>h-8)continue;const key=Math.floor(p.x/30)+':'+Math.floor(p.y/30);if(!clusters.has(key))clusters.set(key,[]);clusters.get(key).push({item,p});}
    for(const group of clusters.values()){
      if(group.length>1){const cx=group.reduce((n,v)=>n+v.p.x,0)/group.length,cy=group.reduce((n,v)=>n+v.p.y,0)/group.length,r=Math.min(23,13+Math.log2(group.length)*2);ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fillStyle='#172820';ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle='#e5c27d';ctx.stroke();ctx.fillStyle='#f2e4c6';ctx.font='700 11px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(group.length),cx,cy);continue;}
      const {item,p}=group[0],meta=CATEGORY[item.category]||CATEGORY.landmark,r=selected?.id===item.id?12:8;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=meta.color;ctx.fill();ctx.lineWidth=item.enterable?3:1.5;ctx.strokeStyle=item.enterable?'#eaffef':'#18231e';ctx.stroke();ctx.fillStyle='#13201b';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(meta.symbol,p.x,p.y+.5);if(selected?.id===item.id){ctx.beginPath();ctx.arc(p.x,p.y,16,0,Math.PI*2);ctx.strokeStyle='#fff0b8';ctx.lineWidth=2;ctx.stroke();}
    }
    const pp=xy(player[0],player[2]);ctx.save();ctx.translate(pp.x,pp.y);ctx.rotate(heading);ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(9,10);ctx.lineTo(0,6);ctx.lineTo(-9,10);ctx.closePath();ctx.fillStyle='#f7f6ed';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#18231e';ctx.stroke();ctx.restore();
    if(waypoint){const p=xy(waypoint.position[0],waypoint.position[2]);ctx.beginPath();ctx.arc(p.x,p.y,13,0,Math.PI*2);ctx.strokeStyle='#ffc76d';ctx.lineWidth=3;ctx.stroke();}
    updateInfo();
  }
  function open(){overlay.hidden=false;window.__NAIJA_RPG_PAUSED__=true;draw();}
  function close(){overlay.hidden=true;window.__NAIJA_RPG_PAUSED__=false;}
  function setData(next){records=Array.isArray(next)?next:[];draw();return records.length;}
  function setRoads(next){roads=Array.isArray(next)?next:[];draw();return roads.length;}
  function setPlayerPosition(next,nextHeading=heading){if(Array.isArray(next)&&next.length>=3)player=next.slice(0,3);if(Number.isFinite(nextHeading))heading=nextHeading;draw();}
  function setWaypoint(){if(!selected)return;waypoint=selected;window.__NAIJA_SET_WAYPOINT__?.(selected);updateInfo();draw();window.__NAIJA_RPG_UI__?.showToast?.('GPS DESTINATION · '+selected.name.toUpperCase());}
  overlay.addEventListener('click',e=>{
    const visit=e.target.closest('[data-visit-district]');
    if(visit){
      const key=visit.dataset.visitDistrict;
      const accepted=window.__NAIJA_GAME__?.visitDistrict?.(key);
      if(accepted){close();return;}
      window.__NAIJA_RPG_UI__?.showToast?.('DISTRICT VISIT NOT AVAILABLE');
      return;
    }
    if(e.target.closest('[data-map-close]')){close();return;}
    const f=e.target.closest('[data-map-filter]');if(f){filter=f.dataset.mapFilter;overlay.querySelectorAll('[data-map-filter]').forEach(b=>b.classList.toggle('active',b===f));draw();return;}
    const act=e.target.closest('[data-map-action]');if(act){if(act.dataset.mapAction==='zoom-in')zoom=Math.min(10,zoom*1.25);if(act.dataset.mapAction==='zoom-out')zoom=Math.max(.65,zoom/1.25);if(act.dataset.mapAction==='recenter'){zoom=1;pan={x:0,y:0};}draw();return;}
    if(e.target.closest('#world-map-set-waypoint'))setWaypoint();
  });
  search.addEventListener('input',()=>{query=search.value.trim().toLowerCase();selected=null;draw();});
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,px:pan.x,py:pan.y,moved:false};canvas.setPointerCapture?.(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;if(drag.moved){pan.x=drag.px+dx*1.5;pan.y=drag.py+dy*1.5;draw();}});
  canvas.addEventListener('pointerup',e=>{if(!drag)return;if(!drag.moved){const r=canvas.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*canvas.width,py=(e.clientY-r.top)/r.height*canvas.height,t=transform(),groups=new Map();for(const item of visible()){const p=point(item.position[0],item.position[2],t);if(p.x<8||p.x>canvas.width-8||p.y<8||p.y>canvas.height-8)continue;const key=Math.floor(p.x/30)+':'+Math.floor(p.y/30);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({item,p});}const hits=[...groups.values()].map(group=>({group,x:group.reduce((n,v)=>n+v.p.x,0)/group.length,y:group.reduce((n,v)=>n+v.p.y,0)/group.length})).sort((a,b)=>Math.hypot(a.x-px,a.y-py)-Math.hypot(b.x-px,b.y-py));const hit=hits[0];if(hit&&Math.hypot(hit.x-px,hit.y-py)<26){if(hit.group.length>1){const factor=1.8;zoom=Math.min(10,zoom*factor);pan.x=canvas.width/2-(hit.x-canvas.width/2)*factor;pan.y=canvas.height/2-(hit.y-canvas.height/2)*factor;selected=null;}else selected=hit.group[0].item;}else selected=null;draw();}drag=null;});
  canvas.addEventListener('pointercancel',()=>{drag=null;});
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.max(.65,Math.min(4,zoom*(e.deltaY<0?1.12:.89)));draw();},{passive:false});
  return {open,close,setData,setRoads,setPlayerPosition,setWaypoint,getState:()=>({count:records.length,visible:visible().length,buildingFootprints:records.filter(record=>Array.isArray(record.size)).length,roadSegments:roads.length,filter,zoom,heading,selected:selected?.id||null,waypoint:waypoint?.id||null})};
}
