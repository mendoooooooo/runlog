// Runlog · Coach — analisi delle uscite e profilo dell'atleta
// Legge l'archivio così com'è (nessun campo nuovo nelle corse): i backup restano validi.
'use strict';
const CoachAnalysis = (() => {
  const DAY = 86400000;
  const RPE = { easy: 3, medium: 5, hard: 7 };
  const WALK_PACE = 660;          // s/km stimati per la camminata
  const WALK_THRESHOLD = 560;     // oltre 9:20/km un tratto GPS è considerato camminata
  const localDate = s => new Date(s + 'T12:00:00');
  const age = (date, today) => Math.round((localDate(today) - localDate(date)) / DAY);
  const median = v => { const a = [...v].filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return 0; const m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 };
  const sum = v => v.reduce((n, x) => n + x, 0);
  const near = (a, b, tol) => a > 0 && b > 0 && Math.abs(a / b - 1) <= tol;

  function classify(name) {
    const n = String(name || '').toLowerCase();
    if (/riscald|warm/.test(n)) return 'warm';
    if (/defatic|cool|raffredd/.test(n)) return 'cool';
    if (/cammin|recuper|pausa|riposo|walk|marcia/.test(n)) return 'walk';
    if (/sprint|scatt|allung|veloc|ripetut|fast|fartlek|progress/.test(n)) return 'fast';
    if (/corsa libera/.test(n)) return 'free';
    return 'run';
  }

  // Distanza percorsa al secondo t (tempo in movimento) interpolando i campioni GPS.
  function kmAtFactory(samples) {
    const s = (samples || []).filter(p => Number.isFinite(p.seconds) && Number.isFinite(p.km)).sort((a, b) => a.seconds - b.seconds);
    if (s.length < 4) return null;
    return t => {
      if (t <= s[0].seconds) return s[0].km;
      if (t >= s.at(-1).seconds) return s.at(-1).km;
      let lo = 0, hi = s.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid].seconds <= t) lo = mid; else hi = mid }
      const a = s[lo], b = s[hi];
      return b.seconds > a.seconds ? a.km + (b.km - a.km) * (t - a.seconds) / (b.seconds - a.seconds) : a.km;
    };
  }

  // Corse senza fasi: ricostruisce corsa e camminata dalla velocità GPS.
  function inferFromSamples(r, kmAt) {
    if (!kmAt || (r.samples || []).length < 15 || r.moving < 300) return null;
    const bin = 10, bins = [];
    for (let t = 0; t < r.moving; t += bin) {
      const end = Math.min(r.moving, t + bin), d = kmAt(end) - kmAt(t);
      bins.push(d > 0 ? (end - t) / d : Infinity);
    }
    let types = bins.map(p => p > WALK_THRESHOLD ? 'walk' : 'run');
    types = types.map((t, i) => { const w = [types[i - 1], t, types[i + 1]].filter(Boolean); return w.filter(x => x === 'walk').length * 2 > w.length ? 'walk' : 'run' });
    let segs = [];
    types.forEach((type, i) => { const start = i * bin, sec = Math.min(bin, r.moving - start); if (segs.length && segs.at(-1).type === type) segs.at(-1).sec += sec; else segs.push({ type, name: type === 'walk' ? 'Camminata (GPS)' : 'Corsa (GPS)', start, sec }) });
    // assorbe i tratti brevissimi (rumore GPS, semafori)
    for (let changed = true; changed && segs.length > 1;) {
      changed = false;
      const i = segs.findIndex(s => s.sec < 30);
      if (i >= 0) { const into = i === 0 ? 1 : i - 1; segs[into].sec += segs[i].sec; if (into > i) segs[into].start = segs[i].start; segs.splice(i, 1); changed = true; segs = mergeSame(segs) }
    }
    return segs;
  }
  function mergeSame(segs) {
    const out = [];
    for (const s of segs) { if (out.length && out.at(-1).type === s.type) out.at(-1).sec += s.sec; else out.push({ ...s }) }
    return out;
  }
  function expandBlocks(r) {
    const overall = r.moving / r.km, out = []; let t = 0;
    const groups = []; let last;
    for (const b of r.blocks || []) { const g = b.group ?? 0; if (!groups.length || g !== last) groups.push([]); groups.at(-1).push(b); last = g }
    for (const g of groups) for (let i = 0; i < Math.max(1, g[0].reps || 1); i++) for (const b of g) {
      const type = b.type === 'rest' ? 'walk' : b.type;
      const pace = type === 'walk' ? WALK_PACE : type === 'fast' ? overall * .75 : overall * .9;
      const sec = b.unit === 'min' ? b.value * 60 : b.value / 1000 * pace;
      if (sec > 0) { out.push({ type, name: type, start: t, sec }); t += sec }
    }
    return out;
  }

  function analyzeRun(r) {
    const kmAt = kmAtFactory(r.samples);
    let segs = [], source = 'none';
    if (r.actualPhases?.length) {
      const raw = r.actualPhases.map((p, i) => ({ type: classify(p.name), name: p.name, start: p.start, sec: (r.actualPhases[i + 1]?.start ?? r.moving) - p.start })).filter(s => s.sec > 0);
      if (raw.some(s => s.type !== 'free')) { segs = raw.map(s => ({ ...s, type: s.type === 'free' ? 'run' : s.type })); source = 'phases' }
    }
    if (!segs.length && r.blocks?.length) { segs = expandBlocks(r); source = 'blocks' }
    if (!segs.length) { const g = inferFromSamples(r, kmAt); if (g) { segs = g; source = 'gps' } }
    const merged = mergeSame(segs.map(s => ({ ...s, type: s.type === 'warm' || s.type === 'cool' ? 'walk' : s.type, named: s.type })));
    // riscaldamento e defaticamento camminati non contano come recuperi
    const middleWalks = merged.slice(1, -1).filter(s => s.type === 'walk').map(s => s.sec);
    const mw = median(middleWalks);
    let warm = 0, cool = 0;
    const hasRun = merged.some(s => s.type === 'run' || s.type === 'fast');
    if (hasRun && merged[0]?.type === 'walk' && (merged[0].named === 'warm' || (mw ? merged[0].sec > mw * 1.5 : merged[0].sec >= 150))) { warm = merged[0].sec; merged[0].role = 'warm' }
    const lastSeg = merged.at(-1);
    if (hasRun && merged.length > 1 && lastSeg?.type === 'walk' && (lastSeg.named === 'cool' || (mw ? lastSeg.sec > mw * 1.5 : lastSeg.sec >= 150))) { cool = lastSeg.sec; lastSeg.role = 'cool' }
    const runs = merged.filter(s => s.type === 'run').map(s => s.sec);
    const walks = merged.filter(s => s.type === 'walk' && !s.role).map(s => s.sec);
    const fasts = merged.filter(s => s.type === 'fast').map(s => s.sec);
    const runTotal = sum(runs), walkTotal = sum(walks);
    let structure = 'unknown';
    if (source !== 'none') structure = walks.length ? 'intervals' : runs.length ? 'continuous' : 'unknown';
    if (structure === 'unknown' && !(r.blocks || []).length) structure = r.moving / r.km > WALK_THRESHOLD ? 'mixed' : 'continuous-guess';
    const R = median(runs), W = median(walks);
    const longest = runs.length ? Math.max(...runs) : structure === 'continuous-guess' ? r.moving : 0;

    // esecuzione rispetto al programma GPS (livePlan)
    const exec = { planned: false, runsCut: 0, walksLong: 0, runsLong: 0, walksShort: 0, inserted: 0 };
    if (r.livePlan?.length && r.actualPhases?.length) {
      exec.planned = true;
      const plan = new Map(r.livePlan.map(p => [String(p.name).trim().toLowerCase(), p.seconds]));
      const raw = r.actualPhases.map((p, i) => ({ name: p.name, type: classify(p.name), sec: (r.actualPhases[i + 1]?.start ?? r.moving) - p.start }));
      raw.slice(0, -1).forEach((p, i) => {
        const planned = plan.get(String(p.name).trim().toLowerCase());
        if (!planned) { if (p.type === 'fast' || p.type === 'walk') exec.inserted++; return }
        if (p.type === 'warm' || p.type === 'cool') return;
        if (i === 0 && p.type === 'walk' && warm) return;
        if (p.type === 'run' || p.type === 'fast') { if (p.sec < planned * .9 - 3) exec.runsCut++; else if (p.sec > planned * 1.1 + 3) exec.runsLong++ }
        if (p.type === 'walk') { if (p.sec > planned * 1.15 + 5) exec.walksLong++; else if (p.sec < planned * .85 - 3) exec.walksShort++ }
      });
    }

    // passo nei tratti di corsa e calo nella seconda metà
    let runPace = null, walkPace = null, fade = null, startFast = false;
    const runSegs = merged.filter(s => s.type === 'run');
    if (kmAt && runSegs.length) {
      const d = s => Math.max(0, kmAt(s.start + s.sec) - kmAt(s.start));
      const rk = sum(runSegs.map(d)); if (rk > .05) runPace = sum(runSegs.map(s => s.sec)) / rk;
      const ws = merged.filter(s => s.type === 'walk'), wk = sum(ws.map(d)); if (wk > .05) walkPace = sum(ws.map(s => s.sec)) / wk;
      const half = r.moving / 2, A = runSegs.filter(s => s.start + s.sec / 2 < half), B = runSegs.filter(s => s.start + s.sec / 2 >= half);
      const pace = list => { const k = sum(list.map(d)); return k > .05 ? sum(list.map(s => s.sec)) / k : null };
      let pa = pace(A), pb = pace(B);
      if (runSegs.length === 1 && runSegs[0].sec >= 360) { const s0 = runSegs[0], h = s0.sec / 2; pa = pace([{ start: s0.start, sec: h }]); pb = pace([{ start: s0.start + h, sec: h }]) }
      if (pa && pb) fade = pb / pa - 1;
      const first = pace(runSegs.slice(0, 1)); if (first && runPace && runSegs.length > 2) startFast = first < runPace * .94;
    }
    if (!runPace) {
      if (structure === 'continuous' || structure === 'continuous-guess') runPace = r.moving / r.km;
      else if (runTotal) { const rk = r.km - (walkTotal + warm + cool) / WALK_PACE; if (rk > .2) runPace = runTotal / rk }
    }
    const full = (r.splits || []).filter(s => s.km === 1 && s.seconds > 0);
    if (fade === null && full.length >= 3 && structure !== 'intervals') fade = full.at(-1).seconds / full[0].seconds - 1;
    const climb = sum((r.splits || []).map(s => Math.max(0, s.elev || 0))) / r.km;
    const pauseSec = sum((r.pauses || []).map(p => p.seconds || 0));
    const struggle = exec.runsCut > 0 || exec.walksLong >= 2 || r.effort === 'hard';
    const clean = !struggle && exec.walksLong === 0 && (fade === null || fade < .1);
    return {
      r, id: r.id, date: r.date, km: r.km, moving: r.moving, pace: r.moving / r.km, effort: r.effort, rpe: RPE[r.effort] || 5,
      load: r.moving / 60 * (RPE[r.effort] || 5), group: r.outingType === 'group', source, structure, segs: merged,
      runs, walks, fasts, R, W, reps: runs.length, longest, runTotal, walkTotal, warm, cool, exec,
      runPace, walkPace, fade, startFast, climb, pauseSec, struggle, clean,
      main: Math.max(0, r.moving - warm - cool)
    };
  }

  const sameIntervals = (a, b) => a && b && a.structure === 'intervals' && b.structure === 'intervals' && near(a.R, b.R, .12) && near(a.W || 1, b.W || 1, .2);
  const sameContinuous = (a, b) => a && b && /continuous/.test(a.structure) && /continuous/.test(b.structure) && near(a.km, b.km, .1);

  function stageOf(cont, contKm) {
    if (cont < 180) return 1; if (cont < 480) return 2; if (cont < 1200) return 3;
    if (contKm < 5) return 4; if (contKm < 8) return 5; return 6;
  }
  const STAGES = [
    null,
    { name: 'Base corsa e cammino', short: 'Base', text: 'Tratti di corsa brevi alternati a camminate. Qui si costruisce l’abitudine al movimento.' },
    { name: 'Intervalli in crescita', short: 'Intervalli', text: 'Le frazioni di corsa durano qualche minuto. Si allungano poco alla volta.' },
    { name: 'Verso la corsa continua', short: 'Ponte', text: 'Blocchi lunghi di corsa e recuperi corti: la camminata sta per sparire.' },
    { name: 'Corsa continua', short: 'Continua', text: 'Corri senza fermarti. Ora si costruisce la distanza, un po’ alla volta.' },
    { name: 'Costruzione della distanza', short: 'Distanza', text: 'Oltre i 5 km. Si alternano uscite facili, lunghi e i primi stimoli di ritmo.' },
    { name: 'Ritmo e qualità', short: 'Qualità', text: 'Base solida: si lavora su ritmo, variazioni e distanze più lunghe.' }
  ];

  function profile(allRuns, today = dayKey(new Date())) {
    const list = allRuns.filter(r => r.date <= today && r.km > 0 && r.moving > 0).sort((a, b) => b.date.localeCompare(a.date) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    if (!list.length) return { empty: true, today, all: [], recent: [], STAGES };
    const all = list.slice(0, 40).map(analyzeRun);
    all.forEach(a => a.age = age(a.date, today));
    const last = all[0];
    let recent = all.filter(a => a.age <= 42).slice(0, 12);
    const stale = !recent.length; if (stale) recent = [last];
    const window21 = all.filter(a => a.age <= 21);
    const base = window21.length ? window21 : recent;
    const continuousOf = a => /continuous/.test(a.structure) ? a.main : a.longest;
    const cont = Math.max(0, ...base.map(continuousOf));
    const contKm = Math.max(0, ...base.filter(a => /continuous/.test(a.structure) && a.main >= 900).map(a => a.km * (a.main / a.moving)));
    const stage = stageOf(cont, contKm);

    // volumi e carico
    const week = k => all.filter(a => a.age >= 7 * k && a.age < 7 * k + 7);
    const weeks = [0, 1, 2, 3].map(k => { const w = week(k); return { runs: w.length, minutes: sum(w.map(a => a.moving / 60)), km: sum(w.map(a => a.km)), load: sum(w.map(a => a.load)) } });
    const spanDays = Math.min(28, Math.max(7, all.at(-1).age + 1));
    const in28 = all.filter(a => a.age < 28);
    const freq = in28.length / (spanDays / 7);
    const chronic = sum(in28.map(a => a.load)) / (spanDays / 7);
    const acute = weeks[0].load;
    const acwr = spanDays >= 21 && chronic > 0 ? acute / chronic : null;
    let consecutive = 1;
    for (let i = 1; i < all.length && all[i - 1].age <= 1 + (i - 1); i++) { if (all[i].age - all[i - 1].age === 1) consecutive++; else if (all[i].age !== all[i - 1].age) break }
    if (last.age > 1) consecutive = 0;

    // continuità sulla stessa seduta
    const lastIntervals = recent.find(a => a.structure === 'intervals');
    const lastContinuous = recent.find(a => /continuous/.test(a.structure));
    const ref = stage <= 3 ? (lastIntervals || last) : (lastContinuous || last);
    const sameFn = ref.structure === 'intervals' ? sameIntervals : sameContinuous;
    const streak = []; for (const a of recent) { if (a === ref || sameFn(a, ref)) streak.push(a); else if (a.structure === ref.structure || /continuous/.test(a.structure) === /continuous/.test(ref.structure)) break }
    const cleanEasy = streak.filter(a => a.effort === 'easy' && a.clean).length;
    // l'ultima modifica fatta dall'atleta (per alternare le leve)
    let lastChange = null;
    const prevDifferent = recent.slice(recent.indexOf(ref) + 1).find(a => a.structure === 'intervals' && !sameIntervals(a, ref));
    if (ref.structure === 'intervals' && prevDifferent) {
      if (ref.R > prevDifferent.R * 1.08 && ref.W > prevDifferent.W * 1.08) lastChange = 'bothUp';
      else if (ref.R > prevDifferent.R * 1.08) lastChange = 'runUp';
      else if (ref.W < prevDifferent.W * .92) lastChange = 'walkDown';
      else if (ref.R < prevDifferent.R * .92) lastChange = 'stepBack';
    }
    // ultimo livello eseguito bene, per tornare indietro con criterio
    const lastCleanLevel = recent.find(a => a.structure === 'intervals' && a.clean && a.effort !== 'hard' && a !== ref && a.R < ref.R);

    // tendenza del passo di corsa (s/km per settimana) sulle uscite recenti
    const paced = recent.filter(a => a.runPace && !a.group).slice(0, 8);
    let paceTrend = null;
    if (paced.length >= 4) {
      const xs = paced.map(a => -a.age), ys = paced.map(a => a.runPace), mx = sum(xs) / xs.length, my = sum(ys) / ys.length;
      const den = sum(xs.map(x => (x - mx) ** 2)); if (den > 0) paceTrend = sum(xs.map((x, i) => (x - mx) * (ys[i] - my))) / den * 7;
    }
    const easyPace = median(recent.filter(a => a.runPace && a.effort !== 'hard').map(a => a.runPace)) || median(recent.map(a => a.runPace || a.pace));
    const efforts = recent.slice(0, 3).map(a => a.effort);
    const lastFast = all.find(a => a.fasts.length || a.exec.inserted && a.fasts.length);
    const daysSinceFast = lastFast ? lastFast.age : Infinity;
    const gaps = recent.slice(1).map((a, i) => a.age - recent[i].age);
    const maxGap = gaps.length ? Math.max(...gaps) : 0;
    const monthsKm = sum(all.filter(a => a.age < 30).map(a => a.km));
    const totalKm = sum(list.map(r => r.km));
    return {
      empty: false, today, all, recent, stale, last, daysSince: last.age, stage, stageInfo: STAGES[stage], STAGES, cont, contKm,
      weeks, freq, acute, chronic, acwr, consecutive, ref, streak, streakLen: streak.length, cleanEasy, lastChange, lastCleanLevel,
      paceTrend, easyPace, efforts, daysSinceFast, maxGap, monthsKm, totalKm, count: list.length,
      hasExec: recent.some(a => a.exec.planned), missingEffort: recent.every(a => !RPE[a.effort])
    };
  }

  // Prontezza di oggi (0–100) dai dati e dal check-in.
  function readiness(p, checkin = {}, ranToday = false) {
    if (p.empty) return { score: 70, notes: [] };
    let score = 72; const notes = [];
    const last = p.last;
    if (last.effort === 'easy') { score += 8 } else if (last.effort === 'hard') { score -= 15; notes.push('ultima uscita impegnativa') }
    if (last.struggle && last.effort !== 'hard') { score -= 8; notes.push('nell’ultima seduta hai accorciato blocchi o allungato recuperi') }
    const d = p.daysSince;
    if (d === 0) { score -= 30; notes.push('hai già corso oggi') }
    else if (d === 1) { score -= last.effort === 'hard' ? 18 : last.effort === 'medium' ? 8 : 4; notes.push(ranToday ? 'hai appena corso' : 'hai corso ieri') }
    else if (d <= 3) score += 6;
    else if (d <= 7) score += 2;
    else if (d <= 14) { score -= 6; notes.push(d + ' giorni senza correre') }
    else { score -= 15; notes.push(d + ' giorni senza correre') }
    if (p.consecutive >= 3) { score -= 20; notes.push(p.consecutive + ' giorni consecutivi di corsa') } else if (p.consecutive === 2 && d <= 1) score -= 8;
    if (p.acwr !== null) { if (p.acwr > 1.5) { score -= 18; notes.push('carico della settimana molto sopra la tua media') } else if (p.acwr > 1.3) { score -= 8; notes.push('carico della settimana sopra la media') } else if (p.acwr < .8) score += 4 }
    const hardRecent = p.efforts.filter(e => e === 'hard').length; if (hardRecent >= 2) { score -= 10; notes.push('due delle ultime tre uscite impegnative') }
    const f = checkin.feeling;
    if (f === 'great') score += 12; else if (f === 'tired') { score -= 22; notes.push('oggi ti senti stanco') } else if (f === 'sore') { score -= 30; notes.push('hai i muscoli indolenziti') } else if (f === 'pain') { score = 5; notes.push('hai segnalato un dolore') } else if (f === 'stop') { score = 0 }
    if (checkin.sleep === 'bad') { score -= 10; notes.push('hai dormito poco') }
    return { score: Math.max(0, Math.min(100, Math.round(score))), notes };
  }

  return { analyzeRun, profile, readiness, classify, median, sum, near, sameIntervals, STAGES, WALK_PACE, localDate, age };
})();
