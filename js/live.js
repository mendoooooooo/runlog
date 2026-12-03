// Runlog · Registrazione GPS dal vivo
'use strict';
const liveKey='runlog.live.v1';
let liveState=null,liveWatch=null,liveTick=null,liveLock=null,liveMap=null;
function readLiveDraft(){try{const s=JSON.parse(localStorage.getItem(liveKey));if(s&&Number.isFinite(s.started)&&Number.isFinite(s.activeMs)&&Number.isFinite(s.km)&&Array.isArray(s.points)&&Array.isArray(s.samples)&&Array.isArray(s.breaks))return {...s,running:false,since:null,last:null,part:(s.part||0)+1}}catch{}return null}
function liveSeconds(){return liveState?(liveState.activeMs+(liveState.running&&liveState.since?Date.now()-liveState.since:0))/1000:0}
function saveLiveDraft(){if(!liveState)return;try{localStorage.setItem(liveKey,JSON.stringify({...liveState,activeMs:liveSeconds()*1000,running:false,since:null,last:null}))}catch{toast('Memoria insufficiente per la copia della registrazione.')}}
async function keepScreen(){try{if(document.querySelector('#keepOn')?.checked&&navigator.wakeLock&&document.visibilityState==='visible'){liveLock=await navigator.wakeLock.request('screen');document.querySelector('#lockState').textContent='Schermo mantenuto acceso'}}catch{const el=document.querySelector('#lockState');if(el)el.textContent='Il telefono ha rifiutato la richiesta.'}}
function stopLiveWatch(){if(liveWatch!==null)navigator.geolocation.clearWatch(liveWatch);liveWatch=null;if(liveLock){liveLock.release().catch(()=>{});liveLock=null}}
function pauseLive(reason='Registrazione in pausa'){
  if(!liveState?.running)return;liveState.pauseAt=Date.now();liveState.activeMs=liveSeconds()*1000;liveState.running=false;liveState.since=null;liveState.last=null;liveState.observed=null;liveState.part++;stopLiveWatch();saveLiveDraft();paintLive(reason);
}
function acceptGPS(position){
  if(!liveState?.running)return;
  const c=position.coords,now=position.timestamp||Date.now();
  if(!Number.isFinite(c.latitude)||!Number.isFinite(c.longitude)||!Number.isFinite(c.accuracy)||c.accuracy>35){paintLive('Segnale GPS debole · attendo una precisione migliore di 35 m');return}
  if(liveState.observed&&now-liveState.observed>30000){pauseLive('Segnale GPS interrotto. Premi Riprendi per continuare.');return}liveState.observed=now;
  const point=[c.latitude,c.longitude],last=liveState.last;
  liveState.accuracy=Math.round(c.accuracy);
  if(!liveState.since)liveState.since=Date.now();
  if(!last){if(liveState.points.length)liveState.breaks.push(liveState.points.length);liveState.points.push(point);liveState.samples.push({km:liveState.km,seconds:liveSeconds(),part:liveState.part});liveState.last={point,time:now};liveState.speed=0}
  else{
    const dt=(now-last.time)/1000,distance=distanceKm(last.point,point),speed=dt>0?distance*1000/dt:0;
    if(dt<=0)return;
    if(speed>12){paintLive('Salto GPS ignorato · attendo un segnale stabile');return}
    liveState.speed=c.speed!==null&&Number.isFinite(c.speed)&&c.speed>=0?c.speed:speed;
    if(distance*1000<Math.max(4,Math.min(10,c.accuracy*.35))){paintLive();return}
    liveState.km+=distance;liveState.points.push(point);liveState.samples.push({km:liveState.km,seconds:liveSeconds(),part:liveState.part});liveState.last={point,time:now};
  }
  if(liveMap?.isConnected)liveMap.setPoints(liveState.points,liveState.breaks);saveLiveDraft();paintLive('GPS attivo · precisione ±'+liveState.accuracy+' m');
}
let phaseAudio=null,lastCue='';
function enablePhaseAudio(){
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    phaseAudio??=new Audio();
    return phaseAudio.resume().catch(()=>{});
  }catch{}
}
function playPhaseCue(long){
  if(liveState?.signals===false)return;
  try{navigator.vibrate?.(long?420:95)}catch{}
  if(phaseAudio?.state!=='running')return;
  const tone=phaseAudio.createOscillator(),gain=phaseAudio.createGain(),t=phaseAudio.currentTime,end=t+(long ? .43 : .10);
  tone.frequency.value=long?960:720;
  gain.gain.setValueAtTime(.001,t);
  gain.gain.exponentialRampToValueAtTime(.17,t+.012);
  gain.gain.exponentialRampToValueAtTime(.001,end);
  tone.connect(gain);gain.connect(phaseAudio.destination);tone.start(t);tone.stop(end);
  tone.onended=()=>{tone.disconnect();gain.disconnect()};
}
function quickPhase(extra){
  const s=liveState,now=Math.floor(liveSeconds()),p=advanceLivePhase(s,now);
  if(p.end===null)return;
  if(extra)p.end+=extra;
  else{
    p.end=now;advanceLivePhase(s,now);
    if(p.start===now)s.timeline.splice(s.timeline.indexOf(p),1);
    if(s.running)playPhaseCue(true);
  }
  lastCue='';saveLiveDraft();paintLive();
}
function loggedPauses(s,now){
  if(!Array.isArray(s.pauses))return undefined;
  return s.pauseAt==null?s.pauses:[...s.pauses,{km:s.km,seconds:Math.max(0,(now-s.pauseAt)/1000)}];
}
function resumeLive(){
  if(!window.isSecureContext||!navigator.geolocation){paintLive('Il GPS richiede il sito HTTPS e il permesso di posizione del browser.');return}
  if(!liveState)liveState={started:Date.now(),pauses:[],activeMs:0,since:null,km:0,points:[],samples:[],breaks:[],part:0,last:null,speed:0,running:false};
  if(liveState.running)return;
  if(!liveState.plan){
    const plan=[];
    if(document.querySelector('#usePlan').checked){
      for(const row of document.querySelectorAll('#phaseRows .phaseLine')){
        const name=row.querySelector('.phaseName').value.trim(),field=row.querySelector('.phaseTime'),m=field.value.trim().match(/^(\d{1,3}):([0-5]\d)$/);
        if(!name||!m||!(+m[1]*60 + +m[2])){paintLive('Indica un nome e una durata positiva in min:sec per ogni fase.');row.querySelector(!name?'.phaseName':'.phaseTime').focus();return}
        plan.push({name,seconds:+m[1]*60 + +m[2]});
      }
    }
    liveState.signals=document.querySelector('#phaseSignals').checked;
    liveState.coachMessages=document.querySelector('#coachLiveEnabled').checked;
    liveState.plan=plan;document.querySelector('#planFields').disabled=true;document.querySelector('#usePlan').disabled=true;
  }
  if(liveState.signals!==false)enablePhaseAudio();
  if(liveState.pauseAt!=null){liveState.pauses=loggedPauses(liveState,Date.now());liveState.pauseAt=null}
  document.activeElement?.blur?.();
  liveState.running=true;liveState.observed=null;liveState.since=null;liveState.last=null;paintLive('Attendo il primo segnale GPS preciso…');keepScreen();window.scrollTo(0,0);
  liveWatch=navigator.geolocation.watchPosition(acceptGPS,error=>{if(!liveState?.running)return;pauseLive(error.code===1?'Posizione negata. Consenti l’accesso alla posizione nelle impostazioni del sito.':'Segnale GPS non disponibile. Spostati all’aperto e premi Riprendi.');},{enableHighAccuracy:true,maximumAge:1000,timeout:15000});
}
function advanceLivePhase(s, now){
  if(!s.timeline)s.timeline=[];
  const planned=(i,start)=>{
    const p=s.plan?.[i];
    return {name:p?.name||'Corsa libera',start,end:p?start+p.seconds:null,next:p?(i+1)%s.plan.length:0};
  };
  if(!s.timeline.length)s.timeline.push(planned(0,0));
  let p=s.timeline.at(-1);
  while(p.end!==null && now>=p.end){
    p=planned(p.next,p.end);
    s.timeline.push(p);
  }
  return p;
}
function changeLivePhase(insert){
  const s=liveState,p=advanceLivePhase(s,Math.floor(liveSeconds()));
  dialogBox(insert?'Inizia un blocco adesso':'Modifica il blocco in corso','<form method="dialog" id="changePhase" class="phaseEdit"><div class="phaseShortcuts"><button type="button" data-label="Camminata">Camminata</button><button type="button" data-label="Corsa">Corsa</button><button type="button" data-label="Sprint">Sprint</button></div><label>Tipo di blocco<input name="phaseLabel" list="phaseNames" maxlength="48" required></label><label>Durata totale · min:sec<input name="phaseDuration" placeholder="2:00" required pattern="[0-9]{1,3}:[0-5][0-9]"></label><div class="phaseShortcuts"><button type="button" data-time="1:00">1 min</button><button type="button" data-time="2:00">2 min</button><button type="button" data-time="3:00">3 min</button></div><p class="muted">'+(insert?'Al tocco su Inizia adesso si chiude il blocco corrente. Dopo questa variazione riparte la fase successiva del programma.':'La durata include il tempo già passato in questo blocco. La modifica vale solo per questa volta.')+'</p><button class="btn primary">'+(insert?'Inizia adesso':'Applica a questo blocco')+'</button></form>');
  const f=document.querySelector('#changePhase');
  const nameField=f.elements.namedItem('phaseLabel'),timeField=f.elements.namedItem('phaseDuration');
  nameField.value=insert?'Sprint':p.name;
  const length=insert?60:(p.end===null?Math.floor(liveSeconds())-p.start+60:p.end-p.start);
  timeField.value=Math.floor(length/60)+':'+String(length%60).padStart(2,'0');
  f.onclick=e=>{
    const preset=e.target.closest('button[type=button]');
    if(preset?.dataset.label)nameField.value=preset.dataset.label;
    if(preset?.dataset.time)timeField.value=preset.dataset.time;
  };
  f.onsubmit=e=>{
    e.preventDefault();
    const now=Math.floor(liveSeconds()),current=advanceLivePhase(s,now),name=nameField.value.trim();
    const [m,sec]=timeField.value.split(':').map(Number),duration=m*60+sec;
    if(!name||!duration)return toast('Indica nome e durata positiva.');
    if(!insert && current!==p){modal.close();paintLive();return toast('Il blocco è terminato. Puoi correggerlo nel riepilogo.')}
    if(!insert && current.start+duration<=now)return toast('La durata deve superare il tempo già corso nel blocco.');
    if(insert){
      const extra={name,start:now,end:now+duration,next:current.next};
      if(current.start===now)s.timeline.pop();
      s.timeline.push(extra);
    }else {
      if(name.toLowerCase()!==current.name.toLowerCase()){
        const match=s.plan.findIndex(phase=>phase.name.trim().toLowerCase()===name.toLowerCase());
        if(match>=0)current.next=(match+1)%s.plan.length;
      }
      current.name=name;current.end=current.start+duration;
    }
    saveLiveDraft();modal.close();paintLive();
  };
}
function actualPhases(s,total){
  advanceLivePhase(s,total);
  return s.timeline.filter(p=>p.start<total).map(({name,start})=>({name,start}));
}
function coachLiveMessage(s,seconds,phase){
  if(!s?.coachMessages||!s.running||!s.since)return null;
  const memory=s.coachCueState||(s.coachCueState={km:0,phase:null,lastAt:-180,reminder:0});
  const km=Math.floor(s.km);
  const changed=phase&&phase.start!==memory.phase;
  memory.phase=phase?.start;
  let text='';
  if(km>memory.km){
    memory.km=km;
    text='Hai completato '+km+' km. Passo medio '+fmtPace(seconds/s.km)+' al km.';
  }else if(changed&&phase&&seconds-memory.lastAt>=180){
    text=/cammin|recuper/i.test(phase.name)?'Ora recupera. Cammina e valuta come ti senti prima di ripartire.':'Riparti con un ritmo che senti controllato.';
  }else if(seconds>=180&&seconds-memory.lastAt>=300){
    const prompts=['Controlla come ti senti. Puoi allungare il recupero con +30 s.','Se la fatica aumenta, passa al cammino con Modifica blocco.','Cerca un ritmo regolare. Alla fine annota come sono andati gli ultimi blocchi.'];
    text=prompts[memory.reminder%prompts.length];memory.reminder++;
  }
  if(!text||seconds-memory.lastAt<60)return null;
  memory.lastAt=seconds;
  return text;
}
function paintCoachMessage(root,s,seconds,phase){
  const box=root.querySelector('#liveCoachNote');
  if(!box)return;
  if(!s?.coachMessages||!s.running){box.hidden=true;return}
  const message=coachLiveMessage(s,seconds,phase);
  if(message){box.querySelector('span').textContent=message;box.dataset.until=String(seconds+18);box.hidden=false}
  else if(seconds>=Number(box.dataset.until||0))box.hidden=true;
}
function paintLive(message){
  const root=document.querySelector('#livePanel');if(!root)return;
  const s=liveState,seconds=liveSeconds();
  const ready=Array.isArray(s?.plan);
  root.classList.toggle('raceMode',ready);
  root.querySelector('#liveSetup').hidden=ready;
  root.querySelector('#liveDashboard').hidden=!ready;
  root.querySelector('#startLive').hidden=!!s?.running;
  root.querySelector('#pauseLive').hidden=!s?.running;
  root.querySelector('#finishLive').hidden=!ready;
  if(ready){
    if(!liveMap?.isConnected)liveMap=mountMap(root.querySelector('#liveMap'),s.points,false,()=>{},{breaks:s.breaks});
    root.querySelector('#sessionTitle').textContent=s.running?'Corsa in corso':'Corsa in pausa';
    const previous=s.timeline?.at(-1);
    const p=advanceLivePhase(s,Math.floor(seconds)),timed=p.end!==null;
    root.querySelector('#quickPhase').hidden=!timed;
    if(s.running&&s.since){
      const left=Math.ceil(p.end-seconds),cue=p.start+'/'+p.end+'/'+left;
      if(previous&&previous!==p)playPhaseCue(true);
      else if(timed&&left>=1&&left<=3&&cue!==lastCue)playPhaseCue(false);
      lastCue=cue;
    }
    paintCoachMessage(root,s,seconds,p);
    root.querySelector('#phaseNow').textContent=p.name;
    root.querySelector('#phaseClock').hidden=!timed;
    const progress=root.querySelector('#phaseProgress');
    progress.hidden=!timed;
    if(timed){
      root.querySelector('#phaseRemaining').textContent=fmtTime(Math.ceil(p.end-seconds));
      progress.value=(seconds-p.start)/(p.end-p.start);
    }
  }
  root.querySelector('#liveDistance').textContent=numberIT(s?.km||0);root.querySelector('#liveTime').textContent=fmtTime(seconds);root.querySelector('#liveElapsed').textContent=fmtTime(s?(Date.now()-s.started)/1000:0);root.querySelector('#livePace').textContent=s?.km>0?fmtPace(seconds/s.km):'—';root.querySelector('#liveSpeed').textContent=s?.running?numberIT((s.speed||0)*3.6):'0';
  root.querySelector('#startLive').textContent=s?.running?'In registrazione…':s?'Riprendi':'Avvia GPS';root.querySelector('#startLive').disabled=!!s?.running;root.querySelector('#pauseLive').disabled=!s?.running;root.querySelector('#finishLive').disabled=!(s?.km>0&&seconds>0);root.querySelector('#discardLive').hidden=!s||s.running;if(message)root.querySelector('#liveStatus').textContent=message;
}
function showLive(){
  if(!liveState)liveState=readLiveDraft();
  app.innerHTML=`<section class="panel" id="livePanel">
    <div id="liveSetup"><span class="eyebrow">Outdoor / GPS</span><h1>La tua corsa, dal vivo.</h1><p class="muted">Consenti la posizione precisa. Mantieni questa pagina visibile e lo schermo acceso. Se cambi app o blocchi il telefono, la registrazione va in pausa. Il tempo attivo usa le pause manuali e può includere brevi soste.</p><div class="liveSettings"><label class="liveSetting"><span class="settingIcon" aria-hidden="true">☀</span><span><b>Mantieni acceso lo schermo</b><small>Tieni visibili tempo e passo mentre corri.</small></span><input class="liveToggle" id="keepOn" type="checkbox" checked></label><small id="lockState" role="status"></small><div class="liveSetting"><span class="settingIcon" aria-hidden="true">↻</span><label for="usePlan"><b>Intervalli guidati</b><small>Alterna le fasi con un conto alla rovescia.</small></label><input class="liveToggle" id="usePlan" type="checkbox" aria-controls="planFields"></div><label class="liveSetting"><span class="settingIcon" aria-hidden="true">♫</span><span><b>Avvisi cambio blocco</b><small>Tre bip prima del cambio e uno lungo al via. Vibrazione sui dispositivi compatibili.</small></span><input id="phaseSignals" class="liveToggle" type="checkbox" checked></label><label class="liveSetting"><span class="settingIcon" aria-hidden="true">✦</span><span><b>Messaggi del coach durante la corsa</b><small>Brevi messaggi sulla mappa con chilometri, recuperi e suggerimenti. Puoi chiuderli con ×. Scelta valida per questa registrazione.</small></span><input id="coachLiveEnabled" class="liveToggle" type="checkbox"></label><fieldset id="planFields" hidden><legend>La tua sequenza</legend><div id="phaseRows"></div><button class="btn" id="morePhase" type="button">+ Aggiungi fase</button><small>Al termine, la sequenza riparte dalla prima fase.</small></fieldset></div></div>
    <div id="liveDashboard" hidden>
      <header class="liveHead"><span class="eyebrow">Runlog / Live GPS</span><h1 id="sessionTitle">Corsa in corso</h1></header>
      <div id="liveMap" aria-label="Mappa del percorso GPS"></div><aside id="liveCoachNote" hidden style="position:absolute;top:60px;left:16px;right:16px;z-index:8;padding:12px 14px;border-radius:14px;background:#193b2a;color:#fff;box-shadow:0 8px 20px #0003;max-width:480px;margin:auto"><span role="status" aria-live="polite"></span><button type="button" id="dismissCoachNote" aria-label="Chiudi messaggio del coach" style="float:right;background:transparent;color:white;border:0;font-size:22px">×</button></aside>
      <div class="liveMetrics"><div><small>Distanza · km</small><strong id="liveDistance">0</strong></div><div><small>Tempo attivo</small><strong id="liveTime">0:00</strong></div><div><small>Passo medio · min/km</small><strong id="livePace">—</strong></div><div><small>Velocità · km/h</small><strong id="liveSpeed">0</strong></div><div><small>Tempo trascorso</small><strong id="liveElapsed">0:00</strong></div></div>
      <section class="phaseCard"><div><span class="eyebrow">Blocco in corso</span><h2 id="phaseNow"></h2></div>
        <div id="phaseClock"><strong id="phaseRemaining"></strong><small>rimanenti</small></div>
        <progress id="phaseProgress" aria-label="Avanzamento del blocco" max="1"></progress>
        <div id="quickPhase"><button class="btn" data-extra="30">+30 s</button><button class="btn" data-extra="60">+1 min</button><button class="btn" data-extra="90">+1:30</button><button class="btn" data-extra="0">Successivo ›</button></div>
        <div id="phaseActions"><button class="btn" id="editCurrent">Modifica blocco</button><button class="btn primary" id="insertCurrent">+ Blocco adesso</button></div>
      </section>
    </div>
    <p id="liveStatus" role="status">${liveState?'Copia recuperata. Premi Riprendi oppure rivedi l’attività.':'Pronto quando vuoi.'}</p>
    <div class="eactions"><button class="btn primary" id="startLive">Avvia GPS</button><button class="btn" id="pauseLive">Pausa</button><button class="btn" id="finishLive">Termina</button><button class="btn" id="discardLive">Scarta registrazione</button></div>
  </section>`;
  document.querySelector('#coachLiveEnabled').checked=liveState?.coachMessages===true;
  document.querySelector('#dismissCoachNote').onclick=()=>{document.querySelector('#liveCoachNote').hidden=true;document.querySelector('#liveCoachNote').dataset.until='0'};
  document.querySelector('#quickPhase').onclick=e=>{const b=e.target.closest('[data-extra]');if(b)quickPhase(Number(b.dataset.extra))};
  document.querySelector('#editCurrent').onclick=()=>changeLivePhase(false);document.querySelector('#insertCurrent').onclick=()=>changeLivePhase(true);
  const toggle=document.querySelector('#usePlan'),fields=document.querySelector('#planFields'),rows=document.querySelector('#phaseRows');
  function addPhase(name,time){
    const row=document.createElement('div');row.className='phaseLine';row.innerHTML='<label>Fase<input class="phaseName" list="phaseNames" maxlength="48"></label><label>Min:sec<input class="phaseTime" placeholder="1:00" maxlength="6"></label><button class="btn" type="button" aria-label="Rimuovi fase">×</button>';
    row.querySelector('.phaseName').value=name;row.querySelector('.phaseTime').value=time;rows.append(row);
    row.querySelector('button').onclick=()=>{row.remove();if(!rows.children.length){toggle.checked=false;fields.hidden=true}};
  }
  rows.insertAdjacentHTML('afterend','<datalist id="phaseNames"><option>Camminata</option><option>Corsa</option><option>Sprint</option><option>Recupero</option></datalist>');
  const coachPlan=typeof takeCoachLivePlan==='function'?takeCoachLivePlan():null;if(coachPlan&&liveState)toast('C’è una registrazione da riprendere: la seduta del coach non è stata caricata.');
  const presetPlan=liveState?null:coachPlan;
  toggle.checked=!!(liveState?.plan?.length||presetPlan?.length);fields.hidden=!toggle.checked;fields.disabled=toggle.disabled=Array.isArray(liveState?.plan);
  for(const phase of liveState?.plan||presetPlan||[])addPhase(phase.name,fmtTime(phase.seconds));
  toggle.onchange=()=>{fields.hidden=!toggle.checked;if(toggle.checked&&!rows.children.length){addPhase('Camminata','1:00');addPhase('Corsa','2:00')}};
  document.querySelector('#morePhase').onclick=()=>{addPhase('Corsa','1:00');rows.lastChild.querySelector('input').focus()};
  liveMap=null;
  document.querySelector('#keepOn').onchange=async e=>{if(e.target.checked&&liveState?.running)await keepScreen();else if(liveLock){await liveLock.release();liveLock=null;document.querySelector('#lockState').textContent=''}};const signals=document.querySelector('#phaseSignals');
  let reminded=false;
  function soundReminder(startAfter){
    reminded=true;
    dialogBox('Controlla il suono','<p>Se il telefono è in silenzioso, disattiva la modalità silenziosa e controlla il volume. Premi Prova bip per verificare che si senta.</p><button class="btn" id="tryCue">Prova bip</button> <button class="btn primary" id="cueDone">'+(startAfter?'Avvia GPS':'Fatto')+'</button>');
    document.querySelector('#tryCue').onclick=async()=>{await enablePhaseAudio();playPhaseCue(false)};
    document.querySelector('#cueDone').onclick=()=>{modal.close();if(startAfter)resumeLive()};
  }
  signals.onchange=()=>{if(signals.checked)soundReminder(false)};
  document.querySelector('#startLive').onclick=()=>{if(signals.checked&&!reminded&&!liveState?.plan)soundReminder(true);else resumeLive()};document.querySelector('#pauseLive').onclick=()=>pauseLive();
  document.querySelector('#finishLive').onclick=()=>{const pauses=loggedPauses(liveState,Date.now());pauseLive();showEditor({title:'Corsa GPS',caption:'Registrata con Runlog GPS',date:dayKey(new Date(liveState.started)),km:Math.round(liveState.km*1000)/1000,moving:Math.round(liveSeconds()),elapsed:Math.max(Math.round(liveSeconds()),Math.round((Date.now()-liveState.started)/1000)),weight:runs[0]?.weight||'',effort:'medium',points:liveState.points,samples:liveState.samples,pauses,routeBreaks:liveState.breaks,splits:liveSplits(liveState),blocks:[],bests:[],fromGPS:true,actualPhases:actualPhases(liveState,Math.round(liveSeconds())),livePlan:liveState.plan||[]})};
  document.querySelector('#discardLive').onclick=()=>{dialogBox('Scartare la registrazione GPS?','<p>La registrazione in corso verrà rimossa.</p><div class="confirmActions"><button class="btn" onclick="modal.close()">Annulla</button><button class="btn danger" id="discardLiveConfirmed">Scarta</button></div>');document.querySelector('#discardLiveConfirmed').onclick=()=>{pauseLive();liveState=null;localStorage.removeItem(liveKey);modal.close();showLive()}};
  clearInterval(liveTick);liveTick=setInterval(()=>{if(!document.querySelector('#livePanel')){clearInterval(liveTick);return}paintLive();if(liveState?.running)saveLiveDraft()},1000);paintLive();window.scrollTo(0,0);
}
function liveSplits(s){
  const splits=[];let prior=0;
  for(let boundary=1;boundary<=s.km;boundary++){
    const i=s.samples.findIndex(p=>p.km>=boundary);if(i<=0)continue;const a=s.samples[i-1],b=s.samples[i];if(a.part!==b.part||b.km<=a.km)continue;
    const seconds=a.seconds+(b.seconds-a.seconds)*(boundary-a.km)/(b.km-a.km);splits.push({km:1,seconds:seconds-prior,elev:null});prior=seconds;
  }
  const remainder=Math.round((s.km%1)*1000)/1000;if(remainder>.0001)splits.push({km:remainder,seconds:Math.max(.001,liveSeconds()-prior),elev:null});return splits;
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&liveState?.running)pauseLive('Pagina passata in secondo piano. La corsa è in pausa. Premi Riprendi per continuare.');});
window.addEventListener('beforeunload',e=>{if(liveState?.running){saveLiveDraft();e.preventDefault();e.returnValue=''}});
