// Runlog · Attività e statistiche
'use strict';
const logStats = (() => {
  const fmt = (n, digits=2) => Number(n).toLocaleString('it-IT',{maximumFractionDigits:digits});
  const dist = [0.1,0.4,0.8,0.804672,1,1.609344,2,3,5,10,21.0975,42.195];
  const distName = ['100 m','400 m','800 m','½ miglio','1 km','1 miglio','2 km','3 km','5 km','10 km','Mezza maratona','Maratona'];
  const ordered = () => [...runs].sort((a,b)=>b.date.localeCompare(a.date));
  const localDate = s => new Date(s+'T12:00:00');
  const dayLabel = s => localDate(s).toLocaleDateString('it-IT',{day:'numeric',month:'short'});
  let month, selected, metric='km', target=1;
  const css = `<style>
  .ls{color:#181b17}.ls h1{font-size:clamp(2.8rem,7vw,6rem);line-height:.94;letter-spacing:-.075em;margin:.3em 0}.ls h2{font-size:clamp(1.5rem,3vw,2.2rem);line-height:1.1;letter-spacing:-.05em;margin:10px 0 18px}.ls h3{font-size:1.1rem;line-height:1.2;margin:5px 0}.ls p{line-height:1.5}.ls .lsgrid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:16px}.ls .panel{min-width:0;margin-bottom:16px}.ls .lshero{margin:38px 0 26px}.ls .lsnums{display:grid;grid-template-columns:repeat(4,1fr);background:#20251f;color:#fff;border-radius:20px;margin:20px 0;padding:22px 10px}.lsnums>div{padding:6px 15px;border-right:1px solid #50564e}.lsnums>div:last-child{border:0}.lsnums small,.lsnums strong{display:block}.lsnums small{color:#c6cabe}.lsnums strong{font-size:clamp(1.6rem,4vw,3.4rem);letter-spacing:-.065em;line-height:1.2}.lsnums div:first-child strong{color:#ceff52}.ls .lshead{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.ls .lsbtn,.ls select{background:#eeeFE6;border:1px solid #d7dacf;border-radius:10px;color:#181b17;font:inherit;font-size:.84rem;font-weight:650;padding:10px 12px;cursor:pointer}.ls .lsbtn[aria-pressed=true]{background:#21271e;color:white}.ls .chartwrap{overflow-x:auto}.ls svg.chart{width:100%;height:auto;min-width:280px;display:block}.ls .cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:3px;text-align:center}.ls .cal small{font-size:.68rem;color:#55594f;margin:8px 0}.ls .cal button{background:transparent;border:1px solid transparent;min-height:38px;padding:2px;border-radius:8px;color:inherit;font:inherit;font-size:.8rem;cursor:pointer}.ls .cal button.has{background:#ddf3b4;font-weight:750}.ls .cal button[aria-pressed=true]{border:2px solid #292f26}.ls .cal button.today{text-decoration:underline;text-underline-offset:4px}.ls .daybox{border-top:1px solid #d9dcce;margin-top:14px;padding-top:12px}.ls .daymap{height:210px;position:relative;overflow:hidden;border-radius:12px;margin-top:9px}.ls .daymap .run-map{height:100%;min-height:0}.ls .lsmedal{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:10px;align-items:center;border-top:1px solid #d5d9ce;padding:13px 0}.ls .coin{display:grid;place-items:center;width:32px;height:32px;border-radius:50%;font-weight:bold;border:1px solid #959d85}.ls .coin.gold{background:#f8df82}.ls .coin.silver{background:#dae2e5}.ls .coin.bronze{background:#e6bf9e}.ls .lslink{background:none;border:0;text-align:left;padding:0;cursor:pointer;font:inherit;color:inherit;overflow-wrap:anywhere}.ls .lsmeta{display:block;font-size:.75rem;color:#5b6356}.ls .lsnote{font-size:.85rem;color:#54604f}.ls .coach{background:#e7f2cf}.ls .projection{border-top:1px solid #c3d1ae;margin-top:18px;padding-top:15px}.ls .lsbadge{display:inline-block;padding:5px 9px;background:#26331e;color:#e5ffb7;border-radius:20px;font-size:.7rem;font-weight:700}.ls .lsrow{margin-top:8px}.ls .empty{padding:14px 0;color:#586152}.ls button:focus-visible,.ls select:focus-visible{outline:3px solid #62841e;outline-offset:2px}
  @media(max-width:760px){.ls .lsgrid{grid-template-columns:minmax(0,1fr);gap:0}.ls .lsnums{grid-template-columns:1fr 1fr;padding:10px}.lsnums>div{border:0;padding:10px}.ls .lshero{margin:24px 0}.ls .cal button{min-height:40px}}
  </style>`;
  function medals(){
    const ranked=medalRanking(target);
    document.querySelector('#lsPodium').innerHTML=[0,1,2].map((i)=>{
      const item=ranked[i];return `<div class="lsmedal"><span class="coin ${['gold','silver','bronze'][i]}">${i+1}</span>${item?`<button class="lslink" data-rank="${i}">${esc(item.r.title)}<small class="lsmeta">${dayLabel(item.r.date)}</small></button><strong>${fmtTime(item.s)}</strong>`:'<span class="lsmeta">Nessuna prestazione disponibile</span><span>—</span>'}</div>`;
    }).join('');
    document.querySelectorAll('[data-rank]').forEach(b=>b.onclick=()=>openRun(ranked[+b.dataset.rank].r.id));
  }
  function calendar(){
    const box=document.querySelector('#lsCalendar'),now=dayKey(new Date()), items=ordered(), days=new Set(items.map(r=>r.date));
    const year=month.getFullYear(),m=month.getMonth(), offset=(new Date(year,m,1).getDay()+6)%7;
    const label=month.toLocaleDateString('it-IT',{month:'long',year:'numeric'});
    box.innerHTML=`<div class="lshead"><h3 style="text-transform:capitalize">${label}</h3><div><button class="lsbtn" data-shift="-1" aria-label="Mese precedente">‹</button> <button class="lsbtn" data-shift="1" aria-label="Mese successivo">›</button></div></div><div class="cal">${['L','M','M','G','V','S','D'].map(x=>'<small>'+x+'</small>').join('')}${'<span></span>'.repeat(offset)}${Array.from({length:new Date(year,m+1,0).getDate()},(_,i)=>{
      const d=dayKey(new Date(year,m,i+1));return `<button class="${days.has(d)?'has':''} ${d===now?'today':''}" aria-label="${dayLabel(d)}${days.has(d)?', allenamento registrato':''}" aria-pressed="${selected===d}" data-day="${d}">${i+1}</button>`}).join('')}</div><div id="lsDay" class="daybox"></div>`;
    box.querySelectorAll('[data-shift]').forEach(b=>b.onclick=()=>{month=new Date(year,m+Number(b.dataset.shift),1);selected=null;calendar()});
    box.querySelectorAll('[data-day]').forEach(b=>b.onclick=()=>{selected=b.dataset.day;calendar()});
    const list=items.filter(r=>r.date===selected), dest=box.querySelector('#lsDay');
    dest.innerHTML=selected?`<span class="eyebrow">${dayLabel(selected)}</span>`:'';
    if(!list.length){dest.innerHTML+=`<p class="lsnote">${selected?'Nessuna corsa in questa data.':'Tocca una data evidenziata per rivedere il percorso.'}</p>`;return}
    list.forEach(r=>{const div=document.createElement('div');div.className='lsrow';div.innerHTML=activityRow(r)+`<small class="lsmeta">${fmt(r.km)} km · ${fmtTime(r.moving)} · ${fmtPace(r.moving/r.km)} /km</small>`;dest.append(div);
      if(r.points?.length){const map=document.createElement('div');map.className='daymap';div.append(map);mountMap(map,r.points,false,()=>{},{breaks:r.routeBreaks||[]})}
      else div.insertAdjacentHTML('beforeend','<small class="lsmeta">Percorso non registrato</small>');
    });
  }
  function chart(){
    const last=ordered().slice(0,10).reverse(),el=document.querySelector('#lsChart');
    document.querySelectorAll('[data-metric]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.metric===metric));
    if(!last.length){el.innerHTML='<p class="empty">La prima corsa farà comparire qui la sua distanza e durata.</p>';return}
    const isKm=metric==='km', vals=last.map(r=>isKm?r.km:r.moving/60), max=Math.max(...vals,1),w=600,h=200,step=530/last.length,bar=Math.min(42,step*.57);
    el.innerHTML=`<div class="chartwrap"><svg class="chart" viewBox="0 0 ${w} ${h}" aria-label="Ultimi allenamenti, ${isKm?'chilometri':'minuti in movimento'}" role="group">${[0,.5,1].map(y=>`<path d="M48 ${158-y*126}H585" stroke="#d9ddcf" stroke-dasharray="4 4"/><text x="40" y="${162-y*126}" text-anchor="end" font-size="12" fill="#65705d">${fmt(max*y,1)}</text>`).join('')}${last.map((r,i)=>{const x=50+(i+.5)*step,ht=126*vals[i]/max;return `<g data-chart-index="${i}" role="button" tabindex="0"><title>${esc(r.title)} · ${dayLabel(r.date)} · ${fmt(vals[i],1)} ${isKm?'km':'min'}</title><rect x="${x-bar/2}" y="${158-ht}" width="${bar}" height="${ht}" rx="4" fill="${i===last.length-1?'#8cb52a':'#536345'}"/><text x="${x}" y="${150-ht}" text-anchor="middle" font-size="12">${fmt(vals[i],1)}</text><text x="${x}" y="180" text-anchor="middle" font-size="12">${r.date.slice(8)}/${r.date.slice(5,7)}</text></g>`}).join('')}</svg></div><p class="chartReadout" aria-live="polite"></p>`;
    bindChart(el,i=>{
      const r=last[i];
      el.querySelectorAll('[data-chart-index]').forEach(bar=>bar.classList.toggle('selectedBar',Number(bar.dataset.chartIndex)===i));
      el.querySelector('.chartReadout').textContent=r.title+' · '+dayLabel(r.date)+' · '+r.km.toLocaleString('it-IT')+' km · '+fmtTime(r.moving)+' · '+fmtPace(r.moving/r.km)+' min/km';
    });
  }
  function median(values){
    const v=[...values].sort((a,b)=>a-b),mid=Math.floor(v.length/2);
    return v.length?(v[mid]+v[Math.floor((v.length-1)/2)])/2:0;
  }
  function sessionProfile(r){
    const phases=r.actualPhases?.length?r.actualPhases.map((p,i)=>{
      const name=p.name.toLowerCase();
      const type=/cammin|recuper|pausa|riposo/.test(name)?'walk':/sprint|scatt|allungo/.test(name)?'fast':/corsa libera/.test(name)?'unknown':/cors|run/.test(name)?'run':'unknown';
      return {type,reps:1,sec:(r.actualPhases[i+1]?.start??r.moving)-p.start};
    }):(r.blocks||[]).map(b=>({type:b.type==='rest'?'walk':b.type,reps:Math.max(1,Number(b.reps)||1),sec:b.unit==='min'?b.value*60:0}));
    const times=type=>phases.filter(p=>p.type===type&&p.sec>0).map(p=>p.sec);
    function typical(type){
      const groups=phases.filter(p=>p.type===type&&p.sec>0).sort((a,b)=>a.sec-b.sec);
      const total=groups.reduce((n,p)=>n+p.reps,0);
      let sum=0;
      for(const p of groups){sum+=p.reps;if(sum>=total/2)return p.sec}
      return 0;
    }
    return {r,run:typical('run'),walk:typical('walk'),longest:Math.max(0,...times('run')),mixed:phases.some(p=>p.type==='walk'),fast:phases.some(p=>p.type==='fast')};
  }
  function warmupRow(seconds){
    return '<li><b>Riscaldamento · '+fmtTime(seconds)+'</b><br>'+fmtTime(Math.round(seconds*.75))+' di corsa blanda, poi '+fmtTime(seconds-Math.round(seconds*.75))+' di marcia sul posto sollevando leggermente le ginocchia.</li>';
  }
  function workoutPhases(objective,total,run,walk,limited,staged,warming=false){
    total=Math.max(3,Math.round(total));
    const warm=warming?Math.min(120,Math.floor(total*.2)):0;
    const main=total-warm,alternating=walk>0;
    const rows=[];
    function segment(seconds,label){
      let work,rest,action;
      if(objective==='speed'){
        work=Math.min(Math.max(30,run||120),seconds);
        rest=alternating?walk:60;
        const finish=Math.min(limited?15:25,Math.floor(work/3));
        action=' di corsa: '+fmtTime(work-finish)+' facili, poi '+fmtTime(finish)+(limited?' aumentando appena il ritmo, con falcata naturale':' accelerando gradualmente fino a un ritmo brillante e controllato');
      }else if(objective==='steady'){
        work=Math.max(15,run||120);rest=walk;action=' al ritmo abituale';
      }else{
        work=alternating?Math.max(15,run+(limited?0:15)):seconds;
        rest=walk;action=' di corsa comoda';
      }
      let instruction;
      if(!rest&&objective!=='speed'){
        instruction=objective==='steady'?'Due tratti allo stesso passo, con controllo a '+fmtTime(Math.floor(seconds/2))+'.':'Un tratto continuo a ritmo facile. Annota quando senti il bisogno di camminare.';
      }else{
        const recovery=alternating?' di cammino':' di corsa molto facile';
        const count=Math.floor(seconds/(work+rest)),remaining=seconds-count*(work+rest);
        instruction=count?count+' × ('+fmtTime(work)+action+' + '+fmtTime(rest)+recovery+'). ':'';
        if(remaining&&objective==='speed'&&!count)instruction+='Corri facile per '+fmtTime(remaining)+'.';
        else if(remaining)instruction+=count?'Chiudi con '+fmtTime(remaining)+' facili.':'Esegui '+fmtTime(Math.min(work,remaining))+action+(remaining>work?', poi '+fmtTime(remaining-work)+recovery:'')+'.';
      }
      rows.push([seconds,label,instruction]);
    }
    if(staged&&main>=120){segment(Math.floor(main/2),'Prima tappa');segment(Math.ceil(main/2),'Seconda tappa · se hai margine')}
    else segment(main,'Allenamento');
    return '<ol class="coachSteps">'+(warm?warmupRow(warm):'')+rows.map(([time,label,cue])=>'<li><b>'+label+' · '+fmtTime(time)+'</b><br>'+cue+'</li>').join('')+'</ol>';
  }
  function coaching(list,feeling='normal',objective='endurance',mode='auto',budget=0,terrain='usual',route=0,staged=false,previous='usual',legs='fresh',warming=false,pauseCause='unknown'){
    const today=dayKey(new Date());
    list=list.filter(r=>r.date<=today&&Number.isFinite(r.km)&&r.km>0&&Number.isFinite(r.moving)&&r.moving>0).sort((a,b)=>b.date.localeCompare(a.date));
    if(feeling==='stop')return '<h3>Oggi scegli il riposo</h3><p>Hai indicato di non sentirti pronto per correre. Rivaluta la proposta quando ti sentirai recuperato.</p>';
    const names={improve:'Prova a migliorare',speed:'Ritmo e coordinazione',steady:'Ripeti il tuo ritmo',endurance:'Autonomia nella corsa'};
    const extraLoad=legs==='loaded'||previous==='unfinished'||pauseCause==='fatigue';
    if(!list.length){
      const minutes=Math.min(budget||20,mode==='short'||feeling==='tired'||extraLoad?10:15);
      return '<small>PRIMA USCITA · PROPOSTA INIZIALE</small><h2>'+names[objective]+'</h2>'+workoutPhases(objective==='speed'&&(extraLoad||feeling==='tired')?'steady':objective,minutes*60,60,60,true,staged,warming)+'<p>Il diario è vuoto. Questi tempi sono un punto di partenza. Registra i blocchi completati e la fatica per personalizzare la prossima proposta.</p>';
    }
    const last=list[0],age=r=>Math.round((localDate(dayKey(new Date()))-localDate(r.date))/86400000);
    const recent=list.filter(r=>age(r)>=0&&age(r)<=42).slice(0,6);
    const history=(recent.length?recent:[last]).map(sessionProfile),latest=history[0].r;
    const baseline=Math.min(latest.km,median(history.map(p=>p.r.km)));
    const hard=history.slice(0,3).filter(p=>p.r.effort==='hard').length;
    const easy=history.filter(p=>p.r.effort==='easy').length;
    const gap=age(latest)>10,loaded=history.length>1&&latest.km>1.3*median(history.slice(1).map(p=>p.r.km));
    const week=(offset)=>list.filter(r=>age(r)>=offset&&age(r)<offset+7).reduce((sum,r)=>sum+r.moving/60,0);
    const pastWeeks=[7,14,21].map(week);
    const rising=pastWeeks.filter(n=>n>0).length>=2&&week(0)>1.25*median(pastWeeks.filter(n=>n>0));
    const lastProfile=history[0];
    const stopTime=latest.pauses?.reduce((n,p)=>n+p.seconds,0)||0;
    const interrupted=pauseCause!=='external'&&stopTime>latest.moving*.12;
    const uphill=(latest.splits||[]).reduce((n,p)=>n+Math.max(0,p.elev||0),0)/latest.km>20;
    const similar=history.slice(1).filter(p=>p.mixed===lastProfile.mixed&&p.fast===lastProfile.fast&&Math.abs(p.r.km/latest.km-1)<.25);
    const slower=similar.length>=2&&!uphill&&latest.moving/latest.km>1.1*median(similar.map(p=>p.r.moving/p.r.km));
    const previousSimilar=similar[0];
    const effortLevel={easy:1,medium:2,hard:3};
    const knownEffort=Boolean(effortLevel[latest.effort]);
    const moreEffort=previousSimilar&&effortLevel[latest.effort]>effortLevel[previousSimilar.r.effort];
    const consecutive=history.length>=3&&new Set(history.slice(0,3).map(p=>p.r.date)).size===3&&age(history[2].r)-age(latest)<=2;
    const signals=[];
    if(gap)signals.push('L’ultima uscita risale a '+age(latest)+' giorni fa.');
    if(moreEffort)signals.push('A distanza simile hai segnato più fatica che nella seduta precedente.');
    if(consecutive)signals.push('Hai corso per tre giorni consecutivi.');
    if(rising)signals.push('I minuti di questa settimana superano il tuo volume recente.');
    if(loaded)signals.push('L’ultima distanza è cresciuta di oltre il 30% rispetto alla mediana delle precedenti.');
    if(slower)signals.push('Il passo è calato su uscite di distanza e struttura simili.');
    if(stopTime>0&&pauseCause==='external')signals.push('Hai attribuito le soste a cause esterne: per il confronto uso il tempo in movimento.');
    if(interrupted&&pauseCause==='unknown')signals.push('Le soste pesano sul confronto e il diario non ne specifica la causa.');
    if(!knownEffort)signals.push('Manca la fatica dell’ultima seduta: il passo da solo è un riferimento parziale.');
    if(history.length===1)signals.push('C’è una sola uscita di riferimento.');
    const holdProgress=Boolean(moreEffort||consecutive||!knownEffort||rising||loaded||slower||interrupted);
    const signalNote=signals.length?'<p>'+signals.join(' ')+'</p>':'';
    const quality=lastProfile.fast||uphill;
    const hold=holdProgress||rising||interrupted||quality||slower||objective==='steady';
    const easier=extraLoad||feeling==='tired'||gap||latest.effort==='hard'||hard>=2;
    const ready=feeling!=='moderate'&&!hold&&!easier&&!loaded&&latest.effort==='easy'&&easy>=2&&hard===0;
    const mixed=history.filter(p=>p.mixed&&p.run&&p.walk);
    const useIntervals=history[0].mixed||(!history[0].run&&mixed.length>=history.length/2);
    const reference=mixed.slice(0,3);
    const baseRun=reference[0]?.run||120;
    const baseWalk=reference[0]?.walk||60;
    const continuous=ready&&useIntervals&&reference.length>=2&&reference.filter(p=>p.longest>=480&&p.walk<=p.run/3&&p.r.effort!=='hard').length>=2;
    let goal=baseline*(age(latest)>28 ? .55 : easier ? .8 : 1),title,session,follow;
    const reason=pauseCause==='fatigue'?'Hai indicato di esserti fermato per fatica.':extraLoad?(legs==='loaded'?'Hai indicato un lavoro recente sulle gambe.':'Nell’ultima seduta hai interrotto i blocchi prima del previsto.'):feeling==='tired'?'Oggi segnali gambe stanche.':gap?'È passato un po’ di tempo dall’ultima uscita.':latest.effort==='hard'?'Hai segnato l’ultima uscita come impegnativa.':hard>=2?'Due delle ultime uscite sono state impegnative.':rising?'Negli ultimi sette giorni hai accumulato '+fmt(week(0),0)+' minuti, sopra il tuo volume settimanale recente.':interrupted?'L’ultima uscita include pause rilevanti. Il diario non ne indica la causa: prima di aumentare, verifica come va una seduta regolare.':quality?'L’ultima uscita includeva tratti veloci o salite: per la prossima privilegia un ritmo facile.':slower?'Il passo è stato più lento delle uscite recenti di distanza simile. Verifica le sensazioni prima di aumentare.':objective==='steady'?'Hai scelto di consolidare il ritmo attuale.':loaded?'L’ultima distanza è già aumentata rispetto alle precedenti.':ready?'Hai registrato almeno due uscite facili e nessuna delle ultime tre è stata impegnativa.':'Conviene verificare come rispondi a un altro allenamento a carico simile.';
    if(objective==='improve'){
      const reference=lastProfile.mixed&&lastProfile.run&&lastProfile.walk?lastProfile:null;
      const run=reference?.run||120,walk=reference?.walk||60;
      const prior=history.slice(1).find(p=>p.mixed&&p.run&&p.walk);
      const effortRank={easy:1,medium:2,hard:3};
      const harder=prior&&effortRank[latest.effort]>effortRank[prior.r.effort];
      const restrained=holdProgress||quality||easier||rising||loaded||slower||interrupted||terrain==='hills'||harder;
      const stable=history.length>=2&&!restrained;
      const extra=!reference&&stable&&easy>=2?Math.min(120,latest.moving*.04):0;
      const seconds=Math.max(3,Math.round(Math.min((latest.moving+extra)*(age(latest)>28?.55:restrained?.8:1),mode==='short'||mode==='auto'&&extraLoad?1200:Infinity,budget?budget*60:Infinity)));
      const intro=warming?Math.min(120,Math.floor(seconds*.2)):0;
      const available=seconds-intro,cycle=run+walk;
      const prefix=intro?warmupRow(intro):'';
      let task,why;
      const trialCycle=available>=2*(run+walk)+15;
      const repeatable=Boolean(prior&&Math.abs(prior.run/run-1)<.12&&Math.abs(prior.walk/walk-1)<.2);
      const regular=stable&&repeatable&&easy>=2;
      if(reference){
        let work=run,recovery=walk,step=0,cut=0;
        if(restrained){
          if(easier||gap){work=Math.max(15,Math.round(run*.8/5)*5);recovery+=15}
          why='Prima di aumentare, verifica che il giro ridotto risulti comodo.';
        }else if(!stable||!trialCycle){
          why='Raccogli un’altra uscita confrontabile prima di modificare i blocchi.';
        }else if(regular&&walk>=45){
          cut=Math.min(15,Math.round(walk*.25));why='Hai ripetuto durate simili con più uscite facili. Prova a recuperare un poco meno.';
        }else{
          step=Math.min(30,Math.max(5,Math.round(run*.1/5)*5));why='Prova un piccolo aumento della corsa mantenendo il recupero abituale.';
        }
        const trials=regular&&available>=6*(run+walk+step)?2:1;
        const firstTrial=staged?Math.max(2,Math.floor(available/(2*(run+walk+step)))):2;
        task='Alterna '+fmtTime(work)+' di corsa e '+fmtTime(recovery)+' di cammino. ';
        if(step||cut)task+='Nel ciclo '+firstTrial+(trials===2?' e nel ciclo '+(firstTrial+2):'')+' prova '+fmtTime(run+step)+' di corsa e '+fmtTime(walk-cut)+' di cammino. Negli altri cicli mantieni le durate iniziali.';
        why='Blocco tipico recente: '+fmtTime(run)+' + '+fmtTime(walk)+'. '+(prior?'Nell’uscita precedente con intervalli: '+fmtTime(prior.run)+' + '+fmtTime(prior.walk)+'. ':'')+why;
      }else{
        const paceNow=latest.moving/latest.km;
        const addition=stable&&easy>=2?Math.min(120,Math.round(latest.moving*.04)):0;
        task='Corri facile per '+fmtTime(available)+'. '+(addition&&available>latest.moving?'La proposta include '+fmtTime(Math.max(0,Math.min(addition,available-latest.moving)))+' oltre la durata precedente, entro il tempo disponibile.':'Controlla il ritmo a metà e cerca una seconda metà altrettanto regolare.');
        why='L’ultima attività non contiene una coppia misurata di corsa e cammino. Il riferimento è il tempo in movimento ('+fmtTime(latest.moving)+') al passo medio di '+fmtTime(paceNow)+'/km.';
      }
      return '<small>LA TUA SEDUTA</small><h2>Prova a migliorare</h2><div class="coachNumbers"><b>'+fmtTime(seconds)+'</b></div><ol class="coachSteps">'+prefix+'<li><b>Allenamento · '+fmtTime(available)+'</b><br>'+task+' Concludi allo scadere del tempo.</li></ol><h3>Perché questa scelta</h3><p>'+why+' Riferimento: '+history.length+' uscite. '+(restrained?reason:'')+'</p>'+signalNote+'<p>'+(['Usa il percorso abituale.','Gira dopo circa '+fmtTime(seconds/2)+' per rientrare.','Usa ogni passaggio dalla partenza per controllare il tempo.','Conta i giri di pista.','Registra la distanza del tapis roulant.'][route])+'</p>';
    }
    if(age(latest)>28){
      title='Ripartenza dopo una pausa';
      session='Inizia con 1:00 di corsa comoda e 1:00 di camminata. Usa '+fmt(Math.min(goal,3),2)+' km come limite indicativo.';
      goal=Math.min(goal,3);
      follow='Registra come è andata questa prima uscita: dopo una pausa lunga il vecchio passo è un riferimento debole.';
    }else if(lastProfile.fast&&!lastProfile.run&&!lastProfile.walk){
      title='Uscita facile dopo le ripetute';
      session='Prevedi circa '+fmt(goal,2)+' km facili, con camminata libera se serve.';
      follow='Registra separatamente i recuperi per confrontare le prossime ripetute.';
    }else if(continuous){
      const seconds=Math.min(...reference.filter(p=>p.longest>=480).map(p=>p.longest));
      goal=Math.min(baseline*.7,seconds/median(history.map(p=>p.r.moving/p.r.km)));
      title='Prova di corsa continua';
      session='Prova '+fmt(goal,2)+' km di corsa facile senza camminata. Se serve, riprendi il tuo recupero abituale.';
      follow='Se la prova risulta facile, ripeti la distanza prima di allungarla.';
    }else if(useIntervals){
      let run=baseRun,walk=baseWalk;
      if(easier){run*=.75;walk+=15}
      else if(ready&&baseWalk>=90){walk-=15;if(baseRun<180)run+=15}
      else if(ready){run+=30;if(baseRun>=240&&baseWalk<=45)walk+=15}
      else if(loaded&&baseRun>=90&&baseWalk>=60){run*=.8;walk*=.85}
      const round=t=>Math.max(15,Math.round(t/5)*5);
      title=easier?'Recupero con camminata':ready?'Progressione a intervalli':'Consolida gli intervalli';
      session='Alterna '+fmtTime(round(run))+' di corsa facile e '+fmtTime(round(walk))+' di camminata fino a circa '+fmt(goal,2)+' km.';
      follow=ready?'Se finisci con margine, ripeti questa sequenza una volta. Se è dura, torna alle durate precedenti.':'Prova questo schema per una o due uscite. Dopo ogni corsa registra la fatica per aggiornare la proposta.';
    }else{
      const strides=objective==='speed'&&ready&&history.length>=4&&easy>=3&&history[0].run>=600&&!history.slice(0,2).some(p=>p.fast);
      title=easier?'Uscita di recupero':strides?'Prova un allungo':ready?'Aumenta la distanza':'Consolida la distanza';
      if(ready&&!strides)goal+=Math.min(.4,baseline*.05);
      session='Percorri circa '+fmt(goal,2)+' km a ritmo comodo, camminando quando serve.';
      if(strides)session+=' Nella seconda metà puoi inserire un solo allungo controllato di 15 secondi, poi recuperare camminando.';
      follow=strides?'Alla prossima uscita torna al ritmo facile e valuta come ti è sembrato l’allungo.':'Se la distanza è comoda, ripetila prima di aumentarla. Se è impegnativa, accorcia la prossima uscita.';
    }
    const span=(sec)=>fmtTime(Math.round(sec));
    const pair=(run,walk)=>span(run)+' di corsa e '+span(walk)+' di cammino';
    const km=()=>fmt(goal,2)+' km';
    const structured=lastProfile.run>0&&lastProfile.walk>0;
    const easyMixed=reference.filter(p=>p.r.effort==='easy');
    // Apply one targeted variation to the underlying plan, in priority order.
    if(age(latest)<=28&&!gap){
      if(easier){
        if(structured&&feeling==='tired'){
          title='Accorcia solo le frazioni di corsa';session='Alterna '+pair(baseRun*.75,baseWalk)+' per circa '+km()+'.';
        }else if(structured&&latest.effort==='hard'){
          title='Recupero più lungo a parità di frazione';session='Alterna '+pair(baseRun,baseWalk+30)+' a ritmo tranquillo per circa '+km()+'.';
        }else if(hard>=2&&!structured){
          title='Recupero a tempo';session='Parti camminando e alterna corsa leggera e cammino a sensazione per circa '+Math.max(1,Math.round(goal*latest.moving/latest.km/60))+' minuti.';
        }
      }else if(interrupted){
        title='Uscita di verifica senza interruzioni programmate';session='Scegli un percorso con pochi attraversamenti. Ripeti circa '+km()+' con le tue abituali fasi di corsa e cammino e registra separatamente le soste.';
      }else if(uphill){
        title='Recupero in piano';session='Scegli un tratto pianeggiante e percorri '+km()+' a sforzo facile, camminando quando serve.';
      }else if(rising){
        title='Riduci il volume settimanale';goal*=.85;session='Accorcia il giro a circa '+km()+' e mantieni facili tutte le frazioni.';
      }else if(slower&&!quality){
        title='Partenza più lenta';session='Per '+km()+' mantieni lo schema abituale. Corri il primo terzo più piano e cerca una sensazione uniforme nel resto del giro.';
      }else if(loaded&&!quality){
        title='Ritorna alla distanza abituale';session='Torna a circa '+km()+' sul percorso consueto, conservando i recuperi dell’ultima uscita.';
      }else if(!quality&&objective==='steady'&&structured){
        title='Ripeti schema e ritmo';goal=latest.km;session='Ripeti la sequenza dell’ultima seduta per '+km()+', con lo stesso passo complessivo indicativo di '+fmtTime(latest.moving/latest.km)+'/km su terreno simile.';
        follow='Se termini con margine, scegli Più autonomia per valutare il prossimo aumento.';
      }else if(ready&&continuous&&easyMixed.length>=3&&baseline>=5&&easyMixed.every(p=>p.longest/(p.r.moving/p.r.km)>=3.8)){
        title='Prova dei 4 km continui';goal=4;session='Prova 4 km di corsa facile. Riprendi la camminata se il ritmo diventa impegnativo.';follow='Prima di allungare, verifica se riesci a ripetere i 4 km con la stessa facilità.';
      }else if(ready&&structured&&!continuous){
        if(objective==='speed'){
          title='Una frazione più brillante';session='Alterna '+pair(baseRun,baseWalk)+' per '+km()+'. A metà giro rendi più brillanti soltanto gli ultimi 10 secondi di una frazione.';
        }else if(baseWalk>=120){
          title='Riduci un solo recupero';session='Alterna '+pair(baseRun,baseWalk)+'. A metà giro accorcia una sola camminata a '+span(baseWalk-30)+'. Totale '+km()+'.';
        }else if(baseRun>=300){
          title='Posticipa una camminata';session='Segui '+pair(baseRun,baseWalk)+' per '+km()+'. Una volta sola, prolunga la corsa di '+span(Math.min(60,baseRun*.15))+' prima del recupero.';
        }else if(baseWalk>=90){
          title='Accorcia tutte le camminate';session='Mantieni la corsa e prova '+pair(baseRun,baseWalk-15)+' fino a '+km()+'.';
        }else if(baseRun>=180){
          title='Allunga corsa e recupero';session='Alterna '+pair(baseRun+30,baseWalk+15)+' per '+km()+'. Il recupero più lungo accompagna la frazione più lunga.';
        }else if(baseRun>=120){
          title='Prova una sola frazione più lunga';session='Segui '+pair(baseRun,baseWalk)+' per '+km()+'. A metà allenamento aggiungi 30 secondi a un solo blocco di corsa.';
        }else if(baseWalk>=60){
          title='Una progressione ogni due giri';session='Alterna '+pair(baseRun,baseWalk)+' per '+km()+'. Ogni seconda frazione di corsa dura '+span(baseRun+15)+'.';
        }
      }else if(ready&&!useIntervals&&objective==='endurance'&&history.length>=3){
        if(baseline>=6){
          title='Prolunga il tratto centrale';goal=baseline+Math.min(.4,baseline*.04);session='Percorri '+km()+' inserendo la distanza aggiuntiva a metà giro e chiudendo al ritmo facile abituale.';
        }else if(baseline>=4){
          title='Finale regolare';goal=baseline;session='Corri '+km()+' con un primo chilometro facile. Cerca di mantenere il passo della parte centrale anche nell’ultimo chilometro.';
        }else{
          title='Un minuto in più di autonomia';goal=baseline+Math.min(60/(latest.moving/latest.km),baseline*.05);session='Aggiungi fino a un minuto di corsa facile al giro abituale, per circa '+km()+'.';
        }
      }
    }
    // Compare complete, level kilometre splits only when both ends are recorded.
    const full=(latest.splits||[]).filter(s=>s.km===1);
    const usable=full.length>=3&&full.length===Math.floor(latest.km)&&full.every(s=>s.seconds>0&&Math.abs(s.elev||0)<=15);
    if(usable&&!easier&&!loaded&&!rising&&!interrupted&&!quality&&!slower&&recent.length>=2){
      const values=full.map(s=>s.seconds), middle=median(values);
      const endChange=(values.at(-1)-values[0])/middle;
      const spread=(Math.max(...values)-Math.min(...values))/middle;
      const pattern=endChange>.08?0:endChange<-.08?1:spread>.12?2:3;
      const profiles=[
        ['Intervalli da consolidare','Alterna '+pair(baseRun,baseWalk)+' come di consueto.'],
        ['Intervalli con più autonomia','Mantieni '+pair(baseRun,baseWalk)+' nella prima metà. Se sei comodo, prolunga una sola corsa di 15 secondi nella seconda metà.'],
        ['Continua di consolidamento','Ripeti la distanza abituale a ritmo comodo.'],
        ['Continua per la resistenza','Corri a sensazione su terreno simile. Controlla il tempo al passaggio di metà percorso.'],
        ['Tecnica del ritmo','Sul giro abituale dedica due tratti di 20 secondi a passi sciolti e regolari, separati da almeno un minuto facile.']
      ];
      const index=structured?(ready&&objective==='endurance'?1:0):objective==='steady'?2:ready&&objective==='speed'?4:3;
      const cues=[
        ['partenza trattenuta','Affronta il primo km più lentamente rispetto all’ultima volta, poi cerca di chiudere senza rallentare.'],
        ['finale controllato','Riparti con la stessa calma. Questa volta distribuisci l’accelerazione finale sugli ultimi due km.'],
        ['ritmo uniforme','Usa il passo mediano dei km completi come riferimento indicativo e cerca di ridurre gli sbalzi fra un km e il successivo.'],
        ['ritmo a sensazione','Copri il primo tratto guardando il passo. Per il km successivo nascondi il dato, poi confronta i due passaggi.']
      ];
      // Preserve milestones, recovery and distance-based sessions with unknown phase duration.
      if(!continuous&&(!useIntervals||structured)){
        goal=baseline;
        title=profiles[index][0]+' · '+cues[pattern][0];
        session='Obiettivo indicativo '+km()+'. '+profiles[index][1]+' '+cues[pattern][1];
        if(pattern===2)session+=' Passo mediano: '+span(middle)+'/km.';
        follow='Nei '+full.length+' km completi registrati sei passato da '+span(values[0])+'/km a '+span(values.at(-1))+'/km, con '+span(Math.max(...values)-Math.min(...values))+' tra il più rapido e il più lento. Confronta i passaggi su un percorso simile e annota la fatica.';
      }
    }
    const markers=latest.actualPhases||[];
    const walks=markers.flatMap((p,i)=>/cammin|recuper/i.test(p.name)?[(markers[i+1]?.start??latest.moving)-p.start]:[]).filter(s=>s>0);
    const typicalWalk=median(walks);
    const extended=walks.length>=3&&Math.max(...walks)>=Math.max(typicalWalk*1.5,typicalWalk+25);
    const irregular=history.length>=3&&history.slice(1).some((p,i)=>age(p.r)-age(history[i].r)>12);
    const missing=history.every(p=>!p.r.effort||p.r.effort==='unknown');
    let adaptation='';
    if(!gap&&!easier&&!rising&&!interrupted&&!quality){
      if(extended){
        adaptation='Nell’ultima uscita una camminata è durata '+span(Math.max(...walks))+', contro '+span(typicalWalk)+' abituali.';
        title='Prevedi un recupero flessibile';session='Ripeti circa '+fmt(baseline,2)+' km. Mantieni i blocchi abituali e concediti un recupero più lungo quando serve.';
      }else if(irregular){
        adaptation='Tra le uscite recenti c’è stata almeno una pausa di oltre dodici giorni.';
        title='Ritrova continuità';session='Ripeti un giro familiare di circa '+fmt(baseline,2)+' km a ritmo facile, con i recuperi abituali.';
      }else if(missing){
        adaptation='Nelle uscite considerate manca il giudizio sulla fatica.';
        title='Calibra lo sforzo';session='Ripeti circa '+fmt(baseline,2)+' km a un ritmo che senti facile e registra la fatica all’arrivo.';
      }
      if(adaptation){goal=baseline;follow='Dopo la seduta annota se avresti potuto proseguire e se hai allungato qualche recupero.'}
    }
    if(terrain==='hills'){
      adaptation+=(adaptation?' ':'')+'Hai scelto un giro collinare.';
      title='Collinare facile · '+(easier?'recupero':'gestione delle salite');
      goal=Math.min(goal,baseline)*.85;
      session='Scegli un giro di circa '+km()+'. Accorcia il passo in salita, cammina quando serve e riprendi la corsa facile sul piano.';
      follow='Annota se le camminate coincidevano con le salite prima di confrontare il passo con un giro pianeggiante.';
    }
    const cautious=easier||gap||loaded||rising||interrupted||quality||slower||!!adaptation;
    if(!cautious&&!ready&&feeling!=='tired'){
      goal=baseline;
      if(objective==='speed'){
        title='Controllo del ritmo';
        session='Percorri circa '+km()+' al tuo impegno abituale. A metà giro scegli due tratti di 20 secondi in cui concentrarti su passi regolari e leggeri. Separali con almeno un minuto facile.';
        follow='Confronta la facilità dei due tratti. Se il secondo è più faticoso, mantieni il ritmo facile alla prossima uscita.';
      }else if(objective==='steady'){
        title='Ripeti la tua seduta di riferimento';
        session='Ripercorri circa '+km()+(structured?' alternando '+pair(baseRun,baseWalk):' a ritmo comodo')+'. Usa lo stesso percorso per confrontare la fatica finale.';
        follow='Annota se hai avuto bisogno di più recupero rispetto all’ultima volta.';
      }else{
        title='Costruisci autonomia a ritmo facile';
        session='Parti piano per circa '+km()+'. '+(structured?'Mantieni '+pair(baseRun,baseWalk)+' e prova a completare gli ultimi due cicli con la stessa facilità dei primi.':'Dividi il giro in tre parti. Nella parte centrale cerca un tratto di corsa comoda che riesci a mantenere senza fermarti.');
        follow='Registra quanto è durato il tratto continuo più comodo: servirà per valutare una progressione.';
      }
    }
    const pace=median(history.map(p=>p.r.moving/p.r.km));
    // A rehearsal has its own finish line. The full session is a reference for a later day.
    const rehearsal=mode==='short'||(mode==='auto'&&(feeling==='tired'||interrupted||hard>=2));
    if(rehearsal){
      const fullTitle=title,fullSession=session;
      goal=Math.min(goal*.7,1200/pace);
      const minutes=Math.max(1,Math.round(goal*pace/60));
      const check=span(Math.max(1,Math.round(goal*pace/2)));
      title='Prova breve · '+fullTitle;
      let rehearsalCue;
      if(easier||gap||hold&&quality||terrain==='hills'||adaptation){
        rehearsalCue='Inizia camminando e passa alla corsa solo se il movimento ti sembra comodo. Oggi tieni tutto facile.';
      }else if(continuous){
        rehearsalCue='Prova la distanza ridotta in un unico tratto facile. Se devi camminare, annota a che distanza hai iniziato il recupero.';
      }else if(structured){
        rehearsalCue='Inizia con il tuo schema abituale di '+pair(baseRun,baseWalk)+'. Nella seconda metà prova al massimo una volta la variazione indicata nello schema di riferimento, se entra nel tempo disponibile.';
      }else if(lastProfile.fast||objective==='speed'){
        rehearsalCue='Corri facile nella prima metà. Nella seconda prova al massimo un tratto brillante di 10 secondi soltanto se ti senti recuperato e la seduta di riferimento prevede velocità.';
      }else{
        rehearsalCue='Inizia a ritmo comodo. Nella seconda metà prova sul giro corto la distribuzione del passo suggerita per la seduta completa.';
      }
      session='Per oggi punta a circa '+km()+' ('+minutes+' min). '+rehearsalCue+' A '+check+' verifica il respiro: se parlare è già difficile, rallenta o cammina fino al rientro.';
      follow='Schema completo di riferimento per un’altra uscita: '+fullSession+' Dopo la prova breve registra come ti sentivi a metà e all’arrivo.';
    }
    if(budget>0&&goal*pace>budget*60){
      goal=budget*60/pace;

      title='Seduta da '+budget+' min · '+(terrain==='hills'?'collinare facile':structured?'corsa e cammino':'ritmo facile');
      session='Hai '+budget+' minuti. Concludi la seduta entro questo tempo. '+
        (terrain==='hills'?'Affronta le salite a sforzo facile e cammina quando serve.':structured?'Alterna '+pair(baseRun,baseWalk)+' a ritmo comodo, interrompendo l’ultimo blocco allo scadere del tempo.':'Corri a ritmo facile e inserisci camminate libere quando serve.');
      follow='Oggi usa il tempo come limite. La distanza indicativa è '+km()+'. Annota quanto hai percorso senza accelerare per raggiungerla.';
    }
    if(staged){
      title='In due tappe · '+title;
      const checkpoint=goal*.5;
      session+=' Dividi la proposta in due tappe da circa '+fmt(checkpoint,2)+' km. Al termine della prima valuta la fatica. ';
      session+=structured?'Se ti senti comodo riprendi lo schema previsto. Se la fatica aumenta, nella seconda tappa torna alle durate abituali e allunga la camminata quando serve.':'Se sei a tuo agio continua con la seconda tappa. Se la fatica sale, accorciala e rientra a ritmo facile.';
      follow+=' Annota la differenza di fatica tra le due metà.';
    }
    const conservative=holdProgress||cautious||feeling==='moderate'||history.length<2;
    const scale=extraLoad?.85:1;
    goal*=scale*(objective==='speed'?.9:1);
    const targetTime=goal*pace;
    const walkTime=structured?baseWalk:gap?60:0;
    const workTime=structured?baseRun:120;
    const phaseRun=gap?Math.min(workTime,age(latest)>28?60:120):previous==='unfinished'?workTime*.75:workTime;
    const phaseWalk=walkTime>0&&extraLoad?walkTime+15:walkTime;
    const executionGoal=objective==='speed'&&(holdProgress||quality||easier||terrain==='hills')?'steady':objective;
    const phases=workoutPhases(executionGoal,targetTime,phaseRun,phaseWalk,conservative,staged,warming);
    const routeAdvice=[
      'Scegli un tratto familiare. Controlla come ti senti dopo circa '+span(targetTime/2)+' prima di completare il giro.',
      'Su andata e ritorno gira intorno a '+span(targetTime/2)+', prima se il ritorno è in salita.',
      'Su un anello breve controlla il tempo a ogni passaggio dalla partenza. Evita un altro giro se ti porterebbe oltre '+span(targetTime)+'.',
      'In prima corsia su pista da 400 m il tuo obiettivo equivale a circa '+fmt(goal/.4,1)+' giri. Conta i giri per verificare la distanza.',
      'Sul tapis roulant usa il timer per i blocchi e la distanza del display. A fine seduta inserisci manualmente i valori nel diario.'
    ];
    const focus=cautious?'Oggi il recupero ha la precedenza. Riprendi il lavoro specifico quando le sensazioni e il diario lo permettono.':objective==='speed'?'Durante i tratti di corsa controlla la regolarità del passo, poi confronta due passaggi simili.':objective==='steady'?'Ripeti i riferimenti abituali e confronta la fatica allo stesso punto del giro.':'Annota il più lungo tratto comodo senza camminata, anche se oggi mantieni la distanza abituale.';
    const special=objective==='endurance'&&continuous&&!warming&&!cautious&&!extraLoad&&!rehearsal&&!budget&&!staged;
    return '<small>LA TUA SEDUTA</small><h2>'+(special?title:executionGoal!==objective?'Velocità rinviata · seduta facile':names[objective])+'</h2><div class="coachNumbers"><b>≈ '+km()+'</b><b>'+span(targetTime)+'</b></div>'+(special?'<p>'+session+'</p>':phases)+'<p>'+routeAdvice[route]+'</p><h3>Perché questa scelta</h3><p>'+reason+' '+(adaptation||'')+' '+focus+'</p>'+signalNote+'<p>Riferimento: '+history.length+' uscite · distanza mediana '+fmt(median(history.map(p=>p.r.km)),2)+' km.</p><h3>Dopo la corsa</h3><p>'+(executionGoal==='speed'?'Confronta il primo e l’ultimo cambio di ritmo: annota se sei riuscito a mantenere il controllo in entrambi.':executionGoal==='steady'?'Confronta la fatica finale e il numero di recuperi con la seduta di riferimento.':'Segna la durata del tratto continuo più comodo e le eventuali camminate extra.')+'</p>';

  }
  function coachRoom(list){
    const room=document.createElement('dialog');
    room.className='coachRoom';
    room.setAttribute('aria-label','Coach personale');
    room.innerHTML=`<style>
dialog.coachRoom::backdrop{background:#f4f4eb;backdrop-filter:none}html:has(dialog.coachRoom[open]),body:has(dialog.coachRoom[open]){overflow:hidden}dialog.coachRoom[open]{display:block;box-sizing:border-box;position:fixed;inset:0;margin:0;width:100vw;min-width:100vw;max-width:none;height:100vh;height:100dvh;min-height:100dvh;max-height:none;border-radius:0;transform:none;border:0;padding:0;background:#f4f4eb;color:#182b21;overflow:auto;overscroll-behavior:contain}.coachRoom article{max-width:880px;margin:auto;padding:max(20px,env(safe-area-inset-top)) clamp(15px,4vw,44px) max(64px,env(safe-area-inset-bottom))}.coachRoom header{position:relative;overflow:hidden;border-radius:24px;background:repeating-radial-gradient(ellipse at 115% 125%,transparent 0 27px,#93ad7626 28px 30px,transparent 31px 46px),#153b2a;color:#fff;padding:clamp(24px,5vw,52px);margin:15px 0}.coachRoom h1{font-size:clamp(36px,7vw,72px);letter-spacing:-.055em;line-height:1.02;margin:15px 0}.coachSteps{padding:0;list-style:none}.coachSteps li{padding:12px 14px;border-left:3px solid #91b366;background:#f2f6ee;margin:8px 0;line-height:1.45}.coachRoom small{font:700 12px monospace;letter-spacing:.14em}.coachRoom header small{color:#c9ef89}.coachRoom button,.coachRoom select{font:inherit;cursor:pointer}.coachRoom button{padding:10px 14px;border:1px solid #c3cdbe;background:white;color:#183425;border-radius:14px}.coachRoom .goalRow{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 16px}.goalRow button{flex:1}.goalRow button[aria-pressed=true]{background:#244b35;color:white}.coachRoom details,.coachRoom #coachPlan{border:1px solid #d3dbcc;border-radius:18px;background:#fff;padding:clamp(16px,3vw,28px);margin:12px 0}.coachRoom summary{cursor:pointer;font-weight:700}.coachRoom h2{font-size:clamp(26px,4vw,40px);margin:8px 0;line-height:1.1}.coachRoom p{line-height:1.55}.coachNumbers{display:flex;gap:10px;flex-wrap:wrap}.coachNumbers b{padding:8px 14px;background:#e8f4d4;border-radius:12px}.coachRoom .settingGrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:15px;margin-top:18px}.coachRoom label{display:grid;gap:5px}.coachRoom select{width:100%;min-width:0;padding:10px;border-radius:9px}.coachRoom :focus-visible{outline:3px solid #699e38;outline-offset:2px}
</style><article><button type="button" id="coachBack">← Diario</button><header><small>RUNLOG / STUDIO COACH</small><h1>La prossima corsa.</h1><p>Un allenamento costruito sulle tue ultime uscite.</p></header><small>OBIETTIVO DI OGGI</small><div class="goalRow"><button data-goal="endurance">Autonomia</button><button data-goal="steady">Consolidare</button><button data-goal="speed">Velocità</button><button data-goal="improve">Prova a migliorare</button></div><section id="coachPlan" aria-live="polite"></section><details><summary>Personalizza la seduta</summary>${coachControls(list)}</details><details><summary>Le attività di riferimento</summary><div id="coachEvidence"></div></details><details><summary>Se aumenta la fatica</summary><p id="coachFallback"></p></details></article>`;
    document.body.append(room);
    const get=id=>room.querySelector('#'+id);
    let objective='endurance';
    const options=get('coachFeeling').parentElement.parentElement;
    options.className='settingGrid';
    const routes=['Percorso libero','Andata e ritorno','Anello breve','Pista da 400 m','Tapis roulant'];
    options.insertAdjacentHTML('beforeend','<label>Tipo di percorso<select id="coachRoute">'+routes.map((r,i)=>'<option value="'+i+'">'+r+'</option>').join('')+'</select></label>');
    options.insertAdjacentHTML('beforeend','<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" style="width:auto" id="coachStaged">Dividi la seduta in due tappe con verifica della fatica</label>');
      const valid=list.filter(r=>r.date<=dayKey(new Date())&&r.km>0&&r.moving>0);
      const recent=valid.filter(r=>(localDate(dayKey(new Date()))-localDate(r.date))/86400000<=42);
      const evidence=recent.length?recent.slice(0,6):valid.slice(0,1);
      get('coachEvidence').innerHTML=valid.length?'<p>Ultime attività disponibili. Il coach confronta distanza, tempo e fatica e usa i blocchi effettivi quando li hai registrati.</p>'+evidence.map(r=>'<p>'+dayLabel(r.date)+' · '+fmt(r.km)+' km · '+fmtTime(r.moving)+'</p>').join(''):'<p>Il diario è vuoto. Registra la prima corsa per avere un riferimento personale.</p>';
    options.insertAdjacentHTML('beforeend','<label>Ultimi blocchi della scorsa uscita<select id="coachLast"><option value="usual">Completati o dato assente</option><option value="unfinished">Accorciati per fatica</option></select></label><label>Carico sulle gambe nelle ultime 48 ore<select id="coachLegs"><option value="fresh">Abituale</option><option value="loaded">Palestra o sport impegnativo</option></select></label>');
    options.insertAdjacentHTML('beforeend','<label><span><input type="checkbox" id="coachWarm"> Includi riscaldamento guidato</span><small>Fino a 1:30 di corsa blanda + 0:30 di mobilità, inclusi nel tempo disponibile.</small></label>');
    options.insertAdjacentHTML('beforeend','<label>Motivo delle soste nell’ultima uscita<select id="coachStops"><option value="unknown">Non indicato</option><option value="external">Semafori o imprevisti esterni</option><option value="fatigue">Recupero per fatica</option></select></label>');
    function update(){
      room.querySelectorAll('[data-goal]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.goal===objective)));
      const feeling=get('coachFeeling').value;
      const panel=get('coachPlan');
      panel.innerHTML=coaching(list,feeling,objective,get('coachMode').value,Number(get('coachBudget').value),get('coachTerrain').value,Number(get('coachRoute').value),get('coachStaged').checked,get('coachLast').value,get('coachLegs').value,get('coachWarm').checked,get('coachStops').value);
      get('coachFallback').textContent=feeling==='stop'?'Oggi hai scelto il riposo.':!valid.length?'Durante la prima uscita annota quando senti il bisogno di camminare.':'Passa alla camminata. Se riparti, puoi accorciare il blocco di corsa dal pannello live. Registra il recupero effettivo e la fatica finale.';
    }
    room.querySelectorAll('[data-goal]').forEach(button=>button.onclick=()=>{objective=button.dataset.goal;update()});
    room.onchange=update;get('coachBack').onclick=()=>room.close();room.onclose=()=>room.remove();update();room.showModal();
  }
  function coachControls(list){
    const options='<label>Come ti senti oggi? <select id="coachFeeling"><option value="normal">Recuperato</option><option value="moderate">Moderato</option><option value="tired">Gambe stanche</option><option value="stop">Preferisco riposare</option></select></label><label>Formato della seduta <select id="coachMode"><option value="auto">Scegli in base al diario</option><option value="full">Seduta completa</option><option value="short">Prova breve · fino a 20 min</option></select></label><label>Tempo a disposizione <select id="coachBudget"><option value="0">Nessun limite</option>'+[10,15,20,25,30,40,50,60].map(n=>'<option value="'+n+'">'+n+' minuti</option>').join('')+'</select></label><label>Terreno <select id="coachTerrain"><option value="usual">Percorso abituale</option><option value="hills">Giro collinare</option></select></label>';
    return '<div>'+options+'</div>';
  }
  function render(){
    const list=ordered(), km=list.reduce((a,r)=>a+r.km,0),total=list.reduce((a,r)=>a+r.moving,0);
    selected=list[0]?.date||dayKey(new Date());month=localDate(selected);
    document.querySelector('#app').innerHTML=css+`<div class="ls"><div class="lshero"><span class="eyebrow">TRAINING LOG / 02</span><h1>Il tuo diario.</h1><p class="muted">Percorsi, tempi e progressi di ogni uscita.</p></div><div class="lsnums"><div><small>Distanza totale</small><strong>${fmt(km)} <small style="display:inline;font-size:.35em">km</small></strong></div><div><small>Allenamenti</small><strong>${list.length}</strong></div><div><small>In movimento</small><strong>${fmtTime(total)}</strong></div><div><small>Settimane consecutive</small><strong>${streak()}</strong></div></div><div class="lsgrid"><div><section class="panel"><div class="lshead"><div><span class="eyebrow">Archivio</span><h2>Ultime corse</h2></div><button id="lsAll" class="lsbtn">Vedi tutte ↗</button></div>${list.slice(0,3).map(activityRow).join('')||'<p class="empty">Il tuo diario è pronto per la prima corsa.</p>'}</section><section class="panel"><span class="eyebrow">Andamento</span><h2>Carico per uscita</h2><div><button class="lsbtn" data-metric="km">Distanza · km</button> <button class="lsbtn" data-metric="min">Tempo · min</button></div><div id="lsChart"></div><small class="lsmeta">Ultime 10 attività · dalla meno recente</small></section><section class="panel"><div class="lshead"><div><span class="eyebrow">Podio personale</span><h2>Le tue medaglie</h2></div><select id="lsTarget" aria-label="Distanza per il podio">${medalCategories().map(i=>`<option value="${i}" ${i===target?'selected':''}>${medalLabel(i)}</option>`).join('')}</select></div><div id="lsPodium"></div><p class="lsnote">Oro, argento e bronzo vengono assegnati automaticamente ai tre migliori tempi, una prestazione per corsa. Con il GPS usiamo i campioni del percorso. Con i dati manuali usiamo la corsa intera e gli intertempi misurati.</p></section></div><div><section class="panel"><span class="eyebrow">Calendario</span><h2>Giorni di corsa</h2><div id="lsCalendar"></div></section><button type="button" class="panel coach" id="openCoach" style="width:100%;text-align:left;cursor:pointer;color:inherit"><span class="eyebrow">RUNLOG / COACH PERSONALE</span><h2>La prossima uscita ↗</h2><p>Apri il coach per preparare il tuo allenamento.</p></button></div></div></div>`;
    document.querySelector('#lsAll').onclick=()=>openList('Tutte le attività',list);
    document.querySelector('#lsTarget').onchange=e=>{target=Number(e.target.value);medals()};
    document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{metric=b.dataset.metric;chart()});
    document.querySelector('#openCoach').onclick=()=>coachRoom(list);
    calendar();medals();chart();
  }
  return {render};
})();
function showStats(){logStats.render()}
