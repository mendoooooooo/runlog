// Runlog · Editor di una corsa
'use strict';
function showEditor(existing=null) {
  let draft=null;if(!existing){try{draft=JSON.parse(localStorage.getItem('runlog.editor.v1'))}catch{}}
  const run=existing||draft?.run||{}, main=document.getElementById('app'), title=existing?'Modifica corsa':'Registra una corsa';
  const clock=s=>{if(!s)return ''; s=Math.round(s);return (s>=3600?Math.floor(s/3600)+':'+String(Math.floor(s/60)%60).padStart(2,'0'):Math.floor(s/60))+':'+String(s%60).padStart(2,'0')};
  const duration=t=>{t=t.trim();if(!/^(?:\d{1,3}:)?\d{1,3}:[0-5]\d$/.test(t))return 0;const a=t.split(':').map(Number);return a.length===3&&a[1]>=60?0:a.reduce((n,x)=>n*60+x,0)};
  const distances=[[.1,'100 m'],[.4,'400 m'],[.8,'800 m'],[.804672,'Mezzo miglio'],[1,'1 km'],[1.609344,'1 miglio'],[2,'2 km'],[5,'5 km'],[8.04672,'5 miglia'],[10,'10 km'],[20,'20 km'],[30,'30 km'],[40,'40 km'],[50,'50 km']];
  const val=x=>esc(String(x??'')), today=dayKey(new Date());
  main.innerHTML=`<style>
  .runform{max-width:860px;margin:auto}.runform header{margin:1.5rem 0}.runform h1{margin:.3em 0;font-size:clamp(36px,5vw,64px);letter-spacing:-.06em}.runform .panel{margin:12px 0;padding:clamp(16px,3vw,30px)}.runform h2{margin:0 0 .8rem}.runform .efields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.runform label{display:grid;gap:6px;font-size:.86rem;font-weight:650;align-content:start}.runform input,.runform select,.runform textarea{box-sizing:border-box;min-width:0;width:100%;border:1px solid #b7c0ae;border-radius:9px;color:var(--ink);background:#f8f9f4;padding:.72em .8em;font:inherit;font-size:16px;color-scheme:light}.runform textarea{resize:vertical}.runform input:focus,.runform select:focus,.runform textarea:focus{outline:2px solid #639523;outline-offset:1px}.runform .efull{grid-column:1/-1}.runform details>summary{cursor:pointer;font-size:1.1rem;font-weight:750}.runform .erow{display:grid;grid-template-columns:1.3fr 1fr .9fr auto;gap:8px;align-items:end;margin:12px 0}.runform .esplit{display:grid;grid-template-columns:.8fr 1.2fr 1fr;align-items:center;gap:12px;margin:12px 0}.runform .esplit strong{font-size:.9rem}.runform .splitIncL{display:none}.runform.tm .splitIncL{display:grid}.runform.tm .splitElevL{display:none}.runform .bincL{display:none}.runform.tm .bincL{display:grid}.runform .eactions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:12px 0}.runform .eerror{color:#a23020;font-weight:650}.runform .eclose{min-height:42px;min-width:42px}.runform .efine{font-size:.86rem;line-height:1.5}.runform #routeEditor{position:relative}.runform .etotal{padding:9px 0;font-variant-numeric:tabular-nums}.runform form{display:block}.runform .btn{cursor:pointer}@media(max-width:550px){.runform .efields{gap:12px 9px}.runform .erow{grid-template-columns:1fr 1fr}.runform .esplit{gap:7px;grid-template-columns:.8fr 1fr 1fr}.runform .esplit strong{font-size:.77rem}.runform h1{overflow-wrap:anywhere}}
  @media(max-width:600px){.runform .efields{grid-template-columns:minmax(0,1fr)}.runform label{min-width:0;grid-template-columns:minmax(0,1fr)}.runform input,.runform select{max-width:100%;min-inline-size:0}.runform input[type=date]{appearance:none;-webkit-appearance:none;display:block}.runform input::-webkit-date-and-time-value{text-align:left}} .runform #photoRef img{width:100%;height:auto;display:block;cursor:crosshair}.shot .useMap{position:static;display:block;margin-top:5px}</style><div class="runform${run.place==='treadmill'?' tm':''}"><header><span class="eyebrow">DIARIO / NUOVA VOCE</span><h1>${title}</h1><p class="muted">Parti dai dati essenziali. Aggiungi il percorso e i dettagli che hai misurato.</p></header>
  <section class="panel" id="screenshotImporter"></section><form id="runEditor"><section class="panel"><span class="eyebrow">01 / SESSIONE</span><h2>La tua uscita</h2><div class="efields">
  <label class="efull">Titolo<input name="title" maxlength="100" required placeholder="Es. Giro della domenica" value="${val(run.title)}"></label>
  <label>Data<input type="date" name="date" required max="${today}" value="${val(run.date||today)}"></label>
  <label>Distanza (km)<input type="number" inputmode="decimal" name="km" step=".001" min=".001" max="500" required placeholder="5,00" value="${val(run.km)}"></label>
  <label>Tempo in movimento<input name="moving" required placeholder="30:42" value="${clock(run.moving)}"></label>
  <label>Tempo trascorso<input name="elapsed" placeholder="Incluse le pause" value="${clock(run.elapsed)}"></label>
  <div class="muted efine efull">Tempi in mm:ss o h:mm:ss. Se lasci vuoto il tempo trascorso, useremo quello in movimento.</div>
  <label>Peso (kg)<input type="number" name="weight" inputmode="decimal" step=".1" min="20" max="400" required placeholder="Per la stima kcal" value="${val(run.weight??(typeof runs!=='undefined'&&Array.isArray(runs)&&runs.length?runs.slice().sort((a,b)=>b.date.localeCompare(a.date))[0].weight:''))}"></label>
  <label>Sensazione<select name="effort">${[['easy','Facile'],['medium','Moderata'],['hard','Faticosa']].map(([v,t])=>'<option value="'+v+'" '+((run.effort||'medium')===v?'selected':'')+'>'+t+'</option>').join('')}</select></label>
  <label class="efull">Tipo di uscita<select name="outingType"><option value="solo" ${run.outingType!=='group'?'selected':''}>Singola</option><option value="group" ${run.outingType==='group'?'selected':''}>Di gruppo</option></select><span class="muted efine">Le uscite di gruppo possono essere selezionate rapidamente quando esporti per un amico. Le uscite precedenti sono considerate singole finché non le modifichi.</span></label>
  <label class="efull">Dove<select name="place"><option value="outdoor" ${run.place!=='treadmill'?'selected':''}>All’aperto</option><option value="treadmill" ${run.place==='treadmill'?'selected':''}>Tapis roulant</option></select><span class="muted efine">Sul tapis roulant il percorso non serve: indica distanza e tempo che segna la macchina e, nella struttura dell’allenamento, il ritmo di ogni fase. Il coach li usa per le proposte in palestra.</span></label>
  <label class="efull">Didascalia · facoltativa<textarea name="caption" rows="2" maxlength="3000" placeholder="Com’è andata?">${val(run.caption)}</textarea></label></div><div class="etotal muted" id="pacePreview" aria-live="polite"></div></section>
  <section class="panel" id="routePanel" ${run.place==='treadmill'?'hidden':''}><span class="eyebrow">02 / TRACCIATO</span><h2>Disegna il percorso</h2><p class="muted efine">Tocca vicino a una strada o a un sentiero. Il tracciato segue la rete mappata fino alla tappa successiva. Aggiungi punti agli incroci per scegliere il tuo giro. Controlla il percorso proposto e usa Annulla per togliere l’ultima tappa. La distanza dell’attività resta quella inserita sopra.</p><div id="photoRef"></div><div id="routeEditor"></div><div class="eactions"><button type="button" class="btn" id="routeDistance">Usa distanza del tracciato</button><span class="muted efine" id="routeHint" aria-live="polite"></span></div></section>
  <details class="panel" id="splitPanel" ${run.splits?.length?'open':''}><summary>Intertempi per chilometro</summary><p class="muted efine">Compila solo i tratti che conosci. Scrivi il passo come 5:19 (5 minuti e 19 secondi per km). Puoi lasciare vuoto qualsiasi passo, anche quello del tratto finale, oppure inserire solo il dislivello.</p><div id="splitRows"></div></details>
  ${run.fromGPS||run.actualPhases||run.livePlan?.length||run.samples?.length?'<details class="panel" open><summary>Blocchi effettivi della corsa GPS</summary><p class="muted efine">Indica quando è iniziato ogni blocco sul cronometro attivo, partendo da 0:00. Per segnare uno sprint dimenticato, aggiungi il suo inizio e, se hai ripreso a correre, quello della corsa successiva. Al salvataggio i blocchi vengono ordinati per orario.</p><div id="actualRows"></div><button type="button" class="btn" id="addMarker">+ Inserisci blocco a un orario</button></details>':''}
  <details class="panel" id="blockPanel" ${run.blocks?.length?'open':''}><summary>Struttura dell’allenamento</summary><p class="muted efine">Leggi dall’alto verso il basso. Le fasi di ogni blocco si svolgono in ordine. Scegli quante volte ripetere quel blocco, poi passa al successivo.</p><div class="eactions"><button type="button" class="btn" id="presetWalk">+ Cammino 1′ e corsa 3′</button><button type="button" class="btn" id="presetFast">+ Scatto da 800 m</button></div><div id="blockRows"></div><button type="button" class="btn" id="addBlock">+ Nuovo blocco</button><div class="routineGuide"><strong>Esempio con una variazione e uno sprint</strong><p>Fai due giri di 1′ di camminata e 3′ di corsa. Al terzo giro cammini 2′. Chiudi con 2′ di corsa e 1′ di sprint.</p><button type="button" class="btn" id="presetExample">Aggiungi questi tre blocchi</button></div><p class="efine" id="routineSummary" aria-live="polite"></p></details>
  <details class="panel" id="bestPanel" ${run.bests?.length?'open':''}><summary>Prestazioni misurate</summary><p class="muted efine">Le medaglie sono automatiche. Se hai cronometrato un tratto preciso puoi aggiungerlo qui per completare i dati disponibili.</p><div id="bestRows"></div><button type="button" class="btn" id="addBest">+ Aggiungi prestazione</button></details>
  <p class="eerror" id="editorError" role="alert"></p><div class="eactions"><button class="btn primary" type="submit">Salva attività</button><button class="btn" id="exitEditor" type="button">Annulla</button></div></form></div>`;
  const q=s=>main.querySelector(s), form=q('form'), f=form.elements, splitRows=q('#splitRows');
  const isTM=()=>f.place.value==='treadmill';
  // pendenza facoltativa di una fase o di un intertempo, in percentuale (vale solo sul tapis roulant)
  const inclineOf=input=>{const v=(input?.value||'').trim().replace(',','.');if(v==='')return null;const n=+v;return Number.isFinite(n)&&n>=-5&&n<=30?Math.round(n*10)/10:null};
  const phaseIncline=row=>inclineOf(row.querySelector('.bi'));
  if(draft?.fields)for(const [name,value] of Object.entries(draft.fields))if(f[name])f[name].value=value;
  let points=(run.points||[]).map(p=>[...p]), previousSplits=(run.splits||[]).map(s=>({pace:clock(s.seconds/s.km),elev:s.elev??'',inc:s.incline??''})), splitKey='';
  function splitsUI(){
    const km=Number(f.km.value), meters=Math.round(km*1000), count=Math.ceil(meters/1000);
    if(splitKey===String(meters))return;
    if(splitKey!=='')previousSplits=[...splitRows.querySelectorAll('.esplit')].map(row=>({pace:row.querySelector('.splitPace').value,elev:row.querySelector('.splitElev').value,inc:row.querySelector('.splitInc').value}));
    splitKey=String(meters);
    if(!count||count>500){splitRows.innerHTML='<p class="muted">Inserisci prima la distanza della corsa.</p>';return}
    splitRows.innerHTML=Array.from({length:count},(_,i)=>{const d=Math.min(1000,meters-i*1000)/1000,s=previousSplits[i]||{};
      return `<div class="esplit" data-km="${d}"><strong>${d===1?'Km '+(i+1):d.toLocaleString('it-IT')+' km finali'}</strong><label>Passo<input class="splitPace" placeholder="5:30" value="${val(s.pace)}"></label><label class="splitElevL">Dislivello<input type="number" step="1" class="splitElev" placeholder="± m" value="${val(s.elev)}"></label><label class="splitIncL">Pendenza (%)<input inputmode="decimal" class="splitInc" placeholder="es. 1" value="${val(s.inc)}"></label></div>`}).join('');
  }
  function preview(){const km=+f.km.value,s=duration(f.moving.value);q('#pacePreview').textContent=km>0&&s>0?'Passo medio · '+clock(s/km)+' min/km':''}
  f.place.onchange=()=>{const tm=isTM();q('.runform').classList.toggle('tm',tm);q('#routePanel').hidden=tm;summarize()};
  if(draft?.fields?.place){q('.runform').classList.toggle('tm',isTM());q('#routePanel').hidden=isTM()}
  f.km.oninput=preview; f.km.onchange=splitsUI;f.moving.oninput=preview;splitsUI();preview();
  const routeMap=mountMap(q('#routeEditor'),points,true,next=>{points=next.map(p=>[...p]);checkpoint()}, {breaks:run.routeBreaks||[]});
  mountScreenshots(q('#screenshotImporter'),data=>{
    if(data.mapPhoto){
      const box=q('#photoRef');box.innerHTML='<h3>Ricalca il percorso della foto</h3><p role="status"></p><img alt="Screenshot del percorso"><button type="button" class="btn">Chiudi riferimento</button>';const img=box.querySelector('img'),note=box.querySelector('p'),anchors=[];img.src=data.mapPhoto;
      box.querySelector('button').onclick=()=>{routeMap.pickAnchor=null;box.replaceChildren()};note.textContent='Tocca un incrocio riconoscibile nella foto, poi lo stesso incrocio sulla mappa sotto.';box.scrollIntoView();
      img.onclick=e=>{const r=img.getBoundingClientRect(),p=[(e.clientX-r.left)*img.naturalWidth/r.width,(e.clientY-r.top)*img.naturalHeight/r.height];if(anchors.length<2){note.textContent='Ora tocca lo stesso incrocio sulla mappa sotto.';routeMap.pickAnchor=geo=>{const world=mercatorMeters(geo);if(anchors.length&&(Math.hypot(p[0]-anchors[0].p[0],p[1]-anchors[0].p[1])<20||Math.hypot(world[0]-anchors[0].world[0],world[1]-anchors[0].world[1])<20)){note.textContent='Scegli un secondo incrocio più lontano.';return}anchors.push({p,world});note.textContent=anchors.length===1?'Ripeti con un secondo incrocio distante dal primo.':'Ora tocca partenza e svolte sulla foto in ordine. Ogni tappa viene agganciata alle strade. Controlla il risultato sotto.'};return}
      const [a,b]=anchors,dx=b.p[0]-a.p[0],dy=a.p[1]-b.p[1],X=b.world[0]-a.world[0],Y=b.world[1]-a.world[1],den=dx*dx+dy*dy,u=(X*dx+Y*dy)/den,v=(Y*dx-X*dy)/den,x=p[0]-a.p[0],y=a.p[1]-p[1];routeMap.addRoadPoint(meterLatLng([a.world[0]+u*x-v*y,a.world[1]+v*x+u*y]))};return
    }
    if(data.roadPoint){routeMap.addRoadPoint(data.roadPoint);return}
    for(const name of ['title','date','km','moving','elapsed'])if(data[name])f[name].value=data[name];
    if(data.splits){
      splitsUI();for(const [i,s] of data.splits.entries()){const km=+f.km.value,frac=km%1,previous=data.splits[i-1];const lastFraction=i===data.splits.length-1&&frac>.0001&&previous?.label===Math.floor(km)&&s.label<=previous.label&&[Math.floor(frac*10+.00001),Math.round(frac*10),Math.round(frac*100)].includes(s.label);const index=lastFraction?Math.floor(km):s.label>=1&&Number.isInteger(s.label)?s.label-1:Math.max(0,Math.ceil(+f.km.value)-1),row=splitRows.children[index];if(!row)continue;row.querySelector('.splitPace').value=clock(s.pace);row.querySelector('.splitElev').value=s.elev??''}
      q('#splitPanel').open=true;
    }
    splitsUI();preview();checkpoint();
  });
  q('#routeDistance').onclick=()=>{
    if(points.length<2){q('#routeHint').textContent='Aggiungi almeno due punti.';return}
    const rad=Math.PI/180;
    const km=points.slice(1).reduce((total,[lat,lon],i)=>{
      const [prevLat,prevLon]=points[i];
      const a=Math.sin((lat-prevLat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(prevLat*rad)*Math.sin((lon-prevLon)*rad/2)**2;
      return total+12742*Math.asin(Math.sqrt(Math.min(1,a)));
    },0);
    f.km.value=km.toFixed(3);splitsUI();preview();q('#routeHint').textContent='Distanza stimata lungo i segmenti · '+km.toLocaleString('it-IT',{maximumFractionDigits:3})+' km';
  };
  const opt=(value,label,current)=>'<option value="'+value+'" '+(String(value)===String(current)?'selected':'')+'>'+label+'</option>';
  const timeline=q('#actualRows');
  function addMarker(p){
    const row=document.createElement('div');row.className='phaseEdit marker';
    row.innerHTML='<label>Inizio sul tempo attivo<input class="markerTime" required placeholder="3:00"></label><label>Blocco<input class="markerName" required maxlength="48"></label><button class="btn" type="button">Rimuovi</button>';
    row.querySelector('.markerTime').value=typeof p.start==='number'?fmtTime(p.start):p.start;
    row.querySelector('.markerName').value=p.name;
    row.querySelector('button').onclick=()=>row.remove();timeline.append(row);
  }
  function readMarkers(){return [...timeline.children].map(row=>{
    const t=row.querySelector('.markerTime').value.trim();
    return {start:/^(?:\d{1,3}:)?\d{1,3}:[0-5]\d$/.test(t)?(duration(t)||(/^0+:00$/.test(t)?0:NaN)):NaN,name:row.querySelector('.markerName').value.trim()};
  }).sort((a,b)=>a.start-b.start)}
  if(timeline){
    const prior=run.actualPhases??(run.livePlan?.length?actualPhases({plan:run.livePlan},run.moving):[{start:0,name:'Corsa libera'}]);
    prior.forEach(addMarker);
    q('#addMarker').onclick=()=>{addMarker({start:'',name:'Sprint'});timeline.lastChild.querySelector('input').focus()};
  }
  const groups=q('#blockRows'), names={run:'Corsa',walk:'Camminata',fast:'Sprint',rest:'Recupero fermo'};
  function summarize(){
    const list=[...groups.children];
    q('#routineSummary').textContent=list.length?'Sequenza · '+list.map((g,i)=>{
      g.querySelector('strong').textContent='Blocco '+(i+1);const phases=[...g.querySelectorAll('.phase')].map(r=>names[r.querySelector('.bt').value]+' '+r.querySelector('.bv').value+' '+r.querySelector('.bu').value+(r.querySelector('.bp')?.value.trim()?' a '+r.querySelector('.bp').value.trim()+'/km':'')+(isTM()&&phaseIncline(r)!==null?' · pendenza '+phaseIncline(r).toLocaleString('it-IT')+'%':''));
      return (g.querySelector('.times').value||1)+' × ('+phases.join(' → ')+')'
    }).join('  /  '):'Aggiungi un blocco per iniziare.';
  }
  // ritmo facoltativo di una fase: «6:00», «6.00» o «6» (minuti al km)
  function phasePace(row){const v=(row.querySelector('.bp')?.value||'').trim().replace(/\s*(?:min)?\/km$/i,'').replace(/^(\d{1,2})[.,](\d{2})$/,'$1:$2');if(!v)return 0;const s=/^\d{1,2}$/.test(v)?+v*60:duration(v);return s>=120&&s<=1500?s:0}
  function addPhase(g,b={type:'run',unit:'min',value:1}){
    const row=document.createElement('div');row.className='erow phase';
    row.innerHTML='<label>Fase<select class="bt">'+Object.entries(names).map(([v,t])=>opt(v,t,b.type)).join('')+'</select></label><label>Quantità<input class="bv" type="number" min=".01" max="500000" step=".01" required value="'+val(b.value)+'"></label><label>Unità<select class="bu">'+opt('min','Minuti',b.unit)+opt('m','Metri',b.unit)+'</select></label><label>Ritmo · facoltativo<input class="bp" inputmode="numeric" placeholder="es. 6:00" aria-label="Ritmo della fase in minuti al km" value="'+(b.pace?fmtTime(b.pace):'')+'"></label><label class="bincL">Pendenza % · facoltativa<input class="bi" inputmode="decimal" placeholder="es. 1" aria-label="Pendenza del tapis roulant in percentuale" value="'+(b.incline??'')+'"></label><button type="button" class="btn" aria-label="Rimuovi fase">×</button>';
    g.querySelector('.phases').append(row);row.querySelector('button').onclick=()=>{row.remove();if(!g.querySelector('.phase'))g.remove();summarize()};summarize();
  }
  function addGroup(phases=[{type:'run',unit:'min',value:1}],reps=1){
    const g=document.createElement('section');g.className='routineGroup';
    g.innerHTML='<div class="groupHead"><strong>Blocco</strong><label>Ripeti questo blocco<input class="times" type="number" min="1" max="200" step="1" required value="'+val(reps)+'"></label></div><div class="phases"></div><div class="eactions"><button class="btn addPhase" type="button">+ Fase nel blocco</button><button type="button" class="btn removeGroup">Rimuovi blocco</button></div>';
    groups.append(g);phases.forEach(b=>addPhase(g,b));g.querySelector('.addPhase').onclick=()=>addPhase(g);g.querySelector('.removeGroup').onclick=()=>{g.remove();summarize()};
  }
  groups.oninput=summarize;groups.onchange=summarize;
  function addBest(b={km:1,seconds:0}){
    const row=document.createElement('div');row.className='erow';
    row.innerHTML=`<label>Distanza<select class="bd">${(distances.some(([v])=>v===b.km)?distances:[...distances,[b.km,medalLabel(b.km)]].sort((x,y)=>x[0]-y[0])).map(([v,t])=>opt(v,t,b.km)).join('')}</select></label><label>Tempo<input class="bs" required placeholder="4:55" value="${clock(b.seconds)}"></label><button class="btn eclose" type="button" aria-label="Rimuovi prestazione">×</button>`;
    row.querySelector('button').onclick=()=>row.remove();q('#bestRows').append(row);
  }
  routineGroups(run.blocks||[]).forEach(g=>addGroup(g,g[0].reps));(run.bests||[]).forEach(addBest);
  const phase=(type,value,unit='min')=>({type,value,unit});
  q('#addBlock').onclick=()=>addGroup();q('#addBest').onclick=()=>addBest();
  q('#presetWalk').onclick=()=>addGroup([phase('walk',1),phase('run',3)]);
  q('#presetFast').onclick=()=>addGroup([phase('fast',800,'m')]);
  q('#presetExample').onclick=()=>{addGroup([phase('walk',1),phase('run',3)],2);addGroup([phase('walk',2)]);addGroup([phase('run',2),phase('fast',1)])};summarize();
  q('#exitEditor').onclick=()=>go('home');
  form.addEventListener('invalid',e=>{const d=e.target.closest('details');if(d)d.open=true},true);
  function fail(msg,field){q('#editorError').textContent=msg;if(field){const d=field.closest('details');if(d)d.open=true;field.setCustomValidity(msg);field.reportValidity();field.setCustomValidity('');field.focus()}return false}
  let draftWarning=false;
  function checkpoint(){
    if(!form.isConnected)return;
    const fields={};for(const name of ['title','date','km','moving','elapsed','weight','effort','caption','place'])fields[name]=f[name].value;
    const splitData=[...splitRows.querySelectorAll('.esplit')].map(row=>({km:+row.dataset.km,seconds:duration(row.querySelector('.splitPace').value)?duration(row.querySelector('.splitPace').value)*+row.dataset.km:null,elev:row.querySelector('.splitElev').value===''?null:+row.querySelector('.splitElev').value,...(isTM()&&inclineOf(row.querySelector('.splitInc'))!==null?{incline:inclineOf(row.querySelector('.splitInc'))}:{})}));
    const blocks=[...groups.children].flatMap((g,group)=>[...g.querySelectorAll('.phase')].map(row=>({group,type:row.querySelector('.bt').value,unit:row.querySelector('.bu').value,value:+row.querySelector('.bv').value,reps:+g.querySelector('.times').value,...(phasePace(row)?{pace:phasePace(row)}:{}),...(isTM()&&phaseIncline(row)!==null?{incline:phaseIncline(row)}:{})})));
    const bests=[...q('#bestRows').children].map(row=>({km:+row.querySelector('.bd').value,seconds:duration(row.querySelector('.bs').value)}));
    try{localStorage.setItem('runlog.editor.v1',JSON.stringify({fields,run:{...run,...(timeline?{actualPhases:readMarkers()}:{}),km:+f.km.value,moving:duration(f.moving.value),elapsed:duration(f.elapsed.value),points,splits:splitData,blocks,bests}}))}catch{if(!draftWarning){toast('Bozza non salvata. Verifica lo spazio disponibile nel browser.');draftWarning=true}}
  }
  form.addEventListener('input',()=>{clearTimeout(form.draftTimer);form.draftTimer=setTimeout(checkpoint,350)});
  form.addEventListener('click',()=>setTimeout(checkpoint,0));
  if(draft)toast('Bozza recuperata. Puoi continuare la compilazione.');
  form.onsubmit=e=>{
    e.preventDefault();splitsUI();const km=+f.km.value,moving=duration(f.moving.value),elapsed=f.elapsed.value.trim()?duration(f.elapsed.value):moving;
    if(!f.title.value.trim())return fail('Dai un titolo alla corsa.',f.title);
    if(!moving)return fail('Inserisci un tempo come 30:42 oppure 1:04:10.',f.moving);
    if(!elapsed||elapsed<moving)return fail('Il tempo trascorso deve includere tutto il tempo in movimento.',f.elapsed);
    const rows=[...splitRows.querySelectorAll('.esplit')],splits=[];
    if(rows.some(row=>[...row.querySelectorAll('input')].filter(x=>x.closest('label')&&getComputedStyle(x.closest('label')).display!=='none').some(x=>x.value.trim()))){
      for(const row of rows){const field=row.querySelector('.splitPace'),pace=duration(field.value.trim().replace(/\s*(?:min)?\/km$/i,'').replace(/^(\d{1,3})[.,](\d{2})$/,'$1:$2')),elevation=row.querySelector('.splitElev').value,d=+row.dataset.km;
        if(field.value.trim()&&!pace)return fail(row.querySelector('strong').textContent+' · Usa un passo come 5:19, oppure lascia vuoto questo campo.',field);
        const inc=isTM()?inclineOf(row.querySelector('.splitInc')):null;
        if(isTM()&&row.querySelector('.splitInc').value.trim()&&inc===null)return fail(row.querySelector('strong').textContent+' · Scrivi la pendenza come numero tra -5 e 30, per esempio 1 o 2,5.',row.querySelector('.splitInc'));
        splits.push({km:d,seconds:pace?Math.max(.001,Math.round(d*pace*1000)/1000):null,elev:inc!==null?Math.round(d*1000*inc/100):isTM()?null:elevation===''?null:+elevation,...(inc!==null?{incline:inc}:{})});
      }
    }
    const blocks=[...groups.children].flatMap((g,group)=>[...g.querySelectorAll('.phase')].map(row=>({group,type:row.querySelector('.bt').value,unit:row.querySelector('.bu').value,value:+row.querySelector('.bv').value,reps:+g.querySelector('.times').value,...(phasePace(row)?{pace:phasePace(row)}:{}),...(isTM()&&phaseIncline(row)!==null?{incline:phaseIncline(row)}:{})})));
    const bests=[];for(const row of q('#bestRows').children){const field=row.querySelector('.bs'),d=+row.querySelector('.bd').value,s=duration(field.value);if(!s||s>elapsed)return fail('Controlla il tempo della prestazione.',field);if(d>km+.0005)return fail('La prestazione supera la distanza dell’attività.',row.querySelector('.bd'));bests.push({km:d,seconds:s})}
    if(!isTM()&&points.length===1)return fail('Aggiungi il punto di arrivo oppure rimuovi il punto di partenza.');
    if(isTM()){points=[];run.routeBreaks=[]}
    clearTimeout(form.draftTimer);
    const preserveSamples=run.samples&&Math.abs(km-run.km)<.0001&&Math.abs(moving-run.moving)<1;
    const markers=timeline?readMarkers():null;
    if(markers&&(!markers.length||markers[0].start!==0||markers.some((p,i)=>!p.name||!Number.isInteger(p.start)||p.start>=moving||(i&&p.start<=markers[i-1].start))))return fail('Controlla i blocchi GPS: il primo parte da 0:00 e ogni altro blocco deve avere un nome e un inizio distinto prima della fine.');
    saveRun({...(markers?{actualPhases:markers}:{}),livePlan:run.livePlan||[],samples:preserveSamples?run.samples:[],pauses:preserveSamples?run.pauses:undefined,routeBreaks:(run.routeBreaks||[]).filter(i=>i<points.length),fromGPS:run.fromGPS||false,id:run.id||(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2)),title:f.title.value.trim(),caption:f.caption.value.trim(),date:f.date.value,km,moving,elapsed,weight:+f.weight.value,effort:f.effort.value,outingType:f.outingType.value,...(f.place.value==='treadmill'?{place:'treadmill'}:{}),splits,blocks,bests,points});
  };
}
