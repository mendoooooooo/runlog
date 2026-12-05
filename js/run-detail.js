// Runlog · Dettaglio di una corsa
'use strict';
function openRun(id) {
  const run = runs.find(r => String(r.id) === String(id));
  if (!run) return go('stats');
  const app = document.getElementById('app');
  const num = n => Number(n).toLocaleString('it-IT',{maximumFractionDigits:3});
  const splits = (run.splits || []).filter(s => s.km > 0);
  const steps = splits.map(s => s.seconds>0?s.seconds / s.km:null);
  const measured=steps.filter(v=>v!==null);
  const fastest = measured.length ? Math.min(...measured) : null;
  const elapsed = run.elapsed || run.moving;
  const labels = {run:'Corsa',walk:'Camminata',fast:'Scatto',rest:'Recupero'};
  const metric = (label,value,unit='') => '<div class="rd-metric"><span>'+label+'</span><strong>'+value+' <small>'+unit+'</small></strong></div>';
  const bounds=[0];
  for(const sp of splits)bounds.push(bounds.at(-1)+sp.km);
  const splitLabel=i=>splits[i].km===1?num(bounds[i+1]):num(bounds[i])+'–'+num(bounds[i+1]);
  const durationWords=t=>{
    const sec=Math.round(t),m=Math.floor(sec/60),r=sec%60;
    return [m?m+(m===1?' minuto':' minuti'):'',r||!m?r+(r===1?' secondo':' secondi'):''].filter(Boolean).join(' e ');
  };
  function boundaryTime(km){
    if(km===0)return 0;
    if(Math.abs(km-run.km)<.001)return run.moving;
    const samples=run.samples||[],i=samples.findIndex(s=>s.km>=km);
    if(i<0)return null;
    const b=samples[i],a=samples[i-1];
    if(b.km===km)return b.seconds;
    if(!a||a.part!==b.part||b.km<=a.km)return null;
    return a.seconds+(b.seconds-a.seconds)*(km-a.km)/(b.km-a.km);
  }
  function phaseTable(headings,rows){
    return '<table class="phaseTable"><thead><tr>'+headings.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(c=>'<td>'+esc(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  }
  function distanceAt(t){
    const samples=run.samples||[];
    if(!samples.length)return null;
    if(t===0)return 0;
    if(t===run.moving)return samples.at(-1).km;
    const i=samples.findIndex(b=>b.seconds>=t);
    if(i<0)return null;
    const b=samples[i],a=samples[i-1];
    if(b.seconds===t)return b.km;
    if(!a||a.part!==b.part)return null;
    return a.km+(b.km-a.km)*(t-a.seconds)/(b.seconds-a.seconds);
  }
  function inspectSplit(i){
    const from=bounds[i],to=bounds[i+1],start=boundaryTime(from),end=boundaryTime(to);
    const pieces=[];
    if(start!==null&&end!==null){
      (run.actualPhases||[]).forEach((p,j)=>{
        const left=Math.max(start,p.start),right=Math.min(end,run.actualPhases[j+1]?.start??run.moving);
        if(right<=left)return;
        const begin=distanceAt(left),finish=distanceAt(right);
        const pace=begin!==null&&finish>begin?fmtPace((right-left)/(finish-begin))+'/km':'—';
        pieces.push([j+1,p.name,fmtTime(right-left),pace]);
      });
    }
    const pauses=Array.isArray(run.pauses)?run.pauses.filter(p=>p.km>=from&&(p.km<to||(i===splits.length-1&&p.km<=to+.001))):null;
    const pauseText=pauses?(pauses.length?pauses.length+' · '+durationWords(pauses.reduce((n,p)=>n+p.seconds,0)):'Nessuna pausa registrata'):'Durata delle pause non disponibile per questo tratto.';
    return '<strong>Intertempo '+splitLabel(i)+'</strong><p>'+ (steps[i]===null?'Tempo non disponibile':'Tempo '+fmtTime(splits[i].seconds)+' · Passo '+fmtPace(steps[i])+' min/km')+'</p><p>Pause · '+pauseText+'</p>'+(pieces.length?'<b>Blocchi nel tratto · '+pieces.length+'</b>'+phaseTable(['N°','Tipo','Durata','Passo medio'],pieces)+'<small>Passo stimato dai punti GPS nel tratto. — indica dati insufficienti.</small>':'<p>Dettaglio dei blocchi non disponibile per questo tratto.</p>');
  }
  function graph() {
    if (!measured.length) return '<p class="muted">Inserisci gli intertempi per vedere il grafico del passo.</p>';
    const sum = splits.reduce((a,s) => a+s.km,0);
    const lo = Math.max(0,Math.floor((fastest-5)/15)*15);
    const hi = Math.max(lo+30,Math.ceil((Math.max(...measured)+5)/15)*15);
    const x = km => 50 + 530 * km/sum;
    const y = sec => 15 + 145 * (sec-lo)/(hi-lo);
    let km=0,segments='';
    for(const [i,s] of splits.entries()){
      const start=km;km+=s.km;if(steps[i]===null)continue;
      const line='M'+x(start)+' '+y(steps[i])+' H'+x(km);
      segments+='<g data-chart-index="'+i+'" role="button" tabindex="0" aria-label="Intertempo '+splitLabel(i)+'"><rect x="'+x(start)+'" y="15" width="'+(x(km)-x(start))+'" height="146" fill="transparent"/><path d="'+line+' V161 H'+x(start)+' Z" fill="#75a9df" opacity=".46"/><path d="'+line+'" fill="none" stroke="#246bb4" stroke-width="3"/></g>';
    }
    const guides = [lo,(lo+hi)/2,hi].map(sec=>'<path d="M50 '+y(sec)+'H580" stroke="#ced5d2"/><text x="43" y="'+(y(sec)+4)+'" text-anchor="end">'+fmtPace(sec)+'</text>').join('');
    const ticks = [0,sum/2,sum].map((v,i)=>'<text x="'+x(v)+'" y="182" text-anchor="'+['start','middle','end'][i]+'">'+num(Math.round(v*100)/100)+' km</text>').join('');
    return '<svg viewBox="0 -22 600 216" role="group" aria-label="Passo medio degli intertempi, in minuti al chilometro" class="rd-chart">'+guides+segments+ticks+'<g id="paceTip" pointer-events="none" visibility="hidden"><rect height="25" rx="6" fill="#173b61"/><text y="17" fill="white" font-size="16" text-anchor="middle"></text></g></svg><small class="muted">Ogni barra indica il passo medio del tratto. Gli spazi vuoti indicano passi non registrati. In alto trovi i tratti più veloci.</small>';
  }
  const blocks = run.blocks || [];
  const weight = Number(run.weight);
  const kcal = runCalories(run), calories = kcal ? kcal.kcal : null;
  const climb = kcal && kcal.kcal !== kcal.flat ? (kcal.kcal > kcal.flat ? '+' : '−') + Math.abs(kcal.kcal - kcal.flat) + ' per la pendenza' : '';
  const date = new Date(run.date+'T12:00:00').toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

  const rows = splits.map((s,i) => {
    const first='<tr data-split="'+i+'"><td><button type="button" class="splitPick">'+splitLabel(i)+'</button></td>';
    const elev = (s.elev == null || s.elev === '' ? '—' : (s.elev>0?'+':'')+num(s.elev)+' m')+(s.incline!=null?' · '+num(s.incline)+'%':'');
    if(steps[i]===null)return first+'<td>—</td><td></td><td>'+elev+'</td></tr>';
    return first+'<td>'+fmtPace(steps[i])+'</td><td><i style="width:'+Math.max(3,95*(fastest/steps[i])**3)+'%"></i></td><td>'+elev+'</td></tr>';
  }).join('');
  app.innerHTML = '<style>.rd{max-width:1100px;margin:auto}.rd>*+*{margin-top:18px}.rd h1{font-size:clamp(2.5rem,7vw,5.5rem);line-height:.98;letter-spacing:-.06em;margin:.25em 0;overflow-wrap:anywhere}.rd h2{margin:0 0 15px;letter-spacing:-.035em}.rd .panel{padding:clamp(17px,3vw,30px)}.rd-intro p{white-space:pre-wrap;overflow-wrap:anywhere}.rd-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,140px),1fr));gap:1px;background:#cfd3c9;border:1px solid #cfd3c9;border-radius:18px;overflow:hidden}.rd-metric{padding:17px;background:#fffef9;display:grid;align-content:space-between;gap:12px}.rd-metric span{font-size:.8rem;color:#50594d}.rd-metric strong{font-size:clamp(1.25rem,3vw,2rem);line-height:1.1;letter-spacing:-.05em}.rd-metric small{font-size:.68rem;letter-spacing:0}.rd-map{width:100%;height:clamp(230px,42vw,410px);border-radius:14px;overflow:hidden}.rd-cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}.rd-cols>*{min-width:0}.rd-chart{width:100%;height:auto;font:13px system-ui;fill:#4a554b}.rd table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums;font-size:.87rem}.rd td,.rd th{padding:7px 3px;text-align:left;border-bottom:1px solid #dfe2d9}.rd td:last-child,.rd th:last-child{text-align:right}.rd td:nth-child(3){width:30%}.rd td i{display:block;background:#498bd1;height:13px;border-radius:3px}.rd-buttons{display:flex;flex-wrap:wrap;gap:10px}.rd li{margin:.45em 0}.rd summary{cursor:pointer}.rd p{line-height:1.5}@media(max-width:720px){.rd-cols{grid-template-columns:1fr}.rd-metrics{grid-template-columns:1fr 1fr}}.splitPick{background:#246bb4;color:white;border:0;border-radius:7px;width:8ch;height:44px;padding:2px;font-weight:bold;white-space:nowrap}.rd tr[data-split]{cursor:pointer}.rd tr.activeSplit{background:#e4ebdc}.rd #rd-split-info:not(:empty){margin-top:12px;padding:12px;background:#f4f7ee;border-radius:10px}.phaseTable{border-collapse:collapse;width:100%;font:normal .86rem/1.35 system-ui;font-variant-numeric:tabular-nums}.phaseTable th,.phaseTable td{padding:8px 4px;text-align:left;border-bottom:1px solid #dfe2d9}.phaseTable th{color:#52604d}.phaseTable td:nth-child(2){overflow-wrap:anywhere}.rd .phaseTable td:nth-child(3){width:auto}.phaseTable td:last-child,.phaseTable th:last-child{text-align:right}</style>'+
    '<article class="rd"><button class="btn" id="rd-back">← Attività e statistiche</button><header class="rd-intro"><div class="eyebrow">Scheda attività · '+date+'</div><h1>'+esc(run.title)+'</h1>'+(run.caption?'<p>'+esc(run.caption)+'</p>':'')+'</header><div class="rd-buttons"><button class="btn primary" id="rd-edit">Modifica corsa</button><button class="btn" id="rd-remove">Elimina corsa</button></div>'+
    '<section class="rd-metrics">'+metric('Distanza',num(run.km),'km')+metric('Tempo in movimento',fmtTime(run.moving))+metric('Passo medio',fmtPace(run.moving/run.km),'/km')+metric('Calorie stimate',calories??'—',calories!==null?'kcal'+(climb?'<br>'+climb:''):'')+'</section>'+
    (run.place==='treadmill'&&!(run.points||[]).length?'':'<section class="panel"><h2>Percorso</h2>'+((run.points||[]).length?'<div id="rd-map" class="rd-map"></div>':'<p class="muted">Questa attività non ha ancora un percorso. Puoi disegnarlo da «Modifica corsa».</p>')+'</section>')+
    '<div class="rd-cols"><section class="panel"><div class="eyebrow">Analisi / 01</div><h2>Intertempi</h2>'+(rows?'<table><thead><tr><th>Km</th><th>Passo</th><th></th><th>'+(run.place==='treadmill'?'Dislivello · pendenza':'Dislivello')+'</th></tr></thead><tbody>'+rows+'</tbody></table>':'<p class="muted">Nessun intertempo inserito.</p>')+'</section><section class="panel"><div class="eyebrow">Analisi / 02</div><h2>Passo</h2>'+graph()+'</section></div>'+
    '<section class="rd-metrics">'+metric('Tempo trascorso',fmtTime(elapsed))+metric('Passo complessivo medio',fmtPace(elapsed/run.km),'/km')+metric('Intertempo più veloce',fastest?fmtPace(fastest):'—',fastest?'/km':'')+'</section>'+
    (blocks.length?'<section class="panel"><h2>Struttura allenamento</h2><ol>'+routineGroups(blocks).map(g=>'<li><strong>'+g[0].reps+' ×</strong> ('+g.map(b=>esc(labels[b.type])+' '+num(b.value)+' '+esc(b.unit)+(b.incline!=null?' · pendenza '+num(b.incline)+'%':'')).join(' → ')+')</li>').join('')+'</ol></section>':'')+
    ((run.bests||[]).length?'<section class="panel"><h2>Prestazioni cronometrate</h2><ul>'+run.bests.map(b=>'<li>'+num(b.km*1000)+' m · '+fmtTime(b.seconds)+'</li>').join('')+'</ul></section>':'')+

    (run.actualPhases?.length?'<section class="panel"><h2>Blocchi effettivi GPS</h2>'+phaseTable(['N°','Tipo di blocco','Tempo','Durata'],run.actualPhases.map((p,i)=>{
      const end=run.actualPhases[i+1]?.start??run.moving;
      return [i+1,p.name,fmtTime(p.start)+' – '+fmtTime(end),fmtTime(end-p.start)];
    }))+'</section>':run.livePlan?.length?'<section class="panel"><h2>Intervalli GPS</h2><ol>'+(()=>{let t=0,i=0,rows=[];while(t<run.moving&&i<10000){const p=run.livePlan[i++%run.livePlan.length];if(!(p.seconds>0))break;const end=Math.min(run.moving,t+p.seconds);rows.push('<li>'+esc(p.name)+' · '+fmtTime(t)+' – '+fmtTime(end)+' · '+durationWords(end-t)+'</li>');t=end}return rows.join('')})()+'</ol></section>':'')+
    activityMedals(run)+
    '<details class="panel"><summary>Come sono calcolate le statistiche?</summary><p>Il passo medio usa il tempo in movimento. Il passo complessivo include anche le pause. L’intertempo più veloce è il tratto registrato con il minor tempo per chilometro, anche quando misura meno di 1 km.</p><p>La stima usa 1 kcal per kg per km di corsa e 0,5 per km di camminata in piano. Con la pendenza il costo sale: nella corsa di 4,5 kcal per kg per km per ogni 100% di pendenza (al 5% circa +22%), nella camminata di 9 (al 5% quasi il doppio). In discesa scende un po’. La pendenza viene dagli intertempi (pendenza del tapis roulant o dislivello di ogni km) oppure dalle fasi dell’allenamento. Per le fasi di camminata espresse in minuti ipotizziamo 5 km/h. La distanza rimanente conta come corsa in piano.'+(climb?' Per questa corsa: '+num(kcal.flat)+' kcal in piano, '+num(kcal.kcal)+' con la pendenza.':'')+''+(weight>0?' Peso usato: '+num(weight)+' kg.':' Aggiungi il peso per ottenere la stima.')+' <a href="https://doi.org/10.1152/jappl.1963.18.2.367" target="_blank" rel="noopener">Margaria et al., 1963</a>; per la pendenza, le equazioni metaboliche dell’ACSM (American College of Sports Medicine).</p></details>'+
    '</article>';
  document.getElementById('rd-back').onclick=()=>go('stats');
  document.getElementById('rd-edit').onclick=()=>showEditor(run);
  document.getElementById('rd-remove').onclick=()=>deleteRun(run.id);
  app.querySelectorAll('.splitPick').forEach((button,i)=>{
    button.onclick=()=>dialogBox('Dettagli del tratto',inspectSplit(i));
  });
  bindChart(app,i=>{
    const bars=app.querySelectorAll('[data-chart-index]');
    const bar=app.querySelector('[data-chart-index="'+i+'"]');
    for(const item of bars)item.classList.toggle('selectedBar',item===bar);
    const tip=app.querySelector('#paceTip'),label=tip.querySelector('text');
    label.textContent='KM '+splitLabel(i)+' · '+fmtPace(steps[i])+'/km';
    tip.setAttribute('visibility','visible');
    const width=label.getComputedTextLength()+16,shape=bar.querySelector('path').getBBox();
    tip.querySelector('rect').setAttribute('width',width);
    label.setAttribute('x',width/2);
    const left=Math.max(1,Math.min(599-width,shape.x+shape.width/2-width/2));
    tip.setAttribute('transform','translate('+left+' '+(shape.y-30)+')');
  });
  const map=document.getElementById('rd-map');
  if(map) mountMap(map,run.points,false,()=>{},{breaks:run.routeBreaks||[]});
  window.scrollTo(0,0);
}
