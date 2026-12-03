// Runlog · Medaglie e migliori tempi
'use strict';
const medalDistances=[.1,.4,.8,.804672,1,1.609344,2,5,8.04672,10,20,30,40,50];
const medalNames=['100 m','400 m','800 m','½ miglio','1 km','1 miglio','2 km','5 km','5 miglia','10 km','20 km','30 km','40 km','50 km'];
const legacyMedalNames={3:'3 km',21.0975:'Mezza maratona',42.195:'Maratona'};
function medalLabel(km){if(km==='speed')return 'Velocità · intertempi';return medalNames[medalDistances.indexOf(km)]||legacyMedalNames[km]||numberIT(km)+' km'}
function bestSeconds(run,target){
  const close=(a,b)=>Math.abs(a-b)<.000008;
  let best=Infinity;
  for(const b of run.bests||[])if(close(b.km,target))best=Math.min(best,b.seconds);
  if(close(run.km,target))best=Math.min(best,run.moving);
  const splits=run.splits||[];let left=0,d=0,t=0;
  for(let right=0;right<splits.length;right++){
    const s=splits[right];if(!(s.seconds>0)){left=right+1;d=0;t=0;continue}
    d+=s.km;t+=s.seconds;
    while(left<=right&&d>target+.000008){d-=splits[left].km;t-=splits[left++].seconds}
    if(close(d,target))best=Math.min(best,t);
  }
  const samples=run.samples||[];
  let start=0;
  for(let end=1;end<samples.length;end++){
    if(samples[end].part!==samples[end-1].part){start=end;continue}
    while(start+1<end&&samples[start+1].km<=samples[end].km-target)start++;
    const a=samples[start],b=samples[start+1],finish=samples[end];
    if(a&&b&&finish.km-a.km>=target&&b.km>a.km&&finish.part===a.part){
      const wanted=finish.km-target,at=a.seconds+(b.seconds-a.seconds)*(wanted-a.km)/(b.km-a.km);
      best=Math.min(best,finish.seconds-at);
    }
  }
  let finishIndex=1;
  for(let i=0;i<samples.length-1;i++){
    const first=samples[i],wanted=first.km+target;finishIndex=Math.max(finishIndex,i+1);
    while(finishIndex<samples.length&&samples[finishIndex].part===first.part&&samples[finishIndex].km<wanted)finishIndex++;
    const b=samples[finishIndex],a=samples[finishIndex-1];
    if(a&&b&&a.part===first.part&&b.part===first.part&&b.km>=wanted&&b.km>a.km){
      const end=a.seconds+(b.seconds-a.seconds)*(wanted-a.km)/(b.km-a.km);best=Math.min(best,end-first.seconds);
    }
  }
  return best;
}
function medalCategories(){return [...medalDistances,'speed']}
// Velocità: i tre intertempi più veloci di tutto l'archivio (anche più di uno dalla stessa corsa).
const speedMinKm=.2;
function speedEntries(){const out=[];for(const r of runs)(r.splits||[]).forEach((s,i)=>{if(s.km>=speedMinKm&&s.seconds>0){const kmh=s.km/(s.seconds/3600);if(kmh<45)out.push({r,i,km:s.km,seconds:s.seconds,kmh,from:(r.splits||[]).slice(0,i).reduce((n,x)=>n+x.km,0)})}});return out}
function speedRanking(){return speedEntries().sort((a,b)=>b.kmh-a.kmh||a.r.date.localeCompare(b.r.date)||a.i-b.i).slice(0,3)}
function speedLabel(x){const a=x.from,b=x.from+x.km;return (x.km===1&&Number.isInteger(a)?'Km '+(a+1):numberIT(Math.round(a*100)/100)+'–'+numberIT(Math.round(b*100)/100)+' km')}
function kmhText(v){return v.toLocaleString('it-IT',{minimumFractionDigits:1,maximumFractionDigits:1})+' km/h'}
function medalRanking(km){return runs.map(r=>({r,s:bestSeconds(r,km)})).filter(x=>Number.isFinite(x.s)).sort((a,b)=>a.s-b.s||a.r.date.localeCompare(b.r.date)||a.r.id.localeCompare(b.r.id)).slice(0,3)}
function activityMedals(run){
  const speed=speedRanking().map((x,place)=>x.r.id!==run.id?'':'<div class="award"><span aria-hidden="true">'+['🥇','🥈','🥉'][place]+'</span><div><b>'+['Oro','Argento','Bronzo'][place]+' · Velocità</b><small>'+kmhText(x.kmh)+' · '+speedLabel(x)+' · '+(place+1)+'° posto personale</small></div></div>').join('');
  const cards=medalDistances.map(km=>{const list=medalRanking(km),place=list.findIndex(x=>x.r.id===run.id);return place<0?'':'<div class="award"><span aria-hidden="true">'+['🥇','🥈','🥉'][place]+'</span><div><b>'+['Oro','Argento','Bronzo'][place]+' · '+medalLabel(km)+'</b><small>'+fmtTime(list[place].s)+' · '+(place+1)+'° posto personale</small></div></div>'}).join('')+speed;
  return '<section class="panel"><span class="eyebrow">Assegnazione automatica</span><h2>Le medaglie di questa corsa</h2>'+(cards?'<div class="awardList">'+cards+'</div>':'<p class="muted">Questa corsa è fuori dai primi tre tempi sulle distanze misurate.</p>')+'<p class="muted">Le classifiche si aggiornano quando salvi, modifichi o elimini una corsa. Usano la distanza totale, gli intertempi completi e i campioni GPS disponibili. Per uno sprint breve servono dati di quel tratto.</p></section>';
}
