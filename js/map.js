// Runlog · Lettore tile, rete stradale e editor del percorso
'use strict';
// Minimal Mapbox Vector Tile reader for the map layers rendered below.
function unpackFields(bytes){
  let i=0;const out={};
  function number(){let n=0,shift=0;while(i<bytes.length&&shift<70){const b=bytes[i++];n+=(b&127)*2**shift;if(b<128)return n;shift+=7}throw Error('Tile incompleta')}
  while(i<bytes.length){const tag=number(),wire=tag%8,key=Math.floor(tag/8);let value;
    if(wire===0)value=number();else if(wire===2){const len=number();value=bytes.subarray(i,i+len);i+=len}else if(wire===1||wire===5){i+=wire===1?8:4;continue}else throw Error('Tile illeggibile');
    (out[key]??=[]).push(value);
  }return out;
}
function packed(bytes){const values=[];let n=0,shift=0;for(const b of bytes||[]){n+=(b&127)*2**shift;if(b<128){values.push(n);n=0;shift=0}else shift+=7}return values}
const tileCache=new Map(),decoder=new TextDecoder();let tileSource;
function parseTile(bytes){
  const data=[],order=['landcover','landuse','park','water','waterway','building','transportation','transportation_name','place'];
  for(const raw of unpackFields(bytes)[3]||[]){const l=unpackFields(raw),name=decoder.decode(l[1][0]);if(!order.includes(name))continue;
    const keys=(l[3]||[]).map(k=>decoder.decode(k)),vals=(l[4]||[]).map(v=>{const f=unpackFields(v);return f[1]?decoder.decode(f[1][0]):''});
    for(const ft of l[2]||[]){const f=unpackFields(ft),tags=packed(f[2]?.[0]),attr={};for(let j=0;j<tags.length;j+=2)attr[keys[tags[j]]]=vals[tags[j+1]];
      const geom=packed(f[4]?.[0]),paths=[];let x=0,y=0,p;for(let i=0;i<geom.length;){let cmd=geom[i++],op=cmd%8,count=Math.floor(cmd/8);if(op===7)continue;if(op!==1&&op!==2)break;
        while(count--&&i+1<geom.length){let a=geom[i++],b=geom[i++];x+=(a>>1)^-(a&1);y+=(b>>1)^-(b&1);if(op===1){p=[];paths.push(p)}if(p)p.push([x,y])}}
      data.push({name,kind:attr.class,label:attr.name,paths,extent:l[5]?.[0]||4096});
    }
  }return data.sort((a,b)=>order.indexOf(a.name)-order.indexOf(b.name));
}
function getStreetTile(z,x,y){
  const key=[z,x,y].join('/');if(tileCache.has(key))return tileCache.get(key);
  const job=(async()=>{let bytes;if(localStreetTiles[key])bytes=Uint8Array.from(atob(localStreetTiles[key]),c=>c.charCodeAt(0));else{
    tileSource??=fetch('https://tiles.openfreemap.org/planet',{signal:AbortSignal.timeout(12000)}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(s=>s.tiles[0]).catch(e=>{tileSource=null;throw e});
    const url=(await tileSource).replace('{z}',z).replace('{x}',x).replace('{y}',y);const r=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error();bytes=new Uint8Array(await r.arrayBuffer())}
    return parseTile(bytes)})().catch(e=>{tileCache.delete(key);throw e});
  if(tileCache.size>100)tileCache.delete(tileCache.keys().next().value);tileCache.set(key,job);return job;
}
function paintStreetTile(canvas,features,size){
  const ratio=Math.min(2,window.devicePixelRatio||1,2048/size);canvas.width=canvas.height=Math.round(size*ratio);const c=canvas.getContext('2d');c.scale(canvas.width/size,canvas.height/size);c.fillStyle='#344344';c.fillRect(0,0,size,size);c.lineJoin='round';c.lineCap='round';const labels=[];
  for(const f of features){const scale=size/f.extent,road=f.name==='transportation',water=f.name==='waterway';
    if(f.name==='place'||f.name==='transportation_name'){if(f.label)labels.push(f);continue}
    let color=({water:'#294654',landcover:'#374e46',park:'#385749',landuse:'#3c4948',building:'#485454'})[f.name];
    if(road||water){const major=['primary','secondary','tertiary','trunk','motorway'].includes(f.kind);c.lineWidth=water?1.5:major?3.4:f.kind==='path'?1:2;c.strokeStyle=water?'#46728a':major?'#aab3a0':f.kind==='path'?'#889789':'#758180'}else c.fillStyle=color;
    c.beginPath();for(const p of f.paths){p.forEach(([x,y],j)=>j?c.lineTo(x*scale,y*scale):c.moveTo(x*scale,y*scale));if(!road&&!water)c.closePath()}if(road||water)c.stroke();else c.fill('evenodd');
  }
  const used=[];for(const f of labels.sort((a,b)=>(b.name==='place')-(a.name==='place'))){const p=f.paths[0];if(!p?.length)continue;const s=size/f.extent;let mid=p[Math.floor((p.length-1)/2)],x=mid[0]*s,y=mid[1]*s;if(p.length===2){x=(x+p[1][0]*s)/2;y=(y+p[1][1]*s)/2}c.font=(f.name==='place'?'bold 13':'11')+'px system-ui';const half=c.measureText(f.label).width/2;if(x-half<1||x+half>size||y<9||y>size-8||used.some(t=>Math.abs(t[0]-x)<t[2]+half+8&&Math.abs(t[1]-y)<19))continue;
    used.push([x,y,half]);c.textAlign='center';c.lineWidth=3;c.strokeStyle='#324041';c.strokeText(f.label,x,y);c.fillStyle='#e3e9da';c.fillText(f.label,x,y)}
}
function distanceKm(a,b){const rad=Math.PI/180,v=Math.sin((b[0]-a[0])*rad/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin((b[1]-a[1])*rad/2)**2;return 12742*Math.asin(Math.sqrt(Math.min(1,v)))}
const roadNetwork={loaded:new Set(),nodes:new Map(),edges:[],buckets:new Map()};
function mercatorMeters(p){return [p[1]*111319.490793,Math.log(Math.tan(Math.PI/4+p[0]*Math.PI/360))*6378137]}
function meterLatLng(p){return [(2*Math.atan(Math.exp(p[1]/6378137))-Math.PI/2)*180/Math.PI,p[0]/111319.490793]}
function roadNode(point){const key=Math.round(point[0])+'/'+Math.round(point[1]);let n=roadNetwork.nodes.get(key);if(!n){n={key,p:point,links:new Map()};roadNetwork.nodes.set(key,n)}return n}
function connectRoad(a,b){if(a===b)return;const w=Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);a.links.set(b.key,w);b.links.set(a.key,w)}
function addRoadTile(features,z,x,y){
  const n=2**z,decoded=[];
  for(const f of features){if(f.name!=='transportation'||['motorway','trunk','rail','transit','aerialway','ferry'].includes(f.kind))continue;
    for(const path of f.paths){let prev;
      for(const [px,py] of path){const wx=(x+px/f.extent)/n,wy=(y+py/f.extent)/n;
        const p=[(wx-.5)*40075016.68557849,(.5-wy)*40075016.68557849],node=roadNode(p);
        if(prev&&prev!==node){connectRoad(prev,node);const edge={a:prev,b:node};roadNetwork.edges.push(edge);decoded.push(edge)}prev=node;
      }
    }
  }
  // Vector tiles share road vertices. Join tiny rounding differences at tile boundaries.
  for(const edge of decoded)for(const node of [edge.a,edge.b]){
    const gx=Math.floor(node.p[0]/3),gy=Math.floor(node.p[1]/3);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const other of roadNetwork.buckets.get((gx+dx)+'/'+(gy+dy))||[]){if(Math.hypot(node.p[0]-other.p[0],node.p[1]-other.p[1])<1.5)connectRoad(node,other)}
    const k=gx+'/'+gy;if(!roadNetwork.buckets.has(k))roadNetwork.buckets.set(k,new Set());roadNetwork.buckets.get(k).add(node);
  }
}
function joinRoadJunctions(){
  if(roadNetwork.joinedCount===roadNetwork.edges.length)return;
  const cells=new Map(),size=40;
  for(const edge of roadNetwork.edges){const a=edge.a.p,b=edge.b.p;
    for(let x=Math.floor((Math.min(a[0],b[0])-4)/size);x<=Math.floor((Math.max(a[0],b[0])+4)/size);x++)for(let y=Math.floor((Math.min(a[1],b[1])-4)/size);y<=Math.floor((Math.max(a[1],b[1])+4)/size);y++){
      const key=x+'/'+y;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(edge);
    }
  }
  for(const node of roadNetwork.nodes.values()){
    for(const e of cells.get(Math.floor(node.p[0]/size)+'/'+Math.floor(node.p[1]/size))||[]){
      if(node===e.a||node===e.b)continue;const a=e.a.p,b=e.b.p,dx=b[0]-a[0],dy=b[1]-a[1],u=((node.p[0]-a[0])*dx+(node.p[1]-a[1])*dy)/(dx*dx+dy*dy);
      if(u<=0||u>=1)continue;
      if(Math.hypot(node.p[0]-a[0]-u*dx,node.p[1]-a[1]-u*dy)<3){connectRoad(node,e.a);connectRoad(node,e.b)}
    }
  }
  roadNetwork.joinedCount=roadNetwork.edges.length;
}
async function loadRoads(points){
  const n=16384,xy=points.map(([lat,lon])=>[(lon+180)/360*n,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n]);
  const left=Math.floor(Math.min(...xy.map(p=>p[0])))-1,right=Math.floor(Math.max(...xy.map(p=>p[0])))+1,top=Math.floor(Math.min(...xy.map(p=>p[1])))-1,bottom=Math.floor(Math.max(...xy.map(p=>p[1])))+1;
  if((right-left+1)*(bottom-top+1)>25)throw Error('Aggiungi punti intermedi più vicini, entro circa 3 km.');
  let keys=[];for(let x=left;x<=right;x++)for(let y=top;y<=bottom;y++)keys.push([x,y]);
  if(xy.every(([x,y])=>localStreetTiles['14/'+Math.floor(x)+'/'+Math.floor(y)]))keys=Object.keys(localStreetTiles).map(k=>k.split('/').slice(1).map(Number));
  let success=0;
  await Promise.all(keys.map(async([x,y])=>{const k=x+'/'+y;if(roadNetwork.loaded.has(k)){success++;return}try{const data=await getStreetTile(14,x,y);addRoadTile(data,14,x,y);roadNetwork.loaded.add(k);success++}catch{}}));
  if(!success)throw Error('Strade non disponibili. Connettiti a Internet e riprova.');joinRoadJunctions();
}
function nearestRoad(point){
  const p=mercatorMeters(point);let best=null;
  for(const e of roadNetwork.edges){const a=e.a.p,b=e.b.p,dx=b[0]-a[0],dy=b[1]-a[1],fraction=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy))),q=[a[0]+fraction*dx,a[1]+fraction*dy],meters=Math.hypot(q[0]-p[0],q[1]-p[1])*Math.cos(point[0]*Math.PI/180);
    if(!best||meters<best.meters)best={edge:e,p:q,meters};
  }
  if(!best||best.meters>55)throw Error('Tocca più vicino a una strada o a un sentiero mappato (entro 55 m).');return best;
}
async function routeRoads(start,end){
  await loadRoads(start?[start,end]:[end]);const dest=nearestRoad(end);if(!start)return [meterLatLng(dest.p)];const source=nearestRoad(start);
  if(source.edge===dest.edge)return [meterLatLng(source.p),meterLatLng(dest.p)];
  const costs=new Map(),previous=new Map(),heap=[];
  function push(key,cost){let i=heap.length;heap.push({key,cost});while(i){const parent=(i-1)>>1;if(heap[parent].cost<=cost)break;heap[i]=heap[parent];i=parent}heap[i]={key,cost}}
  function pop(){const first=heap[0],tail=heap.pop();if(heap.length){let i=0;while(2*i+1<heap.length){let j=2*i+1;if(j+1<heap.length&&heap[j+1].cost<heap[j].cost)j++;if(heap[j].cost>=tail.cost)break;heap[i]=heap[j];i=j}heap[i]=tail}return first}
  for(const node of [source.edge.a,source.edge.b]){const cost=Math.hypot(node.p[0]-source.p[0],node.p[1]-source.p[1]);costs.set(node.key,cost);push(node.key,cost)}
  let finish,best=Infinity;
  while(heap.length){const item=pop();if(item.cost!==costs.get(item.key))continue;if(item.cost>best)break;
    const node=roadNetwork.nodes.get(item.key);
    if(node===dest.edge.a||node===dest.edge.b){const total=item.cost+Math.hypot(node.p[0]-dest.p[0],node.p[1]-dest.p[1]);if(total<best){best=total;finish=node.key}}
    for(const [key,weight] of node.links){const cost=item.cost+weight;if(cost<(costs.get(key)??Infinity)){costs.set(key,cost);previous.set(key,item.key);push(key,cost)}}
  }
  if(!finish)throw Error('Queste strade non risultano collegate. Aggiungi un punto intermedio vicino all’incrocio.');
  const path=[meterLatLng(dest.p)];let key=finish;while(key){path.push(meterLatLng(roadNetwork.nodes.get(key).p));key=previous.get(key)}path.push(meterLatLng(source.p));return path.reverse();
}
// Self-contained Web Mercator route editor. Tile images are the only network dependency.
function mountMap(element, points = [], editable = false, onChange = () => {}, options = {}) {
  if (!document.getElementById('run-map-style')) {
    const style = document.createElement('style');
    style.id = 'run-map-style';
    style.textContent = `
    .run-map{position:relative;isolation:isolate;height:clamp(200px,38vw,370px);max-height:100%;overflow:hidden;background:#253239;color:#fff;border-radius:16px;text-align:left;font:12px/1.4 system-ui,sans-serif}
    .run-map.edit{height:clamp(310px,48vw,450px)}
    .run-map .map-pane{position:absolute;inset:0;overflow:hidden;background-color:#273539;background-image:linear-gradient(0deg,#42505455 1px,transparent 1px),linear-gradient(90deg,#42505455 1px,transparent 1px);background-size:32px 32px}
    .run-map.edit .map-pane{touch-action:none;cursor:crosshair}
    .run-map .map-tiles,.run-map .map-line{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;pointer-events:none}
    .run-map .map-tiles img{position:absolute;width:256px;height:256px;max-width:none;display:block;margin:0;padding:0;border:0;border-radius:0;filter:grayscale(.86) invert(.91) hue-rotate(158deg) brightness(1.35) contrast(.75)}
    .run-map .map-bar{display:flex;gap:4px;position:absolute;z-index:2;left:10px;top:10px;flex-wrap:wrap;max-width:calc(100% - 20px)}
    .run-map button{height:37px;min-width:37px;padding:0 9px;margin:0;border:1px solid #717d7d;background:#172126f2;color:white;border-radius:8px;font:bold 13px/1 system-ui;cursor:pointer}
    .run-map button:disabled{opacity:.45;cursor:default}
    .run-map small,.run-map .map-note{position:absolute;background:#131d20e8;color:#ecf1ed;padding:3px 6px;font:10px/1.3 system-ui,sans-serif}
    .run-map small{right:0;bottom:0}.run-map small a{color:inherit}.run-map .map-note{left:7px;bottom:23px;border-radius:4px;max-width:calc(100% - 14px)}
    `;
    document.head.append(style);
  }
  element.replaceChildren();
  let busy=false;const history=[];let breaks=options.breaks||[];
  let path = points.map(([lat, lon]) => [lat, lon]);
  const map = document.createElement('div');
  map.className = 'run-map' + (editable ? ' edit' : '');
  map.innerHTML = '<div class="map-pane"><div class="map-tiles"></div><svg class="map-line" aria-hidden="true"></svg></div><div class="map-bar"></div><span class="map-note" aria-live="polite"></span><small><a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org" target="_blank" rel="noopener">OpenMapTiles</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a></small>';
  element.append(map);
  const pane = map.querySelector('.map-pane'), tiles = map.querySelector('.map-tiles');
  const overlay = map.querySelector('svg'), bar = map.querySelector('.map-bar'), note = map.querySelector('.map-note');
  const limit = (n, a, b) => Math.min(b, Math.max(a, n));
  const proj = ([lat, lon]) => {
    const rad = limit(lat,-85.0511287,85.0511287) * Math.PI / 180;
    return [(lon+180)/360,(1-Math.asinh(Math.tan(rad))/Math.PI)/2];
  };
  const unproj = ([x, y]) => [Math.atan(Math.sinh(Math.PI*(1-2*limit(y,0,1))))*180/Math.PI, ((x%1+1)%1)*360-180];
  let z=15, center=proj([44.5538,11.4436]), fitted=false, failure=false, message='';
  const size = () => 256*2**z;
  function fit(w,h) {
    if (!path.length) return;
    let minX=Infinity, maxX=-Infinity, minY=Infinity, maxY=-Infinity;
    for(const p of path) {
      const [x,y]=proj(p);
      minX=Math.min(minX,x); maxX=Math.max(maxX,x); minY=Math.min(minY,y); maxY=Math.max(maxY,y);
    }
    center=[(minX+maxX)/2,(minY+maxY)/2];
    z = path.length===1 ? 16 : limit(Math.floor(Math.log2(Math.min((w-84)/Math.max(1e-10,maxX-minX),(h-100)/Math.max(1e-10,maxY-minY))/256)),2,17);
  }
  function label() {
    let summary=path.length ? path.length+' punti · partenza verde'+(path.length>1?' / arrivo a scacchi':'') : editable?'Tocca una strada per segnare la partenza':'Percorso non registrato';
    note.textContent=message || (failure?'Sfondo non disponibile · ':'')+summary;
  }
  let undo,minus,plus;
  function draw() {
    const w=pane.clientWidth,h=pane.clientHeight;
    if(!w || !h) return;
    if(!fitted) {fit(w,h); fitted=true;}
    const s=size(), left=center[0]*s-w/2, top=center[1]*s-h/2, count=2**z;
    const level=Math.min(14,z), factor=2**(z-level), side=256*factor, tileCount=2**level;
    const old=new Map(Array.from(tiles.children,t=>[t.dataset.key,t]));
    for(let i=Math.floor(left/side);i<=Math.floor((left+w-1)/side);i++){
      for(let j=Math.max(0,Math.floor(top/side));j<=Math.min(tileCount-1,Math.floor((top+h-1)/side));j++){
        const key=[z,i,j].join('/');let tile=old.get(key);
        if(!tile){tile=document.createElement('canvas');tile.dataset.key=key;tile.style.cssText='position:absolute;width:'+side+'px;height:'+side+'px';tiles.append(tile);
          getStreetTile(level,(i%tileCount+tileCount)%tileCount,j).then(data=>{if(tile.isConnected)paintStreetTile(tile,data,side)}).catch(()=>{tile.dataset.failed='1';if(tile.isConnected){failure=true;label()}})}
        tile.style.transform='translate('+Math.round(i*side-left)+'px,'+Math.round(j*side-top)+'px)';old.delete(key);
      }
    }
    for(const tile of old.values()) tile.remove();failure=!!tiles.querySelector("[data-failed]");
    const pixels=path.map(p=>{const [x,y]=proj(p);return [+(x*s-left).toFixed(1),+(y*s-top).toFixed(1)]});
    const groups=[];for(let i=0;i<pixels.length;i++){if(!groups.length||breaks.includes(i))groups.push([]);groups[groups.length-1].push(pixels[i])}
    let shapes=groups.map(g=>{const coords=g.map(p=>p.join(',')).join(' ');return '<polyline fill="none" stroke="#202324" stroke-width="8" points="'+coords+'" stroke-linejoin="round"/><polyline fill="none" stroke="#ff7948" stroke-width="4" points="'+coords+'" stroke-linejoin="round"/>'}).join('');
    if(pixels.length){
      const [x,y]=pixels[0];shapes+='<circle cx="'+x+'" cy="'+y+'" r="7" fill="#bcff82" stroke="#192226" stroke-width="3"/>';
      if(pixels.length>1){const [a,b]=pixels[pixels.length-1];shapes+='<g transform="translate('+a+' '+b+')"><path d="M0 0v-22" stroke="white" stroke-width="3"/><rect y="-22" width="15" height="10" rx="1" fill="white"/><path d="M0-22h5v5H0zM10-22h5v5h-5zM5-17h5v5H5z" fill="#222"/></g>';}
    }
    overlay.innerHTML=shapes;
    if(undo){undo.disabled=!path.length;minus.disabled=z<=2;plus.disabled=z>=17;}
    label();
  }
  async function addRoadPoint(point){
    if(map.pickAnchor){const pick=map.pickAnchor;map.pickAnchor=null;pick(point);return}
    if(busy)return;busy=true;message='Cerco il percorso sulle strade…';label();
    try{const next=await routeRoads(path.length?path[path.length-1]:null,point);if(!map.isConnected)return;
      history.push(path.length);path.push(...(path.length?next.slice(1):next));changed();
    }catch(e){message=e.message;label()}finally{busy=false;}
  }
  function changed(){message='';onChange(path.map(p=>p.slice()));draw();}
  function button(text,title,fn){
    const b=document.createElement('button');b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);b.onclick=fn;bar.append(b);return b;
  }
  if(editable){
    plus=button('+','Aumenta zoom',()=>{z=limit(z+1,2,17);draw();});
    minus=button('−','Riduci zoom',()=>{z=limit(z-1,2,19);draw();});
    button('Centra','Inquadra percorso',()=>{fitted=false;if(!path.length){center=proj([44.5538,11.4436]);z=15;}draw();});
    button('Posizione','Centra sulla mia posizione',()=>{
      if(!navigator.geolocation){message='Posizione non disponibile.';label();return;}
      message='Ricerca posizione…';label();
      navigator.geolocation.getCurrentPosition(({coords})=>{center=proj([coords.latitude,coords.longitude]);z=16;message='';draw();},()=>{message='Posizione non disponibile. Trascina la mappa per spostarti.';label();},{timeout:10000});
    });
    undo=button('Annulla','Rimuovi ultima tappa',()=>{if(busy)return;path.length=history.length?history.pop():Math.max(0,path.length-1);changed();});
    let drag=null;
    pane.onpointerdown=e=>{if(drag || e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,c:center.slice(),moved:false};pane.setPointerCapture(e.pointerId);};
    pane.onpointermove=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<6)return;
      drag.moved=true; center=[limit(drag.c[0]-dx/size(),0,1),limit(drag.c[1]-dy/size(),0,1)];draw();
    };
    pane.onpointercancel=()=>{drag=null;};
    pane.onpointerup=e=>{
      if(!drag||e.pointerId!==drag.id)return;
      if(!drag.moved){const r=pane.getBoundingClientRect();addRoadPoint(unproj([center[0]+(e.clientX-r.left-r.width/2)/size(),center[1]+(e.clientY-r.top-r.height/2)/size()]));}
      drag=null;
    };
    pane.tabIndex=0;pane.setAttribute('aria-label','Mappa del percorso. Usa le frecce per spostarti e Invio per aggiungere un punto al centro.');
    pane.onkeydown=e=>{
      const axis={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(axis){e.preventDefault();center=[limit(center[0]+axis[0]*64/size(),0,1),limit(center[1]+axis[1]*64/size(),0,1)];draw();}
      else if(e.key==='Enter'){e.preventDefault();addRoadPoint(unproj(center));}
    };
  }
  draw();if(typeof ResizeObserver!=='undefined'){const obs=new ResizeObserver(()=>{if(!map.isConnected){obs.disconnect();return}if(!editable)fitted=false;draw();});obs.observe(pane);}
  map.addRoadPoint=addRoadPoint;
  if(editable){let editIndex=null;button('Correggi','Correggi un tratto',()=>{editIndex=-1;message='Tocca il punto del tracciato da spostare, poi la nuova strada.';label()});
    const original=addRoadPoint;map.addRoadPoint=original;
    const oldUp=pane.onpointerup;let down=null;pane.addEventListener('pointerdown',e=>down=[e.clientX,e.clientY]);
    pane.onpointerup=async e=>{if(editIndex===null||!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>6){oldUp(e);return}pane.onpointercancel();const r=pane.getBoundingClientRect(),p=unproj([center[0]+(e.clientX-r.left-r.width/2)/size(),center[1]+(e.clientY-r.top-r.height/2)/size()]);
      if(!path.length){editIndex=null;return}if(editIndex===-1){editIndex=path.reduce((best,v,i)=>distanceKm(v,p)<distanceKm(path[best],p)?i:best,0);message='Ora tocca la strada su cui spostare il punto.';label();return}
      const i=editIndex;editIndex=null;if(busy)return;busy=true;try{const left=await routeRoads(i?path[i-1]:null,p);const right=i+1<path.length?await routeRoads(left.at(-1),path[i+1]):[];path.splice(i,1,...(i?left.slice(1):left),...right.slice(1,-1));history.length=0;changed()}catch(err){message=err.message;label()}finally{busy=false}
    }
  }
  map.setPoints=(next,nextBreaks=[])=>{path=next.map(p=>p.slice());breaks=nextBreaks;fitted=false;draw()};
  return map;
}
