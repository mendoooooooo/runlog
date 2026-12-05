// Runlog · Utilità comuni, archivio locale, backup JSON
'use strict';
const app=document.getElementById('app'),modal=document.getElementById('modal'),key='runlog.archive.v1';
let runs=[],noticeTimer;
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function dayKey(d){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
function fmtTime(sec){let s=Math.round(sec),m=Math.floor(s/60);return (m>=60?Math.floor(m/60)+':'+String(m%60).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')}
function fmtPace(s){return fmtTime(s)}
function numberIT(n){return n.toLocaleString('it-IT',{maximumFractionDigits:2})}
function toast(msg){const n=document.getElementById('notice');n.hidden=false;n.textContent=msg;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>n.hidden=true,4800)}
function streak(){
 const week=d=>{const day=new Date(d.getFullYear(),d.getMonth(),d.getDate(),12);day.setDate(day.getDate()-(day.getDay()+6)%7);return day};
 const dates=new Set(runs.map(r=>dayKey(week(new Date(r.date+'T12:00:00')))));let d=week(new Date()),count=0;
 if(!dates.has(dayKey(d)))d.setDate(d.getDate()-7);
 while(dates.has(dayKey(d))){count++;d.setDate(d.getDate()-7)}return count
}
function ico(name){const paths={road:'M4 21 9 3m6 0 5 18M12 4v3m0 4v3m0 4v3',clock:'M12 7v5l4 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',flag:'M5 21V4c5-4 8 4 14 0v10c-6 4-9-4-14 0',plus:'M12 4v16M4 12h16',bars:'M4 20h17M6 16v-4m6 4V7m6 9V3'};return '<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>'}
function trackArt(){
let lanes='';for(let j=0;j<13;j++){let r=41+j*5.6;lanes+='<rect x="'+(-99-r)+'" y="'+(-r)+'" width="'+(198+2*r)+'" height="'+2*r+'" rx="'+r+'" fill="none" stroke="'+(j===7?'#dcff77':'#a8d577')+'" opacity="'+(j===7?1:.25+j*.039)+'" stroke-width="'+(j===7?4:1.3)+'"/>'}
return '<svg class="shoe" viewBox="0 0 520 330" aria-hidden="true"><defs><pattern id="mesh" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".9" fill="#ccedaf" opacity=".35"/></pattern></defs><rect width="520" height="330" fill="url(#mesh)"/><g transform="translate(260 171) rotate(-29) skewX(-10) scale(1.13 .89)">'+lanes+'<path d="M54 -42v-68m7 68v-68" stroke="#e6f7d0" stroke-width="2"/><path id="lap" d="M-99 -80H99a80 80 0 0 1 0 160H-99a80 80 0 0 1 0 -160Z" fill="none"/><circle class="lapdot" r="6" fill="#fbffe2" stroke="#93c038" stroke-width="4"><animateMotion dur="10s" repeatCount="indefinite"><mpath href="#lap"/></animateMotion></circle></g><g fill="#a9be9b" font-family="monospace" font-size="10" letter-spacing="2"><text x="36" y="38">FIG. 01</text></g></svg>'}
function home(){
let total=runs.reduce((a,r)=>a+r.km,0),sec=runs.reduce((a,r)=>a+r.moving,0);
app.innerHTML='<section class="hero"><div class="hero-copy"><div class="eyebrow"><i class="dot"></i> Diario di allenamento</div><h1>Il tuo ritmo,<br><i>la tua corsa<span class="stop">.</span></i></h1><p>Dal primo minuto di corsa al tuo nuovo record personale. Ritrova qui ogni allenamento.</p></div>'+trackArt()+'<span class="hero-index">PISTA DI ATLETICA &nbsp; / &nbsp; 400 M</span></section><div class="actions"><button class="action" onclick="go(\'new\')"><span class="iconbox">'+ico('plus')+'</span><span><b>Registra una corsa</b><small>Aggiungi percorso, tempi e intertempi</small></span><span class="arrow">↗</span></button><button class="action" onclick="go(\'stats\')"><span class="iconbox">'+ico('bars')+'</span><span><b>Attività e statistiche</b><small>Esplora il diario e i tuoi progressi</small></span><span class="arrow">↗</span></button></div><div class="liveEntry"><div><b>Vuoi registrarla mentre corri?</b><p>Avvia il GPS, metti in pausa e rivedi i dati prima di salvare.</p></div><button class="btn primary" onclick="go(\'live\')">Avvia corsa GPS ↗</button></div><div class="sectionhead"><div><span class="eyebrow muted">Archivio personale</span><h2>Il tuo riepilogo</h2></div></div><div class="readouts">'+[['road','Distanza totale',numberIT(total),'km'],['clock','In movimento',fmtTime(sec),''],['flag','Serie attuale',streak(),'sett.']].map(([i,l,v,u])=>'<div class="panel"><span class="micro">'+ico(i)+l+'</span><strong>'+v+' <small>'+u+'</small></strong></div>').join('')+'</div>';
}
function go(view){if(typeof liveState!=='undefined'&&liveState?.running&&view!=='live')pauseLive();if(modal.open)modal.close();document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===view));document.body.dataset.view=view;if(view==='live')showLive();else if(view==='new')showEditor();else if(view==='stats')showStats();else if(view==='coach')showCoach();else home();window.scrollTo(0,0)}
function recent(a){return [...a].sort((a,b)=>b.date.localeCompare(a.date)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')))}
function activityRow(r){return '<button class="arow" onclick="if(modal.open)modal.close();openRun(\''+r.id+'\')"><span class="iconbox">'+ico('road')+'</span><span><b>'+esc(r.title)+'</b><small>'+new Date(r.date+'T12:00:00').toLocaleDateString('it-IT')+' · '+numberIT(r.km)+' km · '+fmtTime(r.moving)+'</small></span><span class="arrow">↗</span></button>'}
function dialogBox(title,html){modal.innerHTML='<div class="dlghead"><h2>'+esc(title)+'</h2><button class="close" aria-label="Chiudi" onclick="modal.close()">×</button></div>'+html;if(!modal.open)modal.showModal()}
function openList(title,items){dialogBox(title,recent(items).map(activityRow).join('')||'<p>Ancora nessuna attività.</p>')}
modal.addEventListener('click',e=>{if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});
// Calorie stimate (equazioni ACSM, costo netto): corsa 1 kcal per kg per km in piano + 4,5 per ogni unità di pendenza,
// camminata 0,5 + 9 × pendenza (in salita il cammino pesa molto di più). In discesa il costo scende, con un minimo.
// La pendenza viene dagli intertempi (pendenza del tapis roulant o dislivello del km) oppure dalle fasi dell'allenamento.
function runCalories(run){
 const weight=Number(run.weight);if(!(weight>0)||!(run.km>0))return null;
 const clampG=g=>Math.max(-.3,Math.min(.3,g)), runCost=g=>g>=0?1+4.5*g:Math.max(.6,1+4*g), walkCost=g=>g>=0?.5+9*g:Math.max(.35,.5+2*g);
 const blocks=run.blocks||[], avgPace=run.moving/run.km;
 const blockKm=b=>b.unit==='m'?b.value/1000:b.value*60/(b.pace||(b.type==='walk'?720:avgPace));
 const walkedKm=Math.min(run.km,blocks.filter(b=>b.type==='walk').reduce((s,b)=>s+b.reps*(b.unit==='m'?b.value/1000:b.value*5/60),0));
 const flat=run.km-walkedKm/2;let cost=flat,source='';
 const splits=(run.splits||[]).filter(s=>s.km>0&&(Number.isFinite(s.incline)||Number.isFinite(s.elev)));
 if(splits.length){
  // ogni intertempo con la sua pendenza; la parte camminata si distribuisce in proporzione
  const w=walkedKm/run.km, mixed=g=>(1-w)*runCost(g)+w*walkCost(g);
  const known=splits.reduce((s,x)=>s+x.km,0);
  cost=splits.reduce((s,x)=>s+x.km*mixed(clampG(Number.isFinite(x.incline)?x.incline/100:x.elev/(x.km*1000))),0)+Math.max(0,run.km-known)*mixed(0);
  source='splits';
 }else if(blocks.some(b=>Number.isFinite(b.incline)&&b.incline!==0)){
  // fasi dell'allenamento con la pendenza; il resto della distanza conta come corsa in piano
  let km=0;cost=0;
  for(const b of blocks){if(b.type==='rest')continue;const d=b.reps*blockKm(b),g=clampG((b.incline||0)/100);km+=d;cost+=d*(b.type==='walk'?walkCost(g):runCost(g))}
  if(km>run.km){cost*=run.km/km;km=run.km}
  cost+=(run.km-km)*runCost(0);source='blocks';
 }
 return {kcal:Math.round(weight*cost),flat:Math.round(weight*flat),source};
}
function validRun(r){
 const pos=n=>Number.isFinite(n)&&n>0, arr=(v,f)=>Array.isArray(v)&&v.every(f), inc=n=>n==null||(Number.isFinite(n)&&n>=-5&&n<=30);
 return r&&typeof r.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(r.id)&&typeof r.title==='string'&&r.title.trim()&&typeof r.caption==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&dayKey(new Date(r.date+'T12:00:00'))===r.date&&pos(r.km)&&pos(r.moving)&&pos(r.elapsed)&&r.elapsed>=r.moving&&pos(r.weight)&&(r.outingType===undefined||['solo','group'].includes(r.outingType))&&(r.place===undefined||['outdoor','treadmill'].includes(r.place))&&['easy','medium','hard'].includes(r.effort)&&(!r.samples||arr(r.samples,s=>s&&Number.isFinite(s.km)&&s.km>=0&&Number.isFinite(s.seconds)&&s.seconds>=0&&Number.isInteger(s.part)&&s.part>=0))&&(!r.routeBreaks||arr(r.routeBreaks,i=>Number.isInteger(i)&&i>=0&&i<r.points.length))&&(!r.pauses||arr(r.pauses,p=>p&&Number.isFinite(p.seconds)&&p.seconds>=0&&Number.isFinite(p.km)&&p.km>=0))&&(!r.actualPhases||(Array.isArray(r.actualPhases)&&r.actualPhases.length>0&&r.actualPhases.every((p,i)=>p&&typeof p.name==='string'&&p.name.trim()&&Number.isInteger(p.start)&&p.start<r.moving&&(i?p.start>r.actualPhases[i-1].start:p.start===0))))&&arr(r.points,p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=85.1&&Math.abs(p[1])<=180)&&arr(r.splits,s=>s&&pos(s.km)&&(s.seconds===null||pos(s.seconds))&&(s.elev==null||Number.isFinite(s.elev))&&inc(s.incline))&&arr(r.bests,b=>b&&pos(b.km)&&pos(b.seconds))&&arr(r.blocks,b=>b&&['run','walk','fast','rest'].includes(b.type)&&['m','min'].includes(b.unit)&&pos(b.value)&&Number.isInteger(b.reps)&&b.reps>0&&(b.pace==null||pos(b.pace))&&inc(b.incline))
}
function readStore(){const raw=localStorage.getItem(key);if(!raw)return [];const a=JSON.parse(raw);if(!Array.isArray(a)||!a.every(validRun))throw Error('Archivio illeggibile');return recent(a)}
function persist(change){try{let next=recent(change(readStore()));if(!next.every(validRun))throw Error('Dati non validi');localStorage.setItem(key,JSON.stringify(next));runs=next;return true}catch(e){alert('Salvataggio non riuscito. '+e.message+'. Puoi esportare una copia dal menu Backup.');return false}}
function saveRun(r){const completedGPS=!!r.fromGPS;delete r.fromGPS;r.updatedAt=new Date().toISOString();if(persist(a=>[r,...a.filter(x=>x.id!==r.id)])){localStorage.removeItem('runlog.editor.v1');if(completedGPS){localStorage.removeItem('runlog.live.v1');liveState=null}openRun(r.id);toast('Allenamento salvato. Medaglie aggiornate.');return true}return false}
function routineGroups(blocks){const groups=[];let last;for(const b of blocks){const group=b.group??0;if(!groups.length||last!==group)groups.push([]);groups[groups.length-1].push(b);last=group}return groups}
function deleteRun(id){const r=runs.find(x=>x.id===id);if(!r)return;
 dialogBox('Eliminare questa corsa?', '<p>«'+esc(r.title)+'» del '+new Date(r.date+'T12:00:00').toLocaleDateString('it-IT')+' verrà rimossa dal diario, dal calendario e dalle classifiche.</p><div class="confirmActions"><button class="btn" id="keepRun" autofocus>Annulla</button><button class="btn danger" id="confirmDelete">Elimina corsa</button></div>');
 document.querySelector('#keepRun').focus();document.querySelector('#keepRun').onclick=()=>modal.close();document.querySelector('#confirmDelete').onclick=()=>{if(persist(a=>a.filter(x=>x.id!==id))){go('stats');toast('Corsa eliminata.')}};
}
function backup(){dialogBox('Il tuo backup','<p>Esporta il diario in JSON e importa il file sull’altro dispositivo. Le attività presenti su un solo dispositivo vengono unite. Per le corse modificate viene conservata la versione più recente.</p><p class="muted">'+runs.length+' attività in questo browser</p><button class="btn primary" onclick="exportJSON()">↓ Esporta JSON</button> <button class="btn" onclick="document.getElementById(\'importFile\').click()">↑ Importa JSON</button><input id="importFile" hidden type="file" accept=".json,application/json" onchange="importJSON(this.files[0]);this.value=\'\'">')}
function exportJSON(){
 const items=recent(runs);
 dialogBox('Scegli le uscite da esportare',`<style>
 .export-filters,.export-actions{display:flex;gap:8px;flex-wrap:wrap;margin:16px 0}.export-list{max-height:45dvh;overflow:auto;border-block:1px solid #d9ddd2}.export-item{display:flex;align-items:center;gap:14px;padding:15px 4px;border-bottom:1px solid #e6e9df;cursor:pointer}.export-item input{width:22px;height:22px;flex:0 0 22px;accent-color:#326b37}.export-item span{min-width:0;overflow-wrap:anywhere}.export-item small{display:block;margin-top:5px;color:#62685e}.export-filters .active{background:#326b37;color:white}.export-actions .btn:disabled{opacity:.45;cursor:not-allowed}
 </style><p>Scegli un insieme iniziale, poi seleziona o deseleziona le singole uscite. Verranno esportate soltanto quelle spuntate.</p><div class="export-filters"><button class="btn active" id="exportAll" aria-pressed="true">Tutte</button><button class="btn" id="exportGroup" aria-pressed="false">Solo di gruppo</button><button class="btn" id="exportNone">Deseleziona tutte</button></div><p class="muted">Le uscite senza un tipo sono considerate singole. Puoi cambiarlo con Modifica corsa. Il file include tutti i dati delle uscite selezionate, anche percorso GPS, note e peso.</p><div class="export-list">${items.map((r,i)=>`<label class="export-item"><input type="checkbox" data-index="${i}" checked><span><b>${esc(r.title)}</b><small>${esc(r.date)} · ${numberIT(r.km)} km · ${r.outingType==='group'?'Di gruppo':'Singola'}</small></span></label>`).join('')||'<p>Nessuna uscita da esportare.</p>'}</div><p id="exportCount" role="status" aria-live="polite"></p><div class="export-actions"><button class="btn primary" id="exportDownload">↓ Esporta selezionate</button><button class="btn" id="exportCancel">Annulla</button></div>`);
 const boxes=[...modal.querySelectorAll('.export-item input')], all=modal.querySelector('#exportAll'), group=modal.querySelector('#exportGroup'), download=modal.querySelector('#exportDownload');
 function update(){const n=boxes.filter(b=>b.checked).length;modal.querySelector('#exportCount').textContent=n+' di '+items.length+' uscite selezionate';download.disabled=n===0}
 function preset(mode){boxes.forEach((b,i)=>b.checked=mode==='all'||(mode==='group'&&items[i].outingType==='group'));[all,group].forEach((button,i)=>{const on=mode===(i?'group':'all');button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on))});update()}
 all.onclick=()=>preset('all');group.onclick=()=>preset('group');modal.querySelector('#exportNone').onclick=()=>preset('none');
 boxes.forEach(box=>box.onchange=()=>{[all,group].forEach(b=>{b.classList.remove('active');b.setAttribute('aria-pressed','false')});update()});
 modal.querySelector('#exportCancel').onclick=()=>modal.close();
 download.onclick=()=>{const selected=boxes.filter(b=>b.checked).map(b=>items[Number(b.dataset.index)]);if(!selected.length)return;const url=URL.createObjectURL(new Blob([JSON.stringify({app:'Runlog',version:1,runs:selected},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='runlog-'+dayKey(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);toast(selected.length+' uscite esportate.')};update();
}

async function importJSON(file){if(!file)return;try{let v=JSON.parse(await file.text());if(v.app!=='Runlog'||v.version!==1||!Array.isArray(v.runs)||!v.runs.every(validRun))throw Error();let count=0;if(persist(local=>{let byId=new Map(local.map(r=>[r.id,r]));for(const r of v.runs){let old=byId.get(r.id);if(!old||String(r.updatedAt||'')>String(old.updatedAt||'')){byId.set(r.id,r);count++}}return [...byId.values()]})){go('stats');toast(count+' attività aggiunte o aggiornate.')}}catch{alert('File non valido. Scegli un backup JSON esportato da Runlog.')}}
function start(){try{runs=readStore()}catch{toast('Archivio locale non disponibile. Verifica le impostazioni del browser.')}go('home')}
window.addEventListener('storage',e=>{
 if(e.key!==key)return;
 try{runs=readStore();if(app.querySelector('.hero'))home();else toast('Diario aggiornato in un’altra scheda. Riapri la vista per aggiornarla.')}catch{toast('Impossibile rileggere il diario.')}
});

function bindChart(root,select){
  root.querySelectorAll('[data-chart-index]').forEach(bar=>{
    bar.onclick=()=>select(Number(bar.dataset.chartIndex));
    bar.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();bar.click?bar.click():bar.onclick()}};
  });
}
