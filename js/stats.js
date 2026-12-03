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
    if(target==='speed'){
      const ranked=speedRanking();
      document.querySelector('#lsPodium').innerHTML=[0,1,2].map(i=>{const x=ranked[i];return `<div class="lsmedal"><span class="coin ${['gold','silver','bronze'][i]}">${i+1}</span>${x?`<button class="lslink" data-rank="${i}">${esc(x.r.title)}<small class="lsmeta">${dayLabel(x.r.date)} · ${speedLabel(x)} · ${fmtPace(x.seconds/x.km)}/km</small></button><strong>${kmhText(x.kmh)}</strong>`:'<span class="lsmeta">Nessun intertempo disponibile</span><span>—</span>'}</div>`}).join('');
      document.querySelectorAll('[data-rank]').forEach(b=>b.onclick=()=>openRun(ranked[+b.dataset.rank].r.id));
      return;
    }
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
  function render(){
    const list=ordered(), km=list.reduce((a,r)=>a+r.km,0),total=list.reduce((a,r)=>a+r.moving,0);
    selected=list[0]?.date||dayKey(new Date());month=localDate(selected);
    document.querySelector('#app').innerHTML=css+`<div class="ls"><div class="lshero"><span class="eyebrow">TRAINING LOG / 02</span><h1>Il tuo diario.</h1><p class="muted">Percorsi, tempi e progressi di ogni uscita.</p></div><div class="lsnums"><div><small>Distanza totale</small><strong>${fmt(km)} <small style="display:inline;font-size:.35em">km</small></strong></div><div><small>Allenamenti</small><strong>${list.length}</strong></div><div><small>In movimento</small><strong>${fmtTime(total)}</strong></div><div><small>Settimane consecutive</small><strong>${streak()}</strong></div></div><div class="lsgrid"><div><section class="panel"><div class="lshead"><div><span class="eyebrow">Archivio</span><h2>Ultime corse</h2></div><button id="lsAll" class="lsbtn">Vedi tutte ↗</button></div>${list.slice(0,3).map(activityRow).join('')||'<p class="empty">Il tuo diario è pronto per la prima corsa.</p>'}</section><section class="panel"><span class="eyebrow">Andamento</span><h2>Carico per uscita</h2><div><button class="lsbtn" data-metric="km">Distanza · km</button> <button class="lsbtn" data-metric="min">Tempo · min</button></div><div id="lsChart"></div><small class="lsmeta">Ultime 10 attività · dalla meno recente</small></section><section class="panel"><div class="lshead"><div><span class="eyebrow">Podio personale</span><h2>Le tue medaglie</h2></div><select id="lsTarget" aria-label="Distanza per il podio">${medalCategories().map(i=>`<option value="${i}" ${i===target?'selected':''}>${medalLabel(i)}</option>`).join('')}</select></div><div id="lsPodium"></div><p class="lsnote">Oro, argento e bronzo vengono assegnati automaticamente ai tre migliori tempi, una prestazione per corsa. Nella classifica Velocità entrano i tre intertempi più veloci (da almeno 200 m), anche dalla stessa corsa. Con il GPS usiamo i campioni del percorso. Con i dati manuali usiamo la corsa intera e gli intertempi misurati.</p></section></div><div><section class="panel"><span class="eyebrow">Calendario</span><h2>Giorni di corsa</h2><div id="lsCalendar"></div></section><button type="button" class="panel coach" id="openCoach" style="width:100%;text-align:left;cursor:pointer;color:inherit"><span class="eyebrow">RUNLOG / COACH PERSONALE</span><h2>La prossima uscita ↗</h2>${RunCoach.teaser()}</button></div></div></div>`;
    document.querySelector('#lsAll').onclick=()=>openList('Tutte le attività',list);
    document.querySelector('#lsTarget').onchange=e=>{target=e.target.value==='speed'?'speed':Number(e.target.value);medals()};
    document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{metric=b.dataset.metric;chart()});
    document.querySelector('#openCoach').onclick=()=>go('coach');
    calendar();medals();chart();
  }
  return {render};
})();
function showStats(){logStats.render()}
