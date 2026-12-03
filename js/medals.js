// Runlog · Medaglie e migliori tempi
'use strict';
const medalDistances=[.1,.4,.8,.804672,1,1.609344,2,3,5,10,21.0975,42.195];
function medalLabel(km){const names=['100 m','400 m','800 m','½ miglio','1 km','1 miglio','2 km','3 km','5 km','10 km','Mezza maratona','Maratona'];return names[medalDistances.indexOf(km)]||numberIT(km)+' km'}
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
function medalCategories(){return [...new Set([...medalDistances,...runs.map(r=>r.km)])].sort((a,b)=>a-b)}
function medalRanking(km){return runs.map(r=>({r,s:bestSeconds(r,km)})).filter(x=>Number.isFinite(x.s)).sort((a,b)=>a.s-b.s||a.r.date.localeCompare(b.r.date)||a.r.id.localeCompare(b.r.id)).slice(0,3)}
function activityMedals(run){
  const cards=medalCategories().map(km=>{const list=medalRanking(km),place=list.findIndex(x=>x.r.id===run.id);return place<0?'':'<div class="award"><span aria-hidden="true">'+['🥇','🥈','🥉'][place]+'</span><div><b>'+['Oro','Argento','Bronzo'][place]+' · '+medalLabel(km)+'</b><small>'+fmtTime(list[place].s)+' · '+(place+1)+'° posto personale</small></div></div>'}).join('');
  return '<section class="panel"><span class="eyebrow">Assegnazione automatica</span><h2>Le medaglie di questa corsa</h2>'+(cards?'<div class="awardList">'+cards+'</div>':'<p class="muted">Questa corsa è fuori dai primi tre tempi sulle distanze misurate.</p>')+'<p class="muted">Le classifiche si aggiornano quando salvi, modifichi o elimini una corsa. Usano la distanza totale, gli intertempi completi e i campioni GPS disponibili. Per uno sprint breve servono dati di quel tratto.</p></section>';
}
