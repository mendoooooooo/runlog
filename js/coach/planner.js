// Runlog · Coach — motore decisionale: sceglie la prossima seduta e la motiva.
// Principi: una sola leva per volta, progressi piccoli, si consolida prima di aumentare,
// la fatica registrata conta più dei numeri, i segnali di sovraccarico vincono su tutto.
'use strict';
const CoachPlanner = (() => {
  const { median, sum, readiness } = CoachAnalysis;
  const WALK_PACE = 660;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const step = x => x < 180 ? Math.max(15, Math.round(x / 15) * 15) : x < 600 ? Math.round(x / 30) * 30 : Math.round(x / 60) * 60;
  const kmText = k => (Math.round(k * 100) / 100).toLocaleString('it-IT', { maximumFractionDigits: 2 });
  const kmRound = k => k >= 3 ? Math.round(k * 2) / 2 : Math.round(k * 4) / 4;
  function words(sec) {
    sec = Math.round(sec);
    if (sec < 60) return sec + ' secondi';
    const m = Math.floor(sec / 60), s = sec % 60;
    if (!s) return m + (m === 1 ? ' minuto' : ' minuti');
    return m + ':' + String(s).padStart(2, '0') + ' min';
  }
  const clock = s => fmtTime(Math.round(s));
  const P_words = s => words(s);
  const pair = (R, W) => clock(R) + ' corsa + ' + clock(W) + ' cammino';
  const scheme = (R, W, reps) => reps + ' × (' + pair(R, W) + ')';
  const paceText = s => fmtTime(Math.round(s)) + '/km';

  // ——— costruzione delle sedute ———
  function intervalSession({ R, W, reps, warm = 300, cool = 240, sprint = false, runPace }) {
    const steps = [{ type: 'warm', sec: warm, label: 'Riscaldamento', note: 'Camminata a passo svelto, spalle sciolte.' }];
    for (let i = 0; i < reps; i++) {
      if (sprint && i === reps - 1 && R > 45) {
        steps.push({ type: 'run', sec: R - 15, label: 'Corsa', note: 'Ritmo facile.' });
        steps.push({ type: 'fast', sec: 15, label: 'Sprint', note: 'Accelera in modo progressivo fino a un ritmo brillante, non al massimo.' });
      } else steps.push({ type: 'run', sec: R, label: 'Corsa', note: i === 0 ? 'Parti più piano di quanto pensi.' : '' });
      if (i < reps - 1) steps.push({ type: 'walk', sec: W, label: 'Camminata', note: '' });
    }
    steps.push({ type: 'cool', sec: cool, label: 'Defaticamento', note: 'Cammina tranquillo e lascia scendere il respiro.' });
    return finish(steps, runPace);
  }
  function continuousSession({ sec, warm = 300, cool = 300, strides = 0, runPace, warmLabel }) {
    const steps = [{ type: 'warm', sec: warm, label: 'Riscaldamento', note: warmLabel || 'Camminata svelta, poi un minuto di corsa lentissima.' }, { type: 'run', sec, label: 'Corsa', note: 'Ritmo da conversazione: devi riuscire a parlare a frasi intere.' }];
    for (let i = 0; i < strides; i++) { steps.push({ type: 'fast', sec: 20, label: 'Allungo', note: 'Accelera gradualmente per 20 secondi, falcata sciolta.' }); steps.push({ type: 'walk', sec: 60, label: 'Camminata', note: '' }) }
    steps.push({ type: 'cool', sec: cool, label: 'Defaticamento', note: 'Camminata e qualche minuto di allungamento leggero.' });
    return finish(steps, runPace);
  }
  function fartlekSession({ sec, runPace }) {
    const reps = clamp(Math.round((sec - 600) / 180), 4, 8);
    const steps = [{ type: 'warm', sec: 300, label: 'Riscaldamento', note: 'Camminata svelta.' }, { type: 'run', sec: 600, label: 'Corsa', note: 'Dieci minuti facili.' }];
    for (let i = 0; i < reps; i++) { steps.push({ type: 'fast', sec: 60, label: 'Variazione', note: 'Ritmo vivace ma controllato: respiro intenso, non affannoso.' }); steps.push({ type: 'run', sec: 120, label: 'Corsa', note: 'Torna al ritmo facile.' }) }
    steps.push({ type: 'cool', sec: 300, label: 'Defaticamento', note: 'Camminata.' });
    return finish(steps, runPace, .88);
  }
  function progressiveSession({ sec, runPace }) {
    const a = step(sec * .66), b = step(sec - a);
    return finish([{ type: 'warm', sec: 300, label: 'Riscaldamento', note: 'Camminata svelta.' }, { type: 'run', sec: a, label: 'Corsa', note: 'Ritmo facile.' }, { type: 'fast', sec: b, label: 'Progressione', note: 'Aumenta il ritmo poco alla volta, chiudi brillante ma in controllo.' }, { type: 'cool', sec: 300, label: 'Defaticamento', note: 'Camminata.' }], runPace, .93);
  }
  function tempoSession({ runPace, blocks = 3, block = 300 }) {
    const steps = [{ type: 'warm', sec: 300, label: 'Riscaldamento', note: 'Camminata svelta.' }, { type: 'run', sec: 600, label: 'Corsa', note: 'Dieci minuti facili.' }];
    for (let i = 0; i < blocks; i++) { steps.push({ type: 'fast', sec: block, label: 'Ritmo veloce', note: 'Ritmo “comodamente impegnativo”: parli a monosillabi.' }); if (i < blocks - 1) steps.push({ type: 'run', sec: 120, label: 'Corsa', note: 'Facile.' }) }
    steps.push({ type: 'run', sec: 300, label: 'Corsa', note: 'Facile.' }, { type: 'cool', sec: 300, label: 'Defaticamento', note: 'Camminata.' });
    return finish(steps, runPace, .9);
  }
  function walkSession(sec) { return finish([{ type: 'walk', sec, label: 'Camminata', note: 'Passo svelto, respiro regolare. Niente corsa oggi.' }], 420) }
  function finish(steps, runPace, fastFactor = .85) {
    runPace = runPace || 420;
    const pace = t => t === 'run' ? runPace : t === 'fast' ? runPace * fastFactor : WALK_PACE * (t === 'walk' ? 1 : 1.05);
    const total = sum(steps.map(s => s.sec)), km = sum(steps.map(s => s.sec / pace(s.type)));
    const run = sum(steps.filter(s => s.type === 'run' || s.type === 'fast').map(s => s.sec));
    const live = steps.map(s => ({ name: s.label, seconds: Math.round(s.sec) }));
    return { steps, total, km, run, live };
  }

  // ——— leva di progressione per gli intervalli ———
  function progressIntervals(R, W, reps, lastChange, goal, mainPrev) {
    const ratio = W / R;
    const target = clamp((mainPrev || reps * R + (reps - 1) * W) * 1.05, 15 * 60, (goal === 'fitness' ? 30 : 36) * 60);
    const fit = (r, w) => clamp(Math.round((target + w) / (r + w)), 3, 12);
    if (R >= 480 && W <= 90) return { kind: 'continuousTest' };
    if (R >= 300 && W <= 60) { const R2 = R <= 330 ? 480 : Math.min(600, step(R + 180)), W2 = Math.max(90, W + 30); return { kind: 'bothUp', R: R2, W: W2, reps: fit(R2, W2) } }
    if (W >= 120 && ratio >= .75) { const W2 = Math.max(60, step(W - 30)); return { kind: 'walkDown', R, W: W2, reps: fit(R, W2) } }
    if (R < 120) { const R2 = step(R + 30); return { kind: 'runUp', R: R2, W, reps: fit(R2, W) } }
    if (W > 60 && ratio > .5 && lastChange === 'runUp') { const W2 = Math.max(60, step(W - 30)); return { kind: 'walkDown', R, W: W2, reps: fit(R, W2) } }
    if (W > 90 && ratio > .5) { const W2 = Math.max(60, step(W - 30)); return { kind: 'walkDown', R, W: W2, reps: fit(R, W2) } }
    const R2 = step(R + (R < 180 ? 30 : 60));
    return { kind: 'runUp', R: R2, W, reps: fit(R2, W) };
  }
  const continuousFromIntervals = (R, runPace) => { const sec = clamp(Math.round(R * 2 / 60) * 60, 600, 1200); const km = kmRound(sec / runPace); return { sec: Math.round(km * runPace / 60) * 60 || sec, km } };

  const LABEL = {
    first: 'Primo passo', rest: 'Riposo', recovery: 'Recupero attivo', restart: 'Ripartenza', comeback: 'Ripresa', repeat: 'Consolida', confirm: 'Conferma',
    runUp: 'Più corsa', walkDown: 'Meno cammino', bothUp: 'Blocchi più lunghi', bothDown: 'Blocchi più corti', walkUp: 'Più recupero', stepBack: 'Passo indietro',
    slowDown: 'Più piano', moreReps: 'Più ripetizioni', continuousTest: 'Corsa continua', timeUp: 'Più autonomia', distanceUp: 'Più distanza', easy: 'Seduta facile',
    strides: 'Allunghi', fartlek: 'Fartlek', progressive: 'Progressivo', tempo: 'Ritmo', long: 'Lungo', sprintTest: 'Sprint di prova', calibrate: 'Calibrazione'
  };

  function whenText(p, rd) {
    if (p.empty) return { days: 0, text: 'Oggi, quando vuoi' };
    const e = p.last.effort, beginner = p.stage <= 3;
    let rest = e === 'hard' ? 2 : e === 'medium' ? (beginner ? 2 : 1) : (beginner ? 2 : 1);
    if (p.consecutive >= 2) rest = Math.max(rest, 2);
    const left = Math.max(0, rest - p.daysSince);
    if (rd.score < 35 && left === 0) return { days: 1, text: 'Domani, se le sensazioni migliorano' };
    if (left === 0) return { days: 0, text: 'Oggi va bene' };
    if (left === 1) return { days: 1, text: p.daysSince === 0 ? 'Domani' : 'Domani (oggi lascia recuperare le gambe)' };
    return { days: left, text: 'Tra ' + left + ' giorni: ' + (e === 'hard' ? 'l’ultima è stata dura' : 'il corpo si adatta nei giorni di riposo') };
  }

  // ——— decisione principale ———
  function decide(p, checkin = {}, settings = {}) {
    const goal = settings.goal || 'auto';
    if (p.empty) return firstSession(checkin);
    // se ha già corso oggi, si pianifica la prossima uscita senza penalizzare il "già corso oggi"
    const forTomorrow = p.daysSince === 0;
    const rd = readiness(forTomorrow ? { ...p, daysSince: 1 } : p, forTomorrow ? {} : checkin, forTomorrow);
    const when = whenText(p, rd);
    const ctx = { p, rd, goal, checkin, settings, when, reasons: [], watch: [], notes: [] };
    let plan;
    if (checkin.feeling === 'pain') plan = restPlan(ctx, 'pain');
    else if (checkin.feeling === 'stop') plan = restPlan(ctx, 'choice');
    else if (p.consecutive >= 3 && !forTomorrow) plan = restPlan(ctx, 'streak');
    else if (p.acwr !== null && p.acwr > 1.6) plan = recoveryPlan(ctx, 'load');
    else if (rd.score < 30) plan = recoveryPlan(ctx, 'low');
    else if (p.daysSince >= 60) plan = restartPlan(ctx, 'long');
    else if (p.daysSince >= 21) plan = restartPlan(ctx, 'mid');
    else if (p.daysSince >= 11) plan = comebackPlan(ctx);
    else plan = p.stage <= 3 ? intervalsPlan(ctx) : continuousPlan(ctx);
    // sul tapis roulant la seduta viene ricostruita a blocchi: le richieste si applicano dopo, sui blocchi veri
    const tmFirst = settings.terrain === 'treadmill' && checkin.wish?.type !== 'custom';
    if (!tmFirst) { plan = applyWish(plan, ctx); plan = applyBudget(plan, ctx) }
    plan = applyTerrain(plan, ctx);
    if (tmFirst) {
      if (plan.treadmill) { plan = treadmillWish(plan, ctx); plan = treadmillBudget(plan, ctx) }
      else { plan = applyWish(plan, ctx); plan = applyBudget(plan, ctx) }
    }
    if (settings.terrain === 'treadmill' && plan.kind !== 'rest') plan = tmIncline(plan, ctx);
    plan = applyUnit(plan, ctx);
    plan.when = plan.when || when;
    plan.readiness = rd;
    plan.label = plan.label || LABEL[plan.kind] || 'Seduta';
    plan.confidence = confidence(p);
    plan.paceHint = paceHint(ctx, plan);
    plan.roadmap = plan.kind === 'rest' ? [] : roadmap(ctx, plan);
    plan.milestone = milestone(ctx, plan);
    return plan;
  }

  function firstSession(checkin) {
    const s = intervalSession({ R: 60, W: 90, reps: 8, warm: 300, cool: 300, runPace: 450 });
    return {
      kind: 'first', label: LABEL.first, title: 'La tua prima uscita', session: s, when: { days: 0, text: 'Oggi, quando vuoi' },
      headline: 'Partiamo con calma: 1 minuto di corsa e 1:30 di camminata, ripetuti 8 volte. L’obiettivo non è la velocità, è finire con la sensazione di poterne fare ancora.',
      reasons: ['Il diario è vuoto, quindi parto dallo schema più sicuro per chi inizia: tratti di corsa brevi e recuperi più lunghi della corsa.', 'Cinque minuti di camminata prima e dopo preparano muscoli e articolazioni.'],
      ifHard: 'Se una frazione di corsa ti mette in affanno, camminala: conta averla iniziata, non finita.', ifGreat: 'Se finisci fresco non aggiungere nulla: la prossima volta alzerò io il carico.',
      watch: ['Corri così piano da poter parlare.', 'Avvia il GPS con gli intervalli guidati: così leggo i tuoi blocchi e la prossima proposta sarà su misura.', 'A fine corsa segna la fatica (facile, media, impegnativa): è il dato che uso di più.'],
      readiness: readiness({ empty: true }), confidence: { level: 'bassa', text: 'Nessuna uscita registrata: la proposta è generica.' }, roadmap: [
        { title: '8 × (1:00 corsa + 1:30 cammino)', detail: 'Ripetila 2 volte' }, { title: '8 × (1:30 corsa + 1:30 cammino)', detail: 'Se le prime due sono facili' }, { title: '7 × (2:00 corsa + 1:30 cammino)', detail: 'Poi accorcio la camminata' }], milestone: null
    };
  }
  function restPlan(ctx, why) {
    const { p } = ctx;
    const texts = {
      pain: ['Oggi niente corsa.', 'Con un dolore (non la normale stanchezza muscolare) correre rischia di trasformare un fastidio in un infortunio. Riposa, e se il dolore è localizzato, peggiora camminando o dura più di 2–3 giorni, fatti vedere da un medico o da un fisioterapista. Quando passa, ripartiamo con una seduta più leggera.'],
      choice: ['Oggi riposo, e va benissimo così.', 'Il miglioramento avviene proprio nei giorni di riposo: il corpo si adatta al lavoro fatto. Domani rivaluto la proposta.'],
      streak: ['Oggi ti consiglio di fermarti.', 'Hai corso ' + p.consecutive + ' giorni di fila. A questo livello i tendini si adattano più lentamente dei muscoli e del fiato: un giorno libero ora ti fa progredire di più che un’altra uscita.']
    }[why];
    return {
      kind: 'rest', title: texts[0], headline: texts[1], session: why === 'pain' ? null : walkSession(1800),
      reasons: [texts[1]], ifHard: '', ifGreat: why === 'pain' ? '' : 'Se hai voglia di muoverti: 20–30 minuti di camminata o bici leggera, senza fatica.',
      watch: why === 'pain' ? ['Non correre finché il dolore non è scomparso camminando e scendendo le scale.'] : ['Idratati e dormi bene: il recupero inizia lì.'], when: { days: 1, text: why === 'pain' ? 'Quando il dolore è passato' : 'Domani rivalutiamo' }
    };
  }
  function recoveryPlan(ctx, why) {
    const { p, rd } = ctx;
    const ref = p.ref;
    const runPace = ref.runPace || p.easyPace || 420;
    let session, title;
    if (p.stage <= 3) { const R = Math.max(45, step((ref.R || 60) * .6)), W = Math.max(90, step((ref.W || 60) + 30)); session = intervalSession({ R, W, reps: 6, runPace }); title = 'Uscita di scarico: ' + scheme(R, W, 6) }
    else { const sec = step(Math.min(ref.main || 1200, 1500) * .6); session = continuousSession({ sec, runPace }); title = 'Uscita di scarico: ' + words(sec) + ' facilissimi' }
    const cause = why === 'load' ? 'Negli ultimi 7 giorni hai accumulato molto più carico della tua media delle ultime settimane (rapporto ' + p.acwr.toFixed(2).replace('.', ',') + '). È il momento in cui aumenta il rischio di sovraccarico.' : 'Mettendo insieme i segnali (' + rd.notes.join(', ') + ') oggi la tua prontezza è bassa.';
    return {
      kind: 'recovery', title, session, headline: 'Oggi meglio scaricare. ' + cause + ' Ti propongo una seduta corta e molto facile — oppure riposo completo, se preferisci.',
      reasons: [cause, 'Una seduta leggera mantiene l’abitudine senza aggiungere fatica.'], ifHard: 'Se anche così è pesante, fermati e cammina: oggi non serve dimostrare niente.', ifGreat: 'Anche se ti senti bene, non allungare: il beneficio di oggi è proprio il recupero.',
      watch: ['Ritmo molto lento, devi poter cantare.', 'Nessuna accelerazione.']
    };
  }
  function restartPlan(ctx, how) {
    const { p } = ctx;
    const ref = p.ref, runPace = (ref.runPace || p.easyPace || 420) * 1.05;
    let R, W, reps;
    if (how === 'long') { R = 60; W = 90; reps = 8 }
    else if (p.stage >= 4) { R = clamp(step(p.cont * .35), 180, 600); W = 60; reps = clamp(Math.round(1500 / (R + W)), 3, 8) }
    else { R = Math.max(60, step((ref.R || 60) * .6)); W = Math.max(90, ref.W || 90); reps = clamp(Math.round(1320 / (R + W)), 4, 10) }
    return {
      kind: 'restart', session: intervalSession({ R, W, reps, runPace }), title: 'Ripartenza: ' + scheme(R, W, reps),
      headline: 'Sono passati ' + p.daysSince + ' giorni dall’ultima uscita. ' + (how === 'long' ? 'Dopo una pausa così lunga riparto quasi da zero: il fiato torna in fretta, tendini e articolazioni hanno bisogno di più tempo.' : 'Riparto da un livello più basso di dove eri arrivato: in 2–3 uscite, se va bene, torniamo ai tuoi numeri.'),
      reasons: ['Pausa di ' + p.daysSince + ' giorni: parte dell’adattamento si è perso, soprattutto quello di muscoli e tendini.', p.stage >= 4 ? 'Prima della pausa correvi fino a ' + words(p.cont) + ' di fila: torno agli intervalli lunghi solo per una o due uscite.' : 'Riduco i tratti di corsa e tengo recuperi generosi.'],
      ifHard: 'Se è faticosa, la prossima la ripetiamo identica.', ifGreat: 'Se va facile, alla prossima recupero metà della differenza con il tuo livello precedente.',
      watch: ['Non inseguire il ritmo di prima della pausa.', 'Registra la fatica: mi serve per capire quanto velocemente risali.']
    };
  }
  function comebackPlan(ctx) {
    const { p } = ctx; const ref = p.ref, runPace = (ref.runPace || p.easyPace || 420) * 1.03;
    let session, title;
    if (ref.structure === 'intervals' && ref.R) { const R = step(ref.R * .8), W = ref.W || 60, reps = ref.reps || 6; session = intervalSession({ R, W, reps, runPace }); title = 'Ripresa: ' + scheme(R, W, reps) }
    else { const sec = step(Math.max(600, (ref.main || ref.moving) * .75)); session = continuousSession({ sec, runPace }); title = 'Ripresa: ' + words(sec) + ' di corsa facile' }
    return {
      kind: 'comeback', session, title, headline: 'Dopo ' + p.daysSince + ' giorni di stop non riparto da dove eri: tolgo circa il 20% e vediamo come rispondi.',
      reasons: ['Ultima uscita ' + p.daysSince + ' giorni fa.', 'Una pausa di questa durata fa perdere poco, ma rientrare subito al massimo è il modo più comune per farsi male.'],
      ifHard: 'Se è dura, la prossima la ripeti uguale.', ifGreat: 'Se è facile, alla prossima torni allo schema di prima della pausa.', watch: ['Parti piano: i primi minuti dopo una pausa ingannano.']
    };
  }

  function intervalsPlan(ctx) {
    const { p, rd, goal } = ctx;
    const L = p.ref;
    const runPace = L.runPace || p.easyPace || 450;
    if (L.structure !== 'intervals' || !L.R) return calibratePlan(ctx);
    const R = L.R, W = L.W || 60, reps = Math.max(3, L.reps), main = reps * R + (reps - 1) * W;
    const cur = scheme(R, W, reps);
    const r = ctx.reasons;
    const execText = L.exec.planned ? (L.struggle || L.exec.walksLong ? describeExec(L) : 'hai completato tutti i blocchi come previsto') : 'non ho il confronto con un programma GPS';
    r.push('Ultima seduta di riferimento (' + dayLabel(L.date) + '): ' + cur + ', segnata ' + effortWord(L.effort) + '; ' + execText + '.');
    if (p.streakLen > 1) r.push('L’hai già fatta ' + p.streakLen + ' volte di fila' + (p.cleanEasy ? ', ' + p.cleanEasy + (p.cleanEasy === 1 ? ' volta facile e pulita' : ' volte facile e pulita') : '') + '.');
    if (L.fade !== null && L.fade > .05) r.push('Nella seconda metà le frazioni di corsa sono state più lente del ' + Math.round(L.fade * 100) + '%: segno che il fiato non è ancora sufficiente per quel ritmo.');
    if (L.startFast) r.push('La prima frazione è stata nettamente più veloce delle altre: partenza troppo rapida.');
    if (L.group) r.push('Era un’uscita di gruppo: il ritmo potrebbe non essere stato il tuo.');
    let kind, R2 = R, W2 = W, reps2 = reps, sprint = false, headline, ifHard, ifGreat, repeatTimes = 0;

    if (L.struggle) {
      if (L.exec.runsCut && !L.exec.walksLong) {
        if ((L.fade !== null && L.fade > .08) || R >= 240) {
          kind = 'bothDown'; R2 = step(R * .7); W2 = Math.max(45, step(W * .75)); reps2 = clamp(Math.round((main + W2) / (R2 + W2)), 3, 14);
          headline = 'Hai accorciato ' + plural(L.exec.runsCut, 'frazione', 'frazioni') + ' di corsa. Invece di tornare indietro, spezzo il lavoro: frazioni più corte e camminate più brevi, con più ripetizioni. Il tempo totale di corsa resta quasi uguale, ma ogni tratto è alla tua portata.';
        } else {
          kind = 'stepBack'; R2 = p.lastCleanLevel ? p.lastCleanLevel.R : step(R * .8);
          headline = 'Le frazioni da ' + clock(R) + ' sono state un salto un po’ troppo grande. Torno a ' + clock(R2) + ' di corsa, che avevi già gestito bene, e da lì risaliamo con calma.';
        }
      } else if (L.exec.walksLong && !L.exec.runsCut) {
        kind = 'walkUp'; W2 = step(W + 30);
        headline = 'Hai corso tutte le frazioni, ma ti sono servite camminate più lunghe del previsto. Ti do proprio quello: stessa corsa, ' + words(W2 - W) + ' di recupero in più. Quando la chiudi facile, lo riduco di nuovo.';
      } else if (L.exec.runsCut && L.exec.walksLong) {
        kind = 'stepBack'; R2 = p.lastCleanLevel ? p.lastCleanLevel.R : step(R * .8); W2 = step(W + 30);
        headline = 'L’ultima è stata dura sia nella corsa che nei recuperi. Faccio un passo indietro su entrambi: ' + pair(R2, W2) + '. Non è un passo indietro vero: è consolidare la base per salire meglio.';
      } else if (p.efforts[1] === 'hard') {
        kind = 'stepBack'; R2 = p.lastCleanLevel ? p.lastCleanLevel.R : step(R * .8); reps2 = Math.max(3, reps - 1);
        headline = 'Due uscite di fila segnate impegnative: è il segnale che il carico è un po’ sopra il tuo livello attuale. Torno indietro di un gradino.';
      } else if (L.startFast || (L.fade !== null && L.fade > .06)) {
        kind = 'slowDown';
        headline = 'La struttura va bene, il problema è il ritmo: sei partito forte e poi hai pagato. Ripeti la stessa seduta ma corri ogni frazione 20–30 secondi al km più piano.';
      } else {
        kind = 'walkUp'; W2 = step(W + 15); reps2 = Math.max(3, reps - 1);
        headline = 'L’hai segnata impegnativa. Tengo le frazioni di corsa uguali, aggiungo 15 secondi di cammino e tolgo una ripetizione: deve tornare a essere sostenibile.';
      }
      ifHard = 'Se anche così è dura, cammina di più quando serve: la prossima seduta resta uguale.';
      ifGreat = 'Se la chiudi facile, alla prossima torniamo a ' + pair(R, W) + '.';
    } else if (rd.score < 50) {
      kind = 'easy'; reps2 = Math.max(3, reps - 2); W2 = step(W + 15);
      headline = 'I dati dicono che potresti progredire, ma oggi la prontezza è bassa (' + rd.notes.join(', ') + '). Faccio una versione più leggera della tua seduta abituale: la progressione la rimandiamo alla prossima.';
      ifHard = 'Se è dura anche così, fermati prima: nessun problema.'; ifGreat = 'Se va bene, la prossima volta riprendiamo la progressione.';
    } else if (L.effort !== 'easy' || !L.clean) {
      if (p.streakLen <= 1) {
        kind = 'repeat'; repeatTimes = 2;
        headline = 'Ripeti la stessa seduta (' + cur + ') e tieni lo stesso ritmo. Il corpo deve ancora assorbirla: quando la segnerai “facile”, allora aumentiamo. Di solito servono 1–2 ripetizioni.';
      } else if (L.startFast || (L.fade !== null && L.fade > .05)) {
        kind = 'slowDown';
        headline = 'L’hai già ripetuta ' + p.streakLen + ' volte senza riuscire a sentirla facile. Credo che il problema sia il ritmo: stessa struttura, ma corri più piano. Il fiato migliora di più correndo lenti che correndo forte.';
      } else if (p.streakLen >= 3 && rd.score >= 65) {
        const g = progressIntervals(R, W, reps, p.lastChange, goal, main);
        if (g.kind === 'continuousTest') { kind = 'repeat'; repeatTimes = 1; headline = 'Sei quasi pronto per la corsa continua: ripeti la seduta un’ultima volta cercando di chiuderla facile.' }
        else { kind = g.kind; R2 = g.R; W2 = g.W; reps2 = g.reps; headline = 'L’hai fatta ' + p.streakLen + ' volte: anche se la senti ancora media, il corpo si è adattato. Provo un piccolo passo avanti, così la seduta resta stimolante.'; if (kind === 'runUp') R2 = step(R + 15) }
      } else {
        kind = 'repeat'; repeatTimes = 1;
        headline = 'Ripetila ancora una volta: ' + cur + '. Obiettivo: arrivare alla fine dicendo “ne avrei fatta un’altra”.';
      }
      ifHard = 'Se diventa dura, allunga una camminata: la segno e ne tengo conto.'; ifGreat = 'Se va facile, la prossima volta alzo il carico.';
    } else {
      // facile e pulita
      const canProgress = rd.score >= 65 && (p.cleanEasy >= 2 || (rd.score >= 80 && (p.stage === 1 || p.lastChange === 'walkDown' || p.lastChange === 'walkUp')));
      if (!canProgress && rd.score >= 65) {
        kind = 'repeat'; repeatTimes = 1;
        if (p.stage >= 2 && p.daysSinceFast > 14 && rd.score >= 75 && goal !== 'fitness') {
          kind = 'sprintTest'; sprint = true;
          headline = 'Ripeti la seduta (' + cur + ') per confermare che è facile, e già che ci sei proviamo una cosa nuova: negli ultimi 15 secondi dell’ultima frazione fai uno sprint di prova. Non al massimo: un’accelerazione decisa per sentire come risponde il corpo.';
        } else headline = 'È andata bene. Prima di aumentare voglio vederla facile una seconda volta: ripeti ' + cur + '. Due conferme di fila mi dicono che sei pronto davvero.';
      } else if (!canProgress) {
        kind = 'repeat'; repeatTimes = 1;
        headline = 'Saresti pronto ad aumentare, ma oggi i segnali (' + (rd.notes.join(', ') || 'prontezza media') + ') mi consigliano di tenere la stessa seduta: ' + cur + '.';
      } else {
        const g = progressIntervals(R, W, reps, p.lastChange, goal, main);
        if (g.kind === 'continuousTest') return continuousTestPlan(ctx, R, W, runPace);
        kind = g.kind; R2 = g.R; W2 = g.W; reps2 = g.reps;
        headline = {
          runUp: 'Sei pronto a correre di più: le frazioni di corsa passano da ' + clock(R) + ' a ' + clock(R2) + ', la camminata resta ' + clock(W2) + '.',
          walkDown: 'Sei pronto a recuperare meno: la corsa resta ' + clock(R2) + ', la camminata scende da ' + clock(W) + ' a ' + clock(W2) + '. Così il cuore impara a recuperare in movimento.',
          bothUp: 'Facciamo un salto di qualità: frazioni di corsa molto più lunghe (' + clock(R2) + ') e, per sostenerle, un po’ più di recupero (' + clock(W2) + '). Meno ripetizioni, ma ognuna vale di più.',
        }[kind];
      }
      ifHard = 'Se diventa dura, nella seconda metà torna allo schema di prima (' + pair(R, W) + ').'; ifGreat = 'Se la finisci facile, ripetila una volta e poi andiamo avanti.';
    }
    if (kind === 'moreReps') reps2 = reps + 1;
    if (L.group && L.effort === 'hard' && kind !== 'repeat') ctx.notes.push('Ho pesato meno l’uscita di gruppo: spesso il ritmo è più alto del tuo.');
    const pace = kind === 'slowDown' ? runPace + 25 : runPace;
    const session = intervalSession({ R: R2, W: W2, reps: reps2, runPace: pace, sprint });
    const leverWhy = {
      runUp: 'Con frazioni da ' + clock(R) + ' facili e pulite, allungare la corsa è la leva più naturale.',
      walkDown: 'Il rapporto camminata/corsa (' + Math.round(W / R * 100) + '%) è ancora alto: accorciare il recupero allena il fiato senza aumentare la durata della corsa.',
      bothUp: 'Le frazioni sono già lunghe e i recuperi corti: per arrivare alla corsa continua servono blocchi lunghi, con un recupero un po’ più ampio per sostenerli.',
      bothDown: 'Frazioni più corte e recuperi più brevi mantengono la stessa quantità di corsa riducendo la fatica di ogni tratto.',
      walkUp: 'Più recupero tra le frazioni ti permette di correrle tutte senza accorciarle.',
      stepBack: 'Tornare a un livello già superato consolida la base prima del prossimo aumento.',
      slowDown: 'Correre più lenti riduce la fatica molto più di quanto riduca il beneficio.',
      repeat: 'Ripetere la stessa seduta permette al corpo di adattarsi: è così che una seduta media diventa facile.',
      sprintTest: 'Uno sprint breve e controllato abitua il corpo a cambiare ritmo, senza aggiungere fatica significativa.',
      easy: 'Oggi il recupero vale più della progressione.'
    }[kind];
    if (leverWhy) r.push(leverWhy);
    const changed = R2 !== R || W2 !== W || reps2 !== reps;
    return {
      kind, session, title: (kind === 'repeat' ? 'Ripeti: ' : '') + scheme(R2, W2, reps2) + (sprint ? ' + sprint finale' : ''),
      headline, reasons: r, ifHard, ifGreat, repeatTimes, lever: changed ? { from: cur, to: scheme(R2, W2, reps2) } : null,
      watch: watchList(ctx, kind, pace), notes: ctx.notes, next: { R: R2, W: W2, reps: reps2, runPace }
    };
  }

  function continuousTestPlan(ctx, R, W, runPace) {
    const { p } = ctx;
    const t = continuousFromIntervals(R, runPace);
    const session = continuousSession({ sec: t.sec, runPace });
    ctx.reasons.push('Riesci a correre ' + clock(R) + ' di fila con soli ' + clock(W) + ' di recupero, segnando la seduta facile.', 'A questo livello la camminata non serve più per il fiato: serve solo per abitudine. È il momento di toglierla.');
    return {
      kind: 'continuousTest', session, title: 'Prova di corsa continua: ' + kmText(t.km) + ' km (circa ' + words(t.sec) + ')',
      headline: 'Secondo me sei pronto: elimina la camminata. Prova a correre ' + kmText(t.km) + ' km senza fermarti, a un ritmo così lento da sembrarti quasi troppo facile. È il tuo primo traguardo vero.',
      reasons: ctx.reasons, ifHard: 'Se a un certo punto devi camminare, fallo per un minuto e riparti: annota a che punto. Non è un fallimento, è un dato.', ifGreat: 'Se la chiudi bene, la ripetiamo una volta e poi allunghiamo di qualche minuto alla volta.',
      watch: ['Il ritmo deve essere più lento delle tue frazioni a intervalli: punta a ' + paceText(runPace + 20) + ' o più piano.', 'Respira con naso e bocca, spalle basse.', 'Se ti serve, avvia il GPS senza intervalli guidati: in questo caso non servono.'],
      lever: { from: scheme(R, W, p.ref.reps), to: kmText(t.km) + ' km continui' }, next: { continuousSec: t.sec, runPace }, notes: ctx.notes
    };
  }

  function calibratePlan(ctx) {
    const { p } = ctx; const L = p.last;
    const est = L.structure === 'mixed' ? 90 : 60;
    const session = intervalSession({ R: est * 2, W: 90, reps: 6, runPace: L.runPace || L.pace * .92 });
    return {
      kind: 'calibrate', session, title: 'Seduta di calibrazione: ' + scheme(est * 2, 90, 6),
      headline: 'Nelle ultime uscite non vedo quanto hai corso e quanto hai camminato (mancano i blocchi). Ti propongo una seduta a intervalli guidati: dopo averla registrata con il GPS saprò esattamente da dove partire.',
      reasons: ['Uscita più recente: ' + kmText(L.km) + ' km in ' + fmtTime(L.moving) + ' (passo medio ' + paceText(L.pace) + ').', L.structure === 'mixed' ? 'Il passo medio fa pensare a un’uscita con tratti camminati.' : 'Non ci sono fasi registrate.'],
      ifHard: 'Allunga le camminate quanto serve: il GPS le registra e io le leggo.', ifGreat: 'Se è facile, la prossima proposta salirà subito.',
      watch: ['Usa “Avvia con GPS” da qui: carico io la sequenza nei tuoi intervalli guidati.', 'Se registri a mano, inserisci i blocchi nella sezione “Blocchi” dell’attività.'], notes: []
    };
  }

  function continuousPlan(ctx) {
    const { p, rd, goal } = ctx;
    const L = p.ref.structure && /continuous/.test(p.ref.structure) ? p.ref : (p.recent.find(a => /continuous/.test(a.structure)) || p.last);
    const runPace = L.runPace || p.easyPace || 400;
    const sec = Math.max(600, L.main || L.moving);
    const runKm = sec / runPace;
    const r = ctx.reasons;
    if (L.structure === 'continuous-guess') { r.push('Nelle ultime uscite non ci sono fasi registrate: dal passo medio (' + paceText(L.pace) + ') presumo che tu abbia corso senza camminare. Se non è così, registra la prossima con il GPS e gli intervalli guidati.'); ctx.notes.push('Proposta basata su una stima: senza fasi registrate non so quanto hai camminato.') }
    r.push('Ultima corsa continua di riferimento (' + dayLabel(L.date) + '): ' + words(sec) + ' (≈ ' + kmText(runKm) + ' km) a ' + paceText(runPace) + ', segnata ' + effortWord(L.effort) + '.');
    if (p.streakLen > 1) r.push('Distanza simile ripetuta ' + p.streakLen + ' volte di fila, ' + p.cleanEasy + ' facili.');
    if (L.fade !== null && Math.abs(L.fade) > .04) r.push(L.fade > 0 ? 'Hai chiuso più lento di come sei partito (' + Math.round(L.fade * 100) + '%).' : 'Hai chiuso più veloce di come sei partito: ottima gestione.');
    if (p.paceTrend !== null && Math.abs(p.paceTrend) >= 3) r.push(p.paceTrend < 0 ? 'Il tuo passo di corsa sta migliorando di circa ' + Math.round(-p.paceTrend) + ' s/km a settimana.' : 'Il tuo passo è leggermente rallentato nelle ultime settimane (' + Math.round(p.paceTrend) + ' s/km a settimana): può essere stanchezza accumulata.');
    let kind, sec2 = sec, headline, ifHard, ifGreat, strides = 0, special = null, repeatTimes = 0;
    const capMin = goal === 'fitness' ? 45 : goal === '5k' ? 50 : goal === 'run30' ? 40 : 100;
    const qualityDue = p.daysSinceFast >= 7 && p.cleanEasy >= 2 && rd.score >= 75 && goal !== 'fitness' && (goal === 'faster' || goal === '5k' || goal === '10k' || p.stage >= 5 || p.freq >= 3) && !L.fasts.length;
    if (L.struggle || L.effort === 'hard') {
      if (L.startFast || (L.fade !== null && L.fade > .08)) { kind = 'slowDown'; headline = 'Stessa durata, ma più piano: ' + words(sec) + ' a ' + paceText(runPace + 25) + ' o più lento. L’ultima l’hai pagata nel finale, quindi il limite oggi è il ritmo, non la distanza.' }
      else { kind = 'easy'; sec2 = step(sec * .85); headline = 'L’ultima è stata impegnativa: accorcio del 15% (' + words(sec2) + ') e tieni un ritmo facile. Consolidare adesso ti permette di ripartire più forte.' }
      ifHard = 'Se è dura anche così, inserisci un minuto di camminata e riparti.'; ifGreat = 'Se va facile, la prossima torniamo a ' + words(sec) + '.';
    } else if (rd.score < 50) {
      kind = 'easy'; sec2 = step(sec * .75); headline = 'Oggi la prontezza è bassa (' + rd.notes.join(', ') + '): ' + words(sec2) + ' facili e basta. La progressione può aspettare un giorno.';
      ifHard = 'Se le gambe non girano, alterna corsa e cammino.'; ifGreat = 'Anche se ti senti bene, non allungare oggi.';
    } else if (L.effort !== 'easy' || !L.clean) {
      if (p.streakLen <= 1) { kind = 'repeat'; repeatTimes = 2; headline = 'Ripeti la stessa corsa: ' + words(sec) + ' (≈ ' + kmText(runKm) + ' km) allo stesso ritmo. Quando la segnerai facile, allungo.' }
      else if (p.streakLen >= 3 && rd.score >= 65) { kind = 'timeUp'; sec2 = step(sec + 120); headline = 'L’hai fatta ' + p.streakLen + ' volte: il corpo si è adattato anche se la senti media. Aggiungo solo 2 minuti.' }
      else { kind = 'repeat'; repeatTimes = 1; headline = 'Ancora una volta la stessa distanza, cercando un ritmo che ti lasci parlare. La progressione arriva quando la senti facile.' }
      ifHard = 'Se diventa dura, rallenta prima di fermarti.'; ifGreat = 'Se va facile, la prossima allungo.';
    } else if (rd.score < 65) {
      kind = 'repeat'; repeatTimes = 1; headline = 'Saresti pronto ad allungare, ma oggi tengo la stessa corsa (' + words(sec) + '): ' + (rd.notes.join(', ') || 'i segnali sono nella media') + '.';
      ifHard = 'Accorcia senza problemi.'; ifGreat = 'La prossima volta allungo.';
    } else if (qualityDue) {
      const qtype = p.stage === 4 ? 'strides' : p.stage === 5 ? (p.daysSinceFast < 21 ? 'fartlek' : 'strides') : (goal === 'faster' || goal === '10k' || goal === '5k' ? 'tempo' : 'progressive');
      kind = qtype;
      if (qtype === 'strides') { strides = 4; sec2 = step(sec * .9); headline = 'La base è solida: oggi corsa facile (' + words(sec2) + ') e alla fine 4 allunghi da 20 secondi. Sono il modo più sicuro per insegnare alle gambe a girare più veloci.' }
      if (qtype === 'fartlek') { special = fartlekSession({ sec, runPace }); headline = 'Proviamo un fartlek: dopo 10 minuti facili alterni 1 minuto vivace e 2 facili. Dà ritmo senza la fatica delle ripetute in pista.' }
      if (qtype === 'progressive') { special = progressiveSession({ sec, runPace }); headline = 'Corsa progressiva: i primi due terzi facili, l’ultimo terzo aumentando poco alla volta. Allena a chiudere forte senza stancarti troppo.' }
      if (qtype === 'tempo') { special = tempoSession({ runPace }); headline = 'Seduta di ritmo: 3 blocchi da 5 minuti a ritmo “comodamente impegnativo”, con 2 minuti facili tra uno e l’altro. È l’allenamento che più alza il tuo passo sui 5–10 km.' }
      r.push('Nelle ultime ' + (p.daysSinceFast === Infinity ? 'uscite' : p.daysSinceFast + ' giornate') + ' non hai fatto variazioni di ritmo e le ultime corse sono facili: è il momento giusto per uno stimolo diverso.');
      ifHard = 'Se le variazioni sono troppo dure, falle più brevi o salta le ultime.'; ifGreat = 'Non aggiungere ripetizioni: la qualità si dosa piano.';
    } else {
      // progressione
      const minutes = sec / 60;
      const longRun = p.freq >= 3 && L.km < 1.15 * median(p.recent.filter(a => /continuous/.test(a.structure)).map(a => a.km));
      if (minutes * 1.1 > capMin) { kind = 'repeat'; headline = 'Hai raggiunto la durata utile per il tuo obiettivo (' + capMin + ' min). Da qui manteniamo e lavoriamo su regolarità e ritmo.'; sec2 = Math.min(sec, capMin * 60) }
      else if (minutes < 30) { kind = 'timeUp'; sec2 = step(sec + clamp(sec * .1, 120, 300)); headline = 'Allunghiamo: ' + words(sec2) + ' di corsa continua, ' + words(sec2 - sec) + ' più dell’ultima. Stesso ritmo facile.' }
      else {
        kind = longRun ? 'long' : 'distanceUp';
        const addKm = Math.max(.5, runKm * (longRun ? .15 : .1));
        const km2 = kmRound(runKm + addKm); sec2 = step(km2 * runPace);
        headline = longRun ? 'Oggi il lungo della settimana: ' + kmText(km2) + ' km lenti. È la corsa che più costruisce resistenza.' : 'Passiamo a ' + kmText(km2) + ' km (+' + kmText(km2 - runKm) + ' km), stesso ritmo facile.';
        const crossing = [3, 4, 5, 8, 10, 15, 21.1].find(m => runKm < m && km2 >= m);
        if (crossing) headline += ' Sono i tuoi primi ' + kmText(crossing) + ' km di corsa continua!';
      }
      ifHard = 'Se nell’ultimo tratto diventa dura, rallenta: finire lenti vale più che fermarsi.'; ifGreat = 'Se la chiudi facile, la prossima la ripeti o allungo ancora, a seconda della settimana.';
    }
    const session = special || continuousSession({ sec: sec2, runPace: kind === 'slowDown' ? runPace + 25 : runPace, strides });
    const changed = Math.abs(sec2 - sec) > 30 || special || strides;
    return {
      kind, session, title: special ? LABEL[kind] + ' · ' + words(session.total) : (kind === 'repeat' ? 'Ripeti: ' : '') + words(sec2) + ' di corsa (≈ ' + kmText(sec2 / runPace) + ' km)' + (strides ? ' + 4 allunghi' : ''),
      headline, reasons: r, ifHard, ifGreat, repeatTimes, lever: changed ? { from: words(sec) + ' continui', to: special ? LABEL[kind] : words(sec2) + (strides ? ' + 4 allunghi' : '') } : null,
      watch: watchList(ctx, kind, runPace), notes: ctx.notes, next: { continuousSec: sec2, runPace }
    };
  }

  // ——— adattamenti ———
  function applyBudget(plan, ctx) {
    const budget = (ctx.settings.budget || 0) * 60;
    if (plan.custom || !budget || !plan.session || plan.session.total <= budget) return plan;
    const steps = plan.session.steps.map(s => ({ ...s }));
    const warm = steps.find(s => s.type === 'warm'), cool = steps.find(s => s.type === 'cool');
    if (warm) warm.sec = Math.min(warm.sec, 180); if (cool) cool.sec = Math.min(cool.sec, 120);
    let total = sum(steps.map(s => s.sec));
    // togli ripetizioni dal centro (coppie corsa+cammino) finché si sta nel tempo
    while (total > budget) {
      const i = steps.findIndex((s, j) => s.type === 'walk' && steps[j + 1]?.type === 'run' && j > 1);
      if (i > 0 && steps.filter(s => s.type === 'run').length > 2) { total -= steps[i].sec + steps[i + 1].sec; steps.splice(i, 2); continue }
      const run = steps.filter(s => s.type === 'run').sort((a, b) => b.sec - a.sec)[0];
      if (run && run.sec > 300) { const cut = Math.min(total - budget, run.sec - 300); run.sec = step(run.sec - cut); total = sum(steps.map(s => s.sec)); if (cut <= 0) break; continue }
      break;
    }
    const runPace = plan.next?.runPace || 420;
    plan.session = finish(steps, runPace);
    const runsLeft = steps.filter(s => s.type === 'run').length;
    if (plan.lever) plan.lever = { ...plan.lever, to: plan.title.replace(/^Ripeti: /, '').replace(/^(\d+) × /, () => runsLeft + ' × ') };
    plan.title = plan.title.replace(/^(Ripeti: )?\d+ × /, (m, rep) => (rep || '') + runsLeft + ' × ').replace(/\d+ minuti di corsa/, () => P_words(sum(steps.filter(s => s.type === 'run').map(s => s.sec))) + ' di corsa') + ' · in ' + ctx.settings.budget + ' min';
    plan.notes = [...(plan.notes || []), 'Ho adattato la seduta ai tuoi ' + ctx.settings.budget + ' minuti: riscaldamento e defaticamento più corti' + (plan.session.total > budget ? '. Non ci sta tutta: fai quello che riesci e chiudi camminando.' : ' e meno ripetizioni, stessa intensità.')];
    return plan;
  }
  // ——— richieste dell'atleta (dalla chat): una modifica per oggi, applicata solo se è prudente ———
  const WISH_LABEL = { insert: 'un blocco in più', part: 'una parte della seduta', more: 'correre di più', moreKm: 'fare più km', moreTime: 'correre più minuti', less: 'una seduta più corta', harder: 'una seduta più intensa', easier: 'una seduta più facile', lessWalk: 'camminare meno', moreWalk: 'più recupero camminando', longerRuns: 'frazioni di corsa più lunghe', fewerReps: 'meno ripetizioni', km: 'una distanza precisa', min: 'una durata precisa', runMin: 'più minuti di corsa' };
  const UP = ['more', 'moreKm', 'moreTime', 'harder', 'lessWalk', 'longerRuns'];
  function shapeOf(session) {
    const st = session.steps, warm = st[0]?.type === 'warm' ? st[0].sec : 0, cool = st.at(-1)?.type === 'cool' ? st.at(-1).sec : 0;
    if (st[1]?.type === 'run' && st[2]?.type === 'walk' && !st.some(s => /Allungo|Variazione|Ritmo veloce|Progressione/.test(s.label))) {
      const walks = st.filter(s => s.type === 'walk');
      return { type: 'intervals', R: st[1].sec, W: walks[0].sec, reps: walks.length + 1, sprint: st.some(s => s.type === 'fast'), warm, cool };
    }
    const runs = st.filter(s => s.type === 'run');
    if (!runs.length) return { type: 'none' };
    const main = runs.reduce((a, b) => b.sec > a.sec ? b : a);
    return { type: 'continuous', main, strides: st.filter(s => s.label === 'Allungo').length, quality: st.some(s => s.type === 'fast' && s.label !== 'Allungo'), warm, cool };
  }
  // tolleranza: un aumento piccolo va bene anche nei giorni prudenti (es. da 21 a 25 minuti in tutto)
  function smallUp(w, session) {
    if (w.type === 'min') return w.min * 60 - session.total <= Math.max(300, session.total * .25);
    if (w.type === 'runMin') return w.min * 60 - session.run <= Math.max(120, session.run * .25);
    return ['more', 'moreTime', 'moreKm', 'longerRuns'].includes(w.type); // sono già aumenti piccoli (+15% circa)
  }
  const shortWhy = no => no ? no.replace(/^oggi non aumento la corsa: /, '').split(/: |\. /)[0] : '';
  // perché oggi non aumento la corsa (null = si può)
  function upBlocked(plan, ctx) {
    const { p, rd } = ctx;
    if (['recovery', 'restart', 'comeback'].includes(plan.kind)) return 'oggi non aumento la corsa: ' + (plan.kind === 'recovery' ? 'è una seduta di scarico, il carico recente è già alto' : 'stai rientrando da una pausa e prima devo vedere come rispondi') + '. Se questa va bene, alla prossima ci penso.';
    if (['tired', 'sore'].includes(ctx.checkin.feeling)) return 'mi hai detto che oggi ' + (ctx.checkin.feeling === 'sore' ? 'hai i muscoli indolenziti' : 'sei stanco') + ': aumentare proprio oggi non ha senso. Riproponimelo quando ti senti bene.';
    if (rd.score < 50) return 'la prontezza di oggi è ' + rd.score + '/100' + (rd.notes.length ? ' (' + rd.notes.join(', ') + ')' : '') + ': aumentare adesso è il modo più rapido per stancarsi o farsi male. Tengo la seduta com’è.';
    if (p.consecutive >= 2 && p.daysSince <= 1) return 'hai corso ' + p.consecutive + ' giorni di fila: oggi aumentare non è prudente.';
    return null;
  }
  // un blocco in più dentro la seduta di adesso (es. 5′ a 12 km/h in mezzo alla corsa); con «take» il tempo
  // si toglie da riscaldamento e defaticamento, così la durata totale non cambia
  function insertBlock(plan, ctx, w, result, tm) {
    if (ctx.checkin.feeling === 'pain') return result(false, 'con un dolore oggi non aggiungo niente.');
    const steps = plan.session.steps.map(s => ({ ...s }));
    const isRun = s => s.type === 'run' || s.type === 'fast', runs = steps.filter(isRun);
    // il ritmo facile di riferimento: sul tapis roulant quello della tua corsetta in palestra
    const easy = (tm && Math.max(0, ...runs.filter(s => s.type === 'run').map(s => s.pace || 0))) || ctx.p.easyPace || ctx.p.ref?.runPace || 450;
    if (!runs.length) return result(false, 'in questa seduta non c’è corsa in cui inserirlo.');
    // «5 minuti di sprint» senza ritmo: uso il tuo ritmo veloce (quello registrato in palestra, altrimenti ~15% più svelto del facile)
    let chosen = false, b = w.block;
    if (!b.pace) {
      const refRuns = tm ? (ctx.settings.treadmillRef?.blocks || []).filter(x => x.kind !== 'walk' && x.pace) : [];
      const jog = refRuns.length ? Math.max(...refRuns.map(x => x.pace)) : easy, top = refRuns.length ? Math.min(...refRuns.map(x => x.pace)) : 0;
      b = { ...b, pace: top && top < jog * .88 ? top : Math.round(easy * .85 / 15) * 15 }; chosen = true;
    }
    const fast = b.pace < easy * .95;
    const nb = { type: fast ? 'fast' : 'run', sec: b.sec, pace: b.pace, km: b.sec / b.pace, label: (fast ? 'Veloce ' : 'Corsa ') + paceText(b.pace), note: (tm ? 'Imposta ' : 'Ritmo ') + speedText(b.pace) + ' (' + paceText(b.pace) + '). ' + (fast ? 'Il blocco che hai chiesto: sostenuto ma in controllo.' : 'Il blocco che hai chiesto.') };
    let i;
    if (w.where === 'start') i = steps.indexOf(runs[0]);
    else if (w.where === 'end') i = steps.indexOf(runs.at(-1)) + 1;
    else if (runs.length === 1 && runs[0].sec >= 240) {
      // una corsa sola: la divido in due e metto il blocco in mezzo
      const r = runs[0], half = Math.round(r.sec / 2 / 30) * 30, k = steps.indexOf(r);
      steps.splice(k, 1, { ...r, sec: half }, { ...r, sec: r.sec - half, note: r.note.replace(/[^.]*\.?$/, '') + 'Torna al ritmo di prima.' });
      i = k + 1;
    } else i = steps.indexOf(runs[Math.floor((runs.length - 1) / 2)]) + 1;
    steps.splice(i, 0, nb);
    let took = 0;
    if (w.take) {
      // tolgo il tempo da riscaldamento e defaticamento, lasciandone almeno 3′ e 2′
      let need = b.sec;
      for (const [type, min] of [['cool', 120], ['warm', 180]]) {
        const s = steps.find(x => x.type === type); if (!s || need <= 0) continue;
        const cut = Math.min(need * (type === 'cool' ? .5 : 1), s.sec - min); if (cut > 0) { s.sec -= Math.round(cut); need -= Math.round(cut); took += Math.round(cut) }
      }
      const s = steps.find(x => x.type === 'cool'); if (need > 0 && s && s.sec - need >= 120) { s.sec -= need; took += need; need = 0 }
    }
    const oldTotal = plan.session.total;
    if (tm) tmRebuild(plan, steps);
    else { steps.forEach(s => { s.sec = Math.round(s.sec); s.km = s.pace ? s.sec / s.pace : s.km }); plan.session = { ...finish(steps, plan.next?.runPace || easy), steps }; plan.title += ' + ' + words(b.sec) + ' a ' + paceText(b.pace) }
    const total = plan.session.total, no = upBlocked(plan, ctx);
    const text = 'aggiungo ' + words(b.sec) + (chosen ? ' al tuo ritmo veloce, ' : ' a ') + paceText(b.pace) + ' (' + speedText(b.pace) + ') ' + { start: 'all’inizio della corsa', end: 'alla fine della corsa', middle: 'in mezzo alla corsa' }[w.where || 'middle'] + '. ' + (w.take ? (took >= b.sec - 30 ? 'Il tempo l’ho tolto da riscaldamento e defaticamento: la durata resta di ' + Math.round(total / 60) + ' minuti.' : 'Ho tolto ' + words(took) + ' da riscaldamento e defaticamento (di più non si può: servono almeno 3′ e 2′), quindi la seduta passa da ' + Math.round(oldTotal / 60) + ' a ' + Math.round(total / 60) + ' minuti.') : 'La seduta passa da ' + Math.round(oldTotal / 60) + ' a ' + Math.round(total / 60) + ' minuti.') + (fast && b.pace < easy * .85 ? ' È un ritmo impegnativo per te (il tuo facile è ' + paceText(easy) + '): se a metà è troppo, scendi di 0,5–1 km/h.' : '');
    plan.custom = plan.custom || false;
    result(true, text);
    if (no && fast) plan.wishResult.caution = shortWhy(no);
    return plan;
  }
  // cambia una parte sola della seduta (riscaldamento, defaticamento o la corsa) e lascia il resto com'è.
  // w.parts: [{ part: 'warm'|'cool'|'run', min } oppure { part, delta }] in minuti
  const PART_NAME = { warm: 'riscaldamento', cool: 'defaticamento', run: 'corsa' };
  function partEdit(plan, ctx, w, result, tm) {
    const steps = plan.session.steps.map(s => ({ ...s })), isRun = s => s.type === 'run' || s.type === 'fast';
    const oldTotal = plan.session.total, oldRun = plan.session.run, said = [];
    let limited = false, no = null, caution = '';
    for (const q of w.parts || []) {
      if (q.part === 'run') {
        const runs = steps.filter(isRun); if (!runs.length) { said.push('in questa seduta non c’è corsa da cambiare'); continue }
        const now = runs.reduce((a, s) => a + s.sec, 0), want = Math.max(60, Math.round(q.min != null ? q.min * 60 : now + q.delta * 60));
        let use = want;
        if (want > now) {
          const small = smallUp({ type: 'runMin', min: want / 60 }, plan.session);
          no = w.force || small ? null : upBlocked(plan, ctx);
          if (!w.force && small) caution = shortWhy(upBlocked(plan, ctx));
          if (no) { use = Math.min(want, step(Math.max(now * 1.2, now + 120))); limited = use < want }
          if (ctx.checkin.feeling === 'pain') { use = now; limited = false; said.push('con un dolore oggi la corsa non la allungo'); continue }
        }
        const f = use / now; runs.forEach(s => { s.sec = Math.max(60, Math.round(s.sec * f / 30) * 30) });
        const got = steps.filter(isRun).reduce((a, s) => a + s.sec, 0);
        said.push('corsa da ' + words(now) + ' a ' + words(got) + (runs.length > 1 ? ' (tutti i blocchi di corsa in proporzione)' : '') + (limited ? ': oltre non vado, perché ' + shortWhy(no) : ''));
        continue;
      }
      let s = steps.find(x => x.type === q.part);
      const now = s ? s.sec : 0, want = clamp(Math.round(q.min != null ? q.min * 60 : now + q.delta * 60), 0, 1800);
      if (want === now) { said.push(PART_NAME[q.part] + ' già di ' + words(now)); continue }
      if (!want) { if (s) steps.splice(steps.indexOf(s), 1); said.push(PART_NAME[q.part] + ' tolto' + (q.part === 'warm' ? ' (sconsigliato: parti almeno con qualche minuto di camminata)' : '')); continue }
      if (!s) {
        const pace = tm ? 600 : WALK_PACE;
        s = { type: q.part, sec: want, pace, km: want / pace, label: (q.part === 'warm' ? 'Riscaldamento ' : 'Defaticamento ') + paceText(pace), note: (tm ? 'Imposta ' + speedText(pace) + ' (' + paceText(pace) + '). ' : '') + (q.part === 'warm' ? 'Camminata svelta.' : 'Camminata, lascia scendere il respiro.') };
        if (q.part === 'warm') steps.unshift(s); else steps.push(s);
      } else s.sec = want;
      said.push(PART_NAME[q.part] + ' da ' + words(now) + ' a ' + words(want) + (q.part === 'warm' && want < 180 ? ' (meno di 3 minuti è poco: parti piano i primi minuti di corsa)' : ''));
    }
    if (tm) tmRebuild(plan, steps);
    else { const easy = plan.next?.runPace || ctx.p.easyPace || 450; steps.forEach(s => { s.sec = Math.round(s.sec); s.km = s.pace ? s.sec / s.pace : s.km }); plan.session = { ...finish(steps, easy), steps } }
    const total = plan.session.total;
    let text = said.join('; ') + '. Il resto resta com’era' + (total !== oldTotal ? ': la seduta passa da ' + Math.round(oldTotal / 60) + ' a ' + Math.round(total / 60) + ' minuti.' : '.');
    result(true, text);
    if (limited) plan.wishResult.canForce = true;
    if (caution) plan.wishResult.caution = caution;
    return plan;
  }
  function applyWish(plan, ctx) {
    const w = ctx.checkin.wish;
    if (!w || !w.type) return plan;
    const { p, rd } = ctx, label = WISH_LABEL[w.type] || 'una modifica';
    const result = (applied, text) => { plan.wishResult = { applied, text, label }; plan.notes = [...(plan.notes || []), (applied ? 'Su tua richiesta: ' : 'Hai chiesto ' + label + ': ') + text]; return plan };
    if (w.type === 'custom') return ctx.checkin.feeling === 'pain' ? result(false, 'con un dolore oggi non corro, nemmeno una seduta su misura. Quando passa, riscrivimela e la imposto.') : customSession(plan, ctx, w.blocks, result);
    if (!plan.session || plan.kind === 'rest') return result(false, 'oggi la proposta è il riposo, quindi non la modifico. Ne riparliamo alla prossima uscita.');
    if (w.type === 'insert' || w.type === 'part') {
      if (w.base) plan = applyWish(plan, { ...ctx, checkin: { ...ctx.checkin, wish: w.base } });
      if (!plan.session || plan.kind === 'rest') return result(false, 'oggi la proposta è il riposo, quindi non la modifico.');
      return w.type === 'insert' ? insertBlock(plan, ctx, w, result, false) : partEdit(plan, ctx, w, result, false);
    }
    const session = plan.session, sh = shapeOf(session), runPace = plan.next?.runPace || p.ref?.runPace || p.easyPace || 420;
    const oldRun = session.run, oldKm = session.km, oldTitle = plan.title;
    const asksUp = UP.includes(w.type) || (w.type === 'km' && w.km > oldKm + .05) || (w.type === 'min' && w.min * 60 > session.total + 30) || (w.type === 'runMin' && w.min * 60 > session.run + 30);
    if (w.type === 'runMin' && w.min * 60 <= session.run + 30) return result(false, 'la seduta di oggi ha già ' + Math.round(session.run / 60) + ' minuti di corsa, quindi sei già oltre i ' + w.min + ' che chiedi. Se vuoi ancora di più dimmi «più minuti».');
    // bloccato solo per prudenza: l'atleta può decidere di aumentare comunque (wish.force)
    const caution = asksUp && !w.force && smallUp(w, session) ? shortWhy(upBlocked(plan, ctx)) : '';
    if (asksUp && !w.force && !smallUp(w, session)) { const no = upBlocked(plan, ctx); if (no) { result(false, no); plan.wishResult.canForce = true; return plan } }
    const kmOf = (sec, pace = runPace) => sec / pace;
    let steps = null, title = oldTitle, text = '';
    if (sh.type === 'intervals') {
      let { R, W, reps, sprint } = sh;
      const runTotal = R * reps, perRepKm = kmOf(R) + W / WALK_PACE, baseKm = (sh.warm + sh.cool) / (WALK_PACE * 1.05);
      switch (w.type) {
        case 'more': case 'moreTime': case 'moreKm':
          if (reps < 10 && (reps + 1) / reps <= 1.25) { reps++; text = 'aggiungo una ripetizione: ' + reps + ' invece di ' + (reps - 1) + '. Stessa intensità, ' + words(R) + ' di corsa in più.' }
          else { R = R + (R < 120 ? 15 : 30); text = 'allungo ogni frazione di corsa a ' + clock(R) + ' (+' + (R < 135 ? 15 : 30) + ' s), senza cambiare il resto.' }
          break;
        case 'longerRuns': { const R2 = R + (R < 120 ? 30 : 60), reps2 = Math.max(3, Math.round(runTotal * 1.05 / R2)); text = 'frazioni più lunghe (' + clock(R) + ' → ' + clock(R2) + ') e meno ripetizioni (' + reps + ' → ' + reps2 + '): la corsa totale resta quasi uguale, ma impari a tenere il ritmo più a lungo.'; R = R2; reps = reps2; break }
        case 'lessWalk': { if (W <= 30) return result(false, 'la camminata è già di 30 secondi: il passo successivo è la prova di corsa continua, che ti proporrò appena segni facili le prossime uscite.'); const W2 = Math.max(30, W - (W > 90 ? 30 : 15)); text = 'camminata più corta: ' + clock(W) + ' → ' + clock(W2) + '. Se a metà seduta il respiro non torna tranquillo durante la camminata, ripristinala.'; W = W2; break }
        case 'moreWalk': { const W2 = W + 30; text = 'camminata più lunga: ' + clock(W) + ' → ' + clock(W2) + '. Recuperare meglio ti fa correre meglio le frazioni.'; W = W2; break }
        case 'harder': if (p.stage < 2) return result(false, 'finché le frazioni di corsa sono sotto i 2–3 minuti la velocità non serve: prima costruiamo il fiato. Te lo proporrò io quando sarà il momento.'); if (sprint) return result(false, 'la seduta ha già uno sprint finale: più intensità di così oggi non serve.'); sprint = true; text = 'l’ultima frazione finisce con 15 secondi di accelerazione progressiva. Veloce ma rilassato, non al massimo.'; break;
        case 'easier': sprint = false; W = W + 30; reps = Math.max(3, reps - 1); text = 'una ripetizione in meno e 30 secondi di camminata in più (' + clock(W) + '). Corri piano, devi poter parlare.'; break;
        case 'less': case 'fewerReps': { const reps2 = Math.max(3, Math.round(reps * .75)); if (reps2 === reps) return result(false, 'la seduta è già al minimo utile (' + reps + ' ripetizioni). Se hai poco tempo dimmi quanti minuti hai.'); text = 'ripetizioni da ' + reps + ' a ' + reps2 + ', stessa struttura.'; reps = reps2; break }
        case 'km': { const reps2 = clamp(Math.round((w.km - baseKm) / perRepKm), 3, sh.reps + 2); const capped = baseKm + reps2 * perRepKm < w.km - .2; text = 'per avvicinarti a ' + kmText(w.km) + ' km faccio ' + reps2 + ' ripetizioni (circa ' + kmText(baseKm + reps2 * perRepKm) + ' km in tutto, camminate comprese).' + (capped ? ' Di più oggi non è prudente: aumento al massimo di due ripetizioni per volta.' : ''); reps = reps2; break }
        case 'runMin': {
          // prima allungo un po' ogni frazione (fino a +25%), poi aggiungo ripetizioni (al massimo 2 in più)
          const want = w.min * 60, R2 = Math.ceil(want / reps / 15) * 15;
          if (R2 <= R * 1.25) { text = 'frazioni da ' + clock(R) + ' a ' + clock(R2) + ': in tutto ' + clock(R2 * reps) + ' di corsa.'; R = R2 }
          else { const reps2 = Math.min(sh.reps + 2, Math.ceil(want / R)); text = reps2 * R >= want ? 'passo a ' + reps2 + ' ripetizioni: ' + clock(R * reps2) + ' di corsa in tutto.' : 'arrivo a ' + reps2 + ' ripetizioni (' + clock(R * reps2) + ' di corsa): più di due ripetizioni in più in un colpo solo non è prudente. Ci arriviamo nelle prossime uscite.'; reps = reps2 }
          break;
        }
        case 'min': { const reps2 = clamp(Math.round((w.min * 60 - sh.warm - sh.cool + W) / (R + W)), 3, sh.reps + 2); text = 'per stare in circa ' + w.min + ' minuti faccio ' + reps2 + ' ripetizioni.'; reps = reps2; break }
        default: return plan;
      }
      plan.session = intervalSession({ R, W, reps, sprint, runPace, warm: sh.warm, cool: sh.cool });
      if (w.type === 'moreKm') text += ' In tutto circa ' + kmText(oldKm) + ' → ' + kmText(plan.session.km) + ' km, camminate comprese.';
      title = scheme(R, W, reps);
      plan.next = { ...(plan.next || {}), R, W, reps, runPace };
    } else if (sh.type === 'continuous') {
      steps = session.steps.map(s => ({ ...s }));
      const main = steps[session.steps.indexOf(sh.main)], oldMain = main.sec, mainKm = kmOf(oldMain);
      const cap = Math.max(oldMain * 1.2, (p.cont || 0) * 1.15);
      switch (w.type) {
        case 'more': case 'moreTime': case 'longerRuns': main.sec = Math.min(cap, step(oldMain + Math.max(120, oldMain * .1))); text = 'corsa principale da ' + words(oldMain) + ' a ' + words(main.sec) + ', stesso ritmo facile.'; break;
        case 'moreKm': { const k = Math.min(Math.floor(kmOf(cap) * 2) / 2, kmRound(mainKm + Math.max(.5, mainKm * .1))); main.sec = Math.round(k * runPace / 60) * 60; text = 'corsa principale da circa ' + kmText(kmRound(mainKm)) + ' a ' + kmText(k) + ' km (circa ' + words(step(main.sec)) + ' al tuo ritmo facile).'; break }
        case 'km': { const want = w.km; const k = Math.min(Math.floor(kmOf(cap) * 2) / 2, Math.max(1, want)); main.sec = Math.round(k * runPace / 60) * 60; text = (k < want - .05 ? 'oggi arrivo a ' + kmText(k) + ' km di corsa invece di ' + kmText(want) + ': più del 15–20% oltre la tua corsa più lunga recente aumenta il rischio di sovraccarico. Ci arriviamo in qualche uscita.' : 'corsa principale di ' + kmText(k) + ' km (circa ' + words(step(main.sec)) + ' al tuo ritmo facile).'); break }
        case 'runMin': { const want = w.min * 60 - (session.run - oldMain); main.sec = step(Math.min(cap, Math.max(oldMain, want))); text = main.sec >= want ? 'corsa principale di ' + words(main.sec) + '.' : 'arrivo a ' + words(main.sec) + ' di corsa: più del 15–20% oltre la tua corsa più lunga recente non è prudente. Ci arriviamo in qualche uscita.'; break }
        case 'min': { const sec = Math.min(cap, Math.max(600, w.min * 60 - sh.warm - sh.cool)); main.sec = step(sec); text = 'corsa principale di ' + words(main.sec) + ', con riscaldamento e defaticamento sei sui ' + Math.round((session.total - oldMain + main.sec) / 60) + ' minuti.'; break }
        case 'less': case 'fewerReps': main.sec = step(Math.max(600, oldMain * .75)); text = 'corsa principale da ' + words(oldMain) + ' a ' + words(main.sec) + '.'; break;
        case 'harder':
          if (sh.quality || sh.strides) return result(false, 'la seduta contiene già una parte veloce: oggi basta così.');
          if (p.stage < 4) return result(false, 'prima consolidiamo la corsa continua.');
          steps.splice(steps.indexOf(main) + 1, 0, ...Array.from({ length: 4 }, () => [{ type: 'fast', sec: 20, label: 'Allungo', note: 'Accelera gradualmente per 20 secondi, falcata sciolta.' }, { type: 'walk', sec: 60, label: 'Camminata', note: '' }]).flat());
          text = 'dopo la corsa facile aggiungo 4 allunghi da 20 secondi: velocità senza fatica in più.'; break;
        case 'easier': steps = steps.filter(s => !(s.label === 'Allungo') && !(s.type === 'walk' && s.note === '')).map(s => s.type === 'fast' ? { ...s, type: 'run', label: 'Corsa', note: 'Ritmo facile.' } : s); main.sec = step(oldMain * .9); text = 'tolgo le parti veloci e accorcio un po’: tutta a ritmo da conversazione.'; break;
        case 'lessWalk': return result(false, 'la seduta è già tutta di corsa, senza camminate. Se vuoi più corsa chiedimi «più minuti» o «più km».');
        case 'moreWalk': { const half = step(oldMain / 2); steps.splice(steps.indexOf(main), 1, { ...main, sec: half }, { type: 'walk', sec: 60, label: 'Camminata', note: 'Un minuto per far scendere il respiro.' }, { ...main, sec: half, note: 'Riparti piano.' }); text = 'divido la corsa in due parti da ' + words(half) + ' con un minuto di camminata in mezzo.'; break }
        default: return plan;
      }
      const grew = (main.sec - oldMain) / oldMain;
      if (UP.includes(w.type) && main.sec <= oldMain && w.type !== 'harder') return result(false, 'sei già al massimo che ritengo prudente per oggi (' + words(oldMain) + ' di corsa).');
      plan.session = finish(steps, runPace, sh.quality ? .9 : .85);
      if (grew) title = title.includes(words(oldMain)) ? title.replace(words(oldMain), words(main.sec)) : title + ' · ' + (grew > 0 ? 'più lunga' : 'più corta');
      title = title.replace(/ \(≈ [\d,.]+ km\)/, () => ' (≈ ' + kmText(kmRound(kmOf(main.sec))) + ' km)');
      if (w.type === 'harder' && !title.includes('allunghi')) title += ' + 4 allunghi';
      if (w.type === 'easier') title = words(main.sec) + ' di corsa facile';
      if (w.type === 'moreWalk') title += ' · in due parti';
    } else return result(false, 'questa seduta non si presta a quella modifica.');
    if (title !== oldTitle) { plan.lever = { from: oldTitle, to: title }; plan.title = title }
    plan.reasons = [...(plan.reasons || []), 'Hai chiesto ' + label + ': ' + text];
    if (asksUp) plan.ifHard = 'Se la parte in più diventa dura, fermati alla durata originale: la richiesta di oggi non è un obbligo.';
    result(true, text + (plan.session.run !== oldRun ? ' Corsa totale: ' + fmtTime(oldRun) + ' → ' + fmtTime(plan.session.run) + '.' : ''));
    if (caution) plan.wishResult.caution = caution;
    return plan;
  }
  // seduta scritta dall'atleta: blocchi con durata e ritmo (es. 5 min a 8:00/km, 10 min a 12:00/km)
  const speedOf = pace => Math.round(36000 / pace) / 10;
  const speedText = pace => speedOf(pace).toLocaleString('it-IT') + ' km/h';
  function customSession(plan, ctx, blocks, result) {
    const { p } = ctx, easy = p.easyPace || p.ref?.runPace || 450, tm = ctx.settings.terrain === 'treadmill';
    const steps = blocks.map(b => {
      const walk = b.pace >= 600, fast = !walk && b.pace < easy * .9;
      return { type: walk ? 'walk' : fast ? 'fast' : 'run', sec: b.sec, pace: b.pace, km: b.sec / b.pace, label: (walk ? 'Camminata' : fast ? 'Corsa veloce' : 'Corsa') + ' ' + speedText(b.pace), note: (tm ? 'Imposta ' + speedText(b.pace) : 'Ritmo') + ' · ' + paceText(b.pace) };
    });
    const total = sum(steps.map(s => s.sec)), km = sum(steps.map(s => s.km)), runSteps = steps.filter(s => s.type !== 'walk');
    plan.session = { steps, total, km, run: sum(runSteps.map(s => s.sec)), live: steps.map(s => ({ name: s.label, seconds: Math.round(s.sec) })), custom: true };
    plan.custom = true; plan.lever = null; plan.label = 'Seduta su misura';
    const oldTitle = plan.title;
    plan.title = 'La tua seduta: ' + steps.map(s => words(s.sec).replace(' minuti', '′').replace(' minuto', '′') + ' a ' + paceText(s.pace)).join(' · ');
    // il parere del coach: cosa va bene e cosa tenere d'occhio
    const warn = [], longest = Math.max(0, ...runSteps.map(s => s.sec)), usual = p.stage <= 3 ? (p.ref?.R || 60) : (p.cont || p.ref?.main || 600);
    const slowest = runSteps.find(s => s.sec === longest)?.pace || easy;
    if (runSteps.length && longest > usual * (slowest > easy * 1.1 ? 2.5 : 1.5)) warn.push('il tratto di corsa più lungo (' + words(longest) + ') è molto più lungo di quelli che fai di solito (' + words(usual) + '): se a metà diventa duro, rallenta o cammina un minuto e riparti');
    const quick = runSteps.reduce((a, s) => s.pace < a ? s.pace : a, Infinity);
    if (quick < easy * .95) warn.push(paceText(quick) + ' è più veloce del tuo ritmo facile (' + paceText(easy) + '): sarà impegnativo');
    else if (runSteps.length) warn.push(paceText(quick) + ' è un ritmo facile per te (il tuo solito è ' + paceText(easy) + '): bene per costruire resistenza');
    if (plan.session.run > (p.ref?.main || p.ref?.moving || 1200) * 1.4) warn.push('in tutto corri più del solito: tienila facile');
    if (steps[0] && steps[0].type !== 'walk') warn.push('ti consiglio di camminare 3–5 minuti prima di partire');
    if (['tired', 'sore'].includes(ctx.checkin.feeling)) warn.push('oggi hai detto di essere ' + (ctx.checkin.feeling === 'sore' ? 'indolenzito' : 'stanco') + ': va bene muoversi, ma se pesa accorciala');
    plan.reasons = ['Questa seduta l’hai scritta tu: la imposto così com’è. Al posto di «' + oldTitle + '».', ...warn.map(w => w[0].toUpperCase() + w.slice(1) + '.')];
    plan.ifHard = 'Se diventa dura, rallenta di 0,5 km/h o cammina: conta finirla con il respiro in controllo.';
    plan.ifGreat = 'Se va facile, dimmelo dopo averla registrata: la prossima proposta parte da qui.';
    if (tm) plan.notes = [...(plan.notes || []), 'Sul tapis roulant tieni la pendenza all’1% e cambia velocità con calma, senza salti bruschi.'];
    return result(true, 'imposto ' + steps.length + ' blocchi, ' + words(total) + ' in tutto (circa ' + kmText(km) + ' km). ' + (warn.length ? 'Il mio parere: ' + warn.join('; ') + '.' : 'Mi sembra ben calibrata per il tuo livello.'));
  }
  // tapis roulant: pochi blocchi lunghi con il ritmo da impostare, invece di cambiare velocità ogni minuto.
  // Più strutture possibili (blocchi uguali, "panino", piramide, progressiva, recupero di corsa lenta):
  // il coach sceglie tra quelle adatte al livello e le alterna nei giorni; «un'altra proposta» passa alla successiva.
  const TM_NAMES = { steady: 'blocchi uguali', sandwich: 'due blocchi con una camminata lunga in mezzo', pyramid: 'piramide', progressive: 'progressiva', jog: 'recupero di corsa lenta' };
  function treadmillBlocks(plan, ctx) {
    const { p, rd } = ctx, sh = shapeOf(plan.session);
    if (plan.kind === 'rest') return false;
    const easy = plan.next?.runPace || p.ref?.runPace || p.easyPace || 450;
    const r15 = x => Math.round(x / 15) * 15, r30 = x => Math.round(x / 30) * 30, walkPace = 720;
    const blk = (type, sec, pace, label, note) => ({ type, sec, pace, km: sec / pace, label: label + ' ' + paceText(pace), note: 'Imposta ' + speedText(pace) + ' (' + paceText(pace) + '). ' + note });
    const short = sec => sec % 60 ? clock(sec) : sec / 60 + '′';
    const slowFor = (block, R) => Math.min(570, r30(easy * clamp(1 + .08 * Math.log2(Math.max(1, block / R)), 1.05, 1.25)));
    const walkB = sec => blk('walk', sec, walkPace, 'Camminata', 'Recupero a passo svelto: il respiro deve tornare calmo.');
    let core, why, variant = 'steady', options = [];
    if (sh.type === 'intervals') {
      const R = sh.R, totalRun = R * sh.reps, cap = Math.min(900, Math.max(R * 2.5, (p.cont || 0) * 1.2));
      const totalWalk = sh.W * (sh.reps - 1);
      const builders = {
        steady() {
          const n = clamp(Math.ceil(totalRun / cap), 2, 4); if (n >= sh.reps) return null;
          const block = step(totalRun / n), pace = slowFor(block, R), walk = step(clamp(totalWalk / Math.max(1, n - 1) * 1.5, 180, 600)), out = [];
          for (let i = 0; i < n; i++) { out.push(blk('run', block, pace, 'Corsa', i ? 'Stesso ritmo, respiro regolare.' : 'Parti tranquillo: deve sembrarti facile.')); if (i < n - 1) out.push(walkB(walk)) }
          return { out, why: n + ' blocchi uguali da ' + words(block) + ' a ' + paceText(pace) + ' con ' + words(walk) + ' di camminata' };
        },
        sandwich() {
          const block = step(Math.min(cap, totalRun / 2)); if (block * 2 < totalRun * .7 || block <= R) return null;
          const pace = slowFor(block, R), walk = step(clamp(block * 1.5, 300, 600));
          return { out: [blk('run', block, pace, 'Corsa', 'Parti tranquillo.'), walkB(walk), blk('run', block, pace, 'Corsa', 'Stesso ritmo del primo blocco.')], why: 'due blocchi da ' + words(block) + ' a ' + paceText(pace) + ' con una camminata lunga (' + words(walk) + ') in mezzo per recuperare del tutto' };
        },
        pyramid() {
          const u = Math.max(60, Math.min(Math.round(totalRun / 4 / 60), Math.floor(cap / 2 / 60)) * 60); if (u * 4 < totalRun * .7) return null;
          const pace = slowFor(2 * u, R), walk = 180;
          return { out: [blk('run', u, pace, 'Corsa', 'Si parte con il blocco corto.'), walkB(walk), blk('run', 2 * u, pace, 'Corsa', 'Il blocco più lungo: ritmo costante.'), walkB(walk), blk('run', u, pace, 'Corsa', 'Ultimo blocco corto, chiudi in controllo.')], why: 'una piramide (' + u / 60 + '-' + 2 * u / 60 + '-' + u / 60 + ' minuti di corsa): il blocco più lungo è in mezzo, quando sei già caldo' };
        },
        progressive() {
          if (p.stage < 2 || rd.score < 60) return null;
          const n = 3, block = step(Math.min(cap, totalRun / n)); if (block <= R) return null;
          const base = slowFor(block, R), walk = step(clamp(totalWalk / 2 * 1.5, 180, 300)), out = [];
          [base + 15, base, base - 15].map(r15).forEach((pace, i) => { out.push(blk('run', block, pace, 'Corsa', ['Primo blocco più lento del solito.', 'Un poco più veloce.', 'Il più veloce, ma sempre in controllo.'][i])); if (i < n - 1) out.push(walkB(walk)) });
          return { out, why: 'una progressiva: tre blocchi da ' + words(block) + ', ognuno 15 secondi al km più veloce del precedente' };
        },
        jog() {
          if (p.stage < 3 || rd.score < 60 || R < 180) return null;
          const n = clamp(Math.ceil(totalRun / cap), 2, 4), block = step(totalRun / n), pace = slowFor(block, R), jog = Math.min(600, r30(easy * 1.3)), rec = 180, out = [];
          for (let i = 0; i < n; i++) { out.push(blk('run', block, pace, 'Corsa', 'Ritmo facile.')); if (i < n - 1) out.push(blk('run', rec, jog, 'Corsa lentissima', 'Recupero senza camminare: quasi un passo, ma sempre di corsa.')) }
          return { out, why: n + ' blocchi da ' + words(block) + ' a ' + paceText(pace) + ' con recuperi di 3 minuti di corsa lentissima (' + paceText(jog) + ') invece della camminata: un passo verso la corsa continua' };
        }
      };
      options = Object.keys(builders).map(k => [k, builders[k]()]).filter(([, v]) => v);
      if (!options.length) return false;
    } else if (sh.type === 'continuous' && !sh.quality && !sh.strides) {
      const main = sh.main.sec, pace = r30(easy);
      options = [['steady', { out: [blk('run', main, pace, 'Corsa', 'Ritmo da conversazione.')], why: words(main) + ' a ritmo costante' }]];
      if (main >= 1200) options.push(['progressive', { out: [blk('run', step(main * .4), r15(pace + 15), 'Corsa', 'Parti più piano.'), blk('run', step(main * .35), pace, 'Corsa', 'Ritmo facile.'), blk('run', step(main * .25), r15(pace - 15), 'Corsa', 'Chiudi un po’ più svelto, in controllo.')], why: 'una progressiva in tre parti, ognuna 15 secondi al km più veloce' }]);
      if (main >= 1500 && p.stage >= 5 && rd.score >= 60) options.push(['pyramid', { out: [blk('run', step(main * .3), pace, 'Corsa', 'Facile.'), blk('fast', 120, r15(pace - 45), 'Più svelto', 'Due minuti brillanti.'), blk('run', step(main * .3), pace, 'Corsa', 'Torna facile.'), blk('fast', 120, r15(pace - 45), 'Più svelto', 'Ancora due minuti.'), blk('run', step(main * .4 - 240), pace, 'Corsa', 'Facile fino alla fine.')], why: 'una corsa facile con due cambi di ritmo da 2 minuti' }]);
    } else return false;
    // scelta: varia con il giorno, «un'altra proposta» passa alla successiva
    const dayN = Math.floor(Date.parse(dayKey(new Date()) + 'T12:00:00') / 864e5);
    const pick = options[(dayN + (ctx.settings.variant || 0)) % options.length];
    variant = pick[0]; core = pick[1].out;
    why = 'Sul tapis roulant cambiare velocità ogni pochi minuti è scomodo: oggi ti propongo ' + pick[1].why + '.' + (sh.type === 'intervals' ? ' La corsa è un po’ più lenta del tuo solito ' + paceText(easy) + ', così reggi blocchi più lunghi; il lavoro totale è simile a «' + plan.title + '».' : '') + (options.length > 1 ? ' Se preferisci un’altra struttura, chiedimi «un’altra proposta».' : '');
    const steps = [blk('warm', sh.warm || 300, walkPace, 'Riscaldamento', 'Pendenza 1%.'), ...core, blk('cool', sh.cool || 240, walkPace, 'Defaticamento', 'Lascia scendere il respiro.')];
    const old = plan.title, runSteps = steps.filter(s => s.type === 'run' || s.type === 'fast');
    plan.session = { steps, total: sum(steps.map(s => s.sec)), km: sum(steps.map(s => s.km)), run: sum(runSteps.map(s => s.sec)), live: steps.map(s => ({ name: s.label, seconds: Math.round(s.sec) })), custom: true };
    plan.title = 'Tapis roulant: ' + core.map(s => short(s.sec) + ' a ' + paceText(s.pace) + ' (' + speedText(s.pace) + ')').join(' · ');
    plan.treadmillVariant = { name: TM_NAMES[variant] || variant, count: options.length };
    if (sh.type === 'intervals') plan.lever = { from: old, to: plan.title };
    plan.reasons = [...(plan.reasons || []), why];
    plan.notes = [...(plan.notes || []), why + ' Pendenza all’1%: compensa l’assenza di vento.'];
    return true;
  }
  // tapis roulant con una seduta di riferimento raccontata dall'atleta: le proposte usano i suoi ritmi
  // (camminata, corsetta, ritmo veloce) e aggiungono poca corsa rispetto all'ultima volta.
  function treadmillFromRef(plan, ctx) {
    const { rd } = ctx, ref = ctx.settings.treadmillRef, blocks = ref?.blocks || [];
    if (plan.kind === 'rest' || !blocks.length) return false;
    const isWalk = b => b.kind === 'walk' || (b.kind !== 'run' && b.kind !== 'jog' && b.pace >= 540);
    const walks = blocks.filter(isWalk), runs = blocks.filter(b => !isWalk(b));
    if (!runs.length) return false;
    const r15 = x => Math.round(x / 15) * 15;
    const brisk = walks.length ? Math.min(...walks.map(b => b.pace)) : 600, slowWalk = walks.length ? Math.max(...walks.map(b => b.pace)) : 720;
    const jog = Math.max(...runs.map(b => b.pace)), top = Math.min(...runs.map(b => b.pace)), fast = top < jog * .88 ? top : null;
    const runTotal = sum(runs.map(b => b.sec)), fastTotal = fast ? sum(runs.filter(b => b.pace < jog * .88).map(b => b.sec)) : 0;
    const easyDay = ['recovery', 'restart', 'comeback'].includes(plan.kind) || rd.score < 55 || ['tired', 'sore'].includes(ctx.checkin.feeling);
    const target = easyDay ? Math.max(300, step(runTotal * .8)) : step(Math.max(runTotal + 120, runTotal * 1.15));
    const blk = (type, sec, pace, label, note) => ({ type, sec: Math.round(sec), pace, km: sec / pace, label: label + ' ' + paceText(pace), note: 'Imposta ' + speedText(pace) + ' (' + paceText(pace) + '). ' + note });
    const short = sec => sec % 60 ? clock(sec) : sec / 60 + '′';
    const W = (sec, pace = slowWalk, note = 'Recupero: il respiro deve tornare calmo.') => blk('walk', sec, pace, 'Camminata', note);
    const J = (sec, pace = jog, note = 'Corsetta facile, da conversazione.') => blk('run', sec, pace, 'Corsa', note);
    const F = (sec, pace = fast, note = 'Ritmo sostenuto ma controllato.') => blk('fast', sec, pace, 'Veloce', note);
    const m = x => Math.max(60, Math.round(x / 60) * 60);
    const options = [];
    if (easyDay) {
      options.push(['facile', target > 900 ? [J(m(target / 2)), W(180), J(m(target / 2))] : [J(m(target))], 'solo corsetta a ' + paceText(jog) + ', niente ritmo veloce: oggi conta recuperare']);
    } else {
      if (fast) options.push(['come l’ultima, con più corsa', [J(m(target - fastTotal), jog, 'Come l’ultima volta, un po’ più lunga.'), F(m(fastTotal)), W(240)], 'la stessa struttura della tua ultima seduta, con ' + Math.round((target - runTotal) / 60) + ' minuti di corsetta in più']);
      options.push(['due blocchi', [J(m(target / 2)), W(180), J(m(target / 2), fast ? r15(jog - 20) : jog, fast ? 'Un filo più svelto del primo.' : 'Stesso ritmo.')], 'due blocchi di corsetta da ' + Math.round(target / 120) + ' minuti con una camminata in mezzo']);
      if (fast) options.push(['progressiva', [J(m(target * .45)), J(m(target * .35), r15((jog + fast) / 2), 'A metà strada tra corsetta e veloce.'), F(m(target * .2), r15(fast + 10), 'Chiudi brillante, senza arrivare al massimo.')], 'una progressiva: parti in corsetta e chiudi vicino al tuo ritmo veloce']);
      if (fast) { const reps = clamp(Math.round(fastTotal * 1.2 / 120), 3, 6), out = [J(m(Math.max(240, target - reps * 120)))]; for (let i = 0; i < reps; i++) { out.push(F(120, fast, i ? 'Stesso ritmo della prima.' : 'Due minuti al tuo ritmo veloce.')); if (i < reps - 1) out.push(W(120)) } options.push(['ripetute', out, reps + ' ripetute da 2 minuti al tuo ritmo veloce (' + paceText(fast) + ') con 2 minuti di camminata']) }
      options.push(['piramide', [J(m(target * .25)), W(120), J(m(target * .5), jog, 'Il blocco più lungo: ritmo costante.'), W(120), J(m(target * .25))], 'una piramide: blocco corto, lungo, corto']);
    }
    const dayN = Math.floor(Date.parse(dayKey(new Date()) + 'T12:00:00') / 864e5);
    const [name, core, why] = options[(dayN + (ctx.settings.variant || 0)) % options.length];
    const steps = [blk('warm', 480, brisk, 'Riscaldamento', 'Camminata svelta, pendenza 1%.'), ...core, blk('cool', 300, brisk, 'Defaticamento', 'Camminata, lascia scendere il respiro.')];
    const old = plan.title, run = sum(steps.filter(s => s.type === 'run' || s.type === 'fast').map(s => s.sec));
    plan.session = { steps, total: sum(steps.map(s => s.sec)), km: sum(steps.map(s => s.km)), run, live: steps.map(s => ({ name: s.label, seconds: s.sec })), custom: true };
    plan.title = 'Tapis roulant: ' + core.map(s => short(s.sec) + ' a ' + paceText(s.pace) + ' (' + speedText(s.pace) + ')').join(' · ');
    plan.treadmillVariant = { name, count: options.length };
    plan.lever = { from: 'Ultima in palestra: ' + Math.round(runTotal / 60) + ' minuti di corsa', to: Math.round(run / 60) + ' minuti di corsa' };
    const from = ref.source === 'run' ? 'dalla tua ultima corsa sul tapis roulant, ' + dayLabel(ref.date).toLowerCase() + ',' : ref.source === 'chat' ? 'dalla seduta in palestra che mi hai raccontato' : 'dai tuoi valori di partenza in palestra';
    const text = 'Parto ' + from + ' (' + Math.round(runTotal / 60) + ' minuti di corsa, corsetta a ' + paceText(jog) + (fast ? ', veloce a ' + paceText(fast) : '') + ', camminata a ' + paceText(brisk) + '). Oggi ti propongo ' + why + '.' + (easyDay ? '' : ' La corsa totale passa da ' + Math.round(runTotal / 60) + ' a ' + Math.round(run / 60) + ' minuti: un aumento piccolo, che il corpo assorbe bene.') + (options.length > 1 ? ' Se preferisci un’altra struttura, chiedimi «un’altra proposta».' : '');
    plan.reasons = [text, ...(plan.reasons || []).slice(0, 1)];
    plan.notes = [...(plan.notes || []), text + ' Pendenza all’1%.'];
    plan.ifHard = 'Se il ritmo veloce è troppo, scendi di 0,5–1 km/h: conta finire la seduta in controllo.';
    return true;
  }
  // pendenza consigliata per ogni blocco sul tapis roulant. Di base 1% nella corsa (compensa l'assenza di vento);
  // se nelle tue corse in palestra hai segnato la pendenza, parto dalla tua; se me ne chiedi una, uso quella.
  const pctText = n => n.toLocaleString('it-IT') + '%';
  // pendenza chiesta: un numero (vale per la corsa) oppure per parte { warm, run, fast, walk, cool }
  const inclineAsk = v => Number.isFinite(v) ? { run: v, fast: v } : v && typeof v === 'object' ? v : {};
  function tmIncline(plan, ctx) {
    const steps = plan.session?.steps; if (!steps?.length) return plan;
    const mine = (ctx.settings.treadmillRef?.blocks || []).filter(b => b.kind !== 'walk' && Number.isFinite(b.incline)).map(b => b.incline).sort((a, b) => a - b);
    const usual = mine.length ? mine[Math.floor(mine.length / 2)] : null;
    const easyDay = ['recovery', 'restart', 'comeback'].includes(plan.kind) || ctx.rd.score < 55 || ['tired', 'sore'].includes(ctx.checkin.feeling);
    const ask = inclineAsk(ctx.checkin.incline), num = k => Number.isFinite(ask[k]) ? ask[k] : null;
    const run = num('run') ?? (usual != null ? clamp(usual, 0, easyDay ? 1.5 : 3) : 1);
    const pct = { warm: num('warm') ?? 1, walk: num('walk') ?? 1, cool: num('cool') ?? 0, run, fast: num('fast') ?? (num('run') ?? Math.min(run, 1)) };
    for (const s of steps) {
      s.incline = pct[s.type] ?? 1;
      const note = (s.note || '').replace(/,\s*pendenza -?\d+(?:[.,]\d)?%/i, '').replace(/\s*Pendenza -?\d+(?:[.,]\d)?%\.?/i, '').trim();
      s.note = /^Imposta [^.]*?\)\./.test(note) ? note.replace(/^(Imposta [^.]*?\))\./, '$1, pendenza ' + pctText(s.incline) + '.')
        : /^Imposta/.test(note) ? note + ' · pendenza ' + pctText(s.incline) : 'Pendenza ' + pctText(s.incline) + '. ' + note;
    }
    const has = t => steps.some(s => s.type === t), mineTag = k => num(k) != null ? ' (come mi hai chiesto)' : '';
    const why = num('run') != null ? 'come mi hai chiesto'
      : usual != null ? (run < usual ? 'un po’ meno del tuo solito ' + pctText(usual) + ', perché oggi conta recuperare' : 'come fai di solito in palestra')
      : 'compensa l’assenza di vento e rende la corsa simile a quella all’aperto';
    const parts = ['Pendenza: ' + pctText(run) + ' nella corsa (' + why + ')'];
    if (has('fast') && pct.fast !== run) parts.push(pctText(pct.fast) + ' nei tratti veloci' + (num('fast') != null ? mineTag('fast') : ', dove la velocità basta già'));
    if (has('walk') && pct.walk !== pct.warm) parts.push(pctText(pct.walk) + ' nelle camminate' + mineTag('walk'));
    parts.push(pctText(pct.warm) + ' nel riscaldamento' + (has('walk') && pct.walk === pct.warm ? ' e nelle camminate' : '') + mineTag('warm'), pctText(pct.cool) + ' nel defaticamento' + mineTag('cool'));
    if ([pct.warm, pct.walk, pct.cool].some(v => v > 6)) parts.push('camminare in salita così ripida affatica parecchio: se serve, scendi di velocità');
    plan.notes = [...(plan.notes || []).map(n => n.replace(/ ?Pendenza all’1%(: compensa l’assenza di vento)?\./g, '').replace('tieni la pendenza all’1% e ', '')), parts.join(', ') + '.'];
    plan.incline = { ...pct, usual, asked: num('run'), ask, text: parts.join(', ') + '.' };
    return plan;
  }
  // tapis roulant: la seduta a blocchi viene costruita dopo, quindi richieste e minuti a disposizione
  // si applicano qui, sui blocchi veri (altrimenti la modifica andrebbe persa).
  function tmRebuild(plan, steps) {
    const isRun = s => s.type === 'run' || s.type === 'fast';
    steps.forEach(s => { s.sec = Math.round(s.sec); s.km = s.sec / s.pace });
    plan.session = { steps, total: sum(steps.map(s => s.sec)), km: sum(steps.map(s => s.km)), run: sum(steps.filter(isRun).map(s => s.sec)), live: steps.map(s => ({ name: s.label, seconds: s.sec })), custom: true };
    const core = steps.filter(s => s.type !== 'warm' && s.type !== 'cool');
    const short = sec => sec % 60 ? clock(sec) : sec / 60 + '′';
    plan.title = 'Tapis roulant: ' + core.map(s => short(s.sec) + ' a ' + paceText(s.pace) + ' (' + speedText(s.pace) + ')').join(' · ');
    if (plan.lever) plan.lever = { ...plan.lever, to: /minuti di corsa/.test(plan.lever.to) ? Math.round(plan.session.run / 60) + ' minuti di corsa' : plan.title };
    return plan;
  }
  const tmPace = (s, pace) => { s.pace = pace; s.label = s.label.replace(/\d+:\d\d\/km/, paceText(pace)); s.note = s.note.replace(/^Imposta [^)]*\)\. /, 'Imposta ' + speedText(pace) + ' (' + paceText(pace) + '). '); return s };
  const m30 = x => Math.max(60, Math.round(x / 30) * 30);
  // allunga o accorcia ogni blocco dello stesso fattore: le proporzioni della seduta restano quelle
  function tmScale(steps, f) {
    const r30 = x => Math.round(x / 30) * 30;
    steps.forEach(s => { s.sec = Math.max(s.type === 'warm' || s.type === 'cool' ? 120 : 60, r30(s.sec * f)) });
    return steps;
  }
  // «riscaldamento 9′, corsa 10′, defaticamento 6′» per spiegare com'è fatta la seduta
  function tmParts(steps) {
    const m = sec => Math.round(sec / 60) + '′', tot = t => steps.filter(s => t.includes(s.type)).reduce((x, s) => x + s.sec, 0);
    const walk = tot(['walk']);
    return ['riscaldamento ' + m(tot(['warm'])), 'corsa ' + m(tot(['run', 'fast'])), ...(walk ? ['camminate ' + m(walk)] : []), 'defaticamento ' + m(tot(['cool']))].join(', ');
  }
  // porta la durata totale verso «want» secondi: prima riscaldamento e defaticamento, poi i blocchi
  function tmFit(steps, want, addRun, share = .5, minFactor = .5) {
    const warm = steps.find(s => s.type === 'warm'), cool = steps.find(s => s.type === 'cool');
    const runs = steps.filter(s => s.type === 'run' || s.type === 'fast'), total = () => sum(steps.map(s => s.sec));
    let diff = want - total();
    if (diff > 0) {
      if (addRun > 0) { const extra = Math.min(addRun, diff * share), run = sum(runs.map(s => s.sec)); runs.forEach(s => { s.sec = m30(s.sec * (1 + extra / run)) }); diff = want - total() }
      if (diff > 0) tmScale(steps, want / total());
    } else if (diff < 0) {
      for (const s of [cool, warm]) if (s && diff < 0) { const cut = Math.min(-diff, s.sec - (s === warm ? 180 : 120)); if (cut > 0) { s.sec -= cut; diff += cut } }
      if (diff < 0) { const mid = steps.filter(s => s.type !== 'warm' && s.type !== 'cool'), sz = sum(mid.map(s => s.sec)), f = Math.max(minFactor, (sz + diff) / sz); mid.forEach(s => { s.sec = m30(s.sec * f) }) }
    }
    return steps;
  }
  function treadmillWish(plan, ctx) {
    const w = ctx.checkin.wish;
    if (!w || !w.type || w.type === 'custom') return plan;
    // un blocco aggiunto si somma alla modifica di prima (es. durata di 60 minuti + 5′ veloci)
    if ((w.type === 'insert' || w.type === 'part') && w.base) plan = treadmillWish(plan, { ...ctx, checkin: { ...ctx.checkin, wish: w.base } });
    const label = WISH_LABEL[w.type] || 'una modifica';
    const old = plan.session, steps = old.steps.map(s => ({ ...s }));
    const runs = steps.filter(s => s.type === 'run' || s.type === 'fast'), mids = steps.filter((s, i) => s.type === 'walk' && i > 0 && i < steps.length - 1);
    const oldRun = old.run, no = w.force || smallUp(w, old) ? null : upBlocked(plan, ctx), caution = !w.force && smallUp(w, old) ? shortWhy(upBlocked(plan, ctx)) : '';
    // con «aumenta comunque» i minuti di corsa chiesti si danno tutti; altrimenti al massimo +20%
    const cap = Math.max(step(Math.max(oldRun * 1.2, oldRun + 120)), w.force && w.type === 'runMin' ? w.min * 60 : 0);
    let limited = false; // vero quando la prudenza ha ridotto o bloccato la richiesta: allora si può chiedere di forzare
    const result = (applied, text) => {
      if (w.force && applied) text += ' Hai scelto di aumentare comunque: parti piano e, se a metà il respiro non torna tranquillo, cammina. Registra la fatica, mi serve per la prossima.';
      plan.wishResult = { applied, text, label, canForce: limited || (!!no && text === no), ...(applied && caution ? { caution } : {}) };
      plan.notes = [...(plan.notes || []), (applied ? 'Su tua richiesta: ' : 'Hai chiesto ' + label + ': ') + text]; return plan;
    };
    const setRun = target => { const f = target / oldRun; runs.forEach(s => { s.sec = m30(s.sec * f) }) };
    // nei giorni prudenti la corsa cresce poco (ripartenza: al massimo 2 minuti; stanco o prontezza bassa: niente),
    // ma la seduta si allunga lo stesso: il tempo in più diventa camminata svelta
    const capOk = !no ? cap : ['restart', 'comeback'].includes(plan.kind) ? step(oldRun + 120) : oldRun;
    const because = no ? no.replace(/^oggi non aumento la corsa: /, '').split(/: |\. /)[0] : '';
    const runNow = () => sum(runs.map(s => s.sec)), totalNow = () => sum(steps.map(s => s.sec));
    let text;
    if (w.type === 'insert') return insertBlock(plan, ctx, w, result, true);
    if (w.type === 'part') return partEdit(plan, ctx, w, result, true);
    switch (w.type) {
      case 'min': case 'runMin': {
        // durata o minuti di corsa: tutti i blocchi si allungano (o accorciano) dello stesso fattore, così la seduta resta proporzionata
        const want = w.min * 60, base = w.type === 'min' ? old.total : oldRun;
        if (w.type === 'min' && Math.abs(want - base) < 60) return result(false, 'la seduta dura già circa ' + Math.round(base / 60) + ' minuti.');
        if (w.type === 'runMin' && want <= base + 30) return result(false, 'la seduta ha già ' + Math.round(base / 60) + ' minuti di corsa.');
        const f = want / base;
        // quanto può crescere la corsa oggi: senza limiti se è un aumento piccolo o se hai detto «aumenta comunque»
        const fMax = f <= 1 || w.force || smallUp(w, old) ? f : Math.max(1, capOk / oldRun);
        const fUse = Math.min(f, fMax);
        tmScale(steps, fUse);
        limited = fUse < f - .02;
        const parts = tmParts(steps);
        text = (f < 1 ? 'ho accorciato tutto in proporzione' : limited ? 'allungo tutto in proporzione fin dove è prudente' : 'ho allungato tutto in proporzione') + ': ' + parts + ', ' + Math.round(totalNow() / 60) + ' minuti in tutto.';
        if (limited) text += ' Per arrivare a ' + (w.type === 'runMin' ? w.min + ' minuti di corsa' : w.min + ' minuti la corsa dovrebbe salire a circa ' + Math.round(oldRun * f / 60) + ' minuti') + ': ' + (no ? 'oggi è troppo, perché ' + because : 'è troppo in un colpo solo') + '.';
        break;
      }
      case 'more': case 'moreTime': case 'moreKm': case 'longerRuns':
        limited = !!no;
        if (capOk <= oldRun) return result(false, no);
        setRun(Math.min(capOk, oldRun * 1.15)); text = 'blocchi di corsa un po’ più lunghi, stessi ritmi.' + (no ? ' Solo un poco, perché ' + because + '.' : ''); break;
      case 'km': {
        const walkKm = sum(steps.filter(s => !runs.includes(s)).map(s => s.sec / s.pace)), runKm = sum(runs.map(s => s.sec / s.pace));
        const f = Math.max(.5, (w.km - walkKm) / runKm);
        if (Math.abs(walkKm + runKm - w.km) < .15) return result(false, 'la seduta è già di circa ' + kmText(walkKm + runKm) + ' km, camminate comprese.');
        if (f > 1.02 && no) return result(false, no);
        setRun(Math.min(cap, oldRun * f)); text = 'circa ' + kmText(sum(steps.map(s => s.sec / s.pace))) + ' km in tutto, camminate comprese.' + (oldRun * f > cap + 30 ? ' Di più oggi non è prudente.' : '');
        break;
      }
      case 'less': case 'fewerReps': setRun(oldRun * .75); text = 'blocchi di corsa più corti, stessi ritmi.'; break;
      case 'easier': runs.forEach(s => { s.type = 'run'; tmPace(s, Math.round((s.pace + 30) / 15) * 15); s.sec = m30(s.sec * .9) }); text = 'tutti i blocchi un po’ più lenti (circa 0,5 km/h in meno) e più corti.'; break;
      case 'harder': {
        if (no) return result(false, no);
        if (runs.some(s => s.type === 'fast')) return result(false, 'c’è già un tratto al tuo ritmo veloce: oggi basta così.');
        const last = runs.at(-1); tmPace(last, Math.round((last.pace - 20) / 15) * 15); text = 'l’ultimo blocco di corsa è più svelto (' + speedText(last.pace) + ').'; break;
      }
      case 'lessWalk':
        if (!mids.length) return result(false, 'in mezzo non ci sono camminate: la corsa è già in un blocco unico.');
        if (no) return result(false, no);
        mids.forEach(s => { s.sec = Math.max(60, s.sec - 60) }); text = 'camminate in mezzo più corte di un minuto.'; break;
      case 'moreWalk':
        if (mids.length) { mids.forEach(s => { s.sec += 60 }); text = 'un minuto di camminata in più tra i blocchi.' }
        else { const r = runs.reduce((a, b) => b.sec > a.sec ? b : a), half = m30(r.sec / 2), walk = { ...steps.find(s => s.type === 'cool'), type: 'walk', sec: 120, label: 'Camminata ' + paceText(steps.find(s => s.type === 'cool').pace), note: 'Imposta ' + speedText(steps.find(s => s.type === 'cool').pace) + ' (' + paceText(steps.find(s => s.type === 'cool').pace) + '). Due minuti per far scendere il respiro.' }; steps.splice(steps.indexOf(r), 1, { ...r, sec: half }, walk, { ...r, sec: half }); text = 'divido la corsa in due blocchi con 2 minuti di camminata in mezzo.' }
        break;
      default: return plan;
    }
    tmRebuild(plan, steps);
    const s = plan.session;
    return result(true, text + ' Durata ' + Math.round(old.total / 60) + ' → ' + Math.round(s.total / 60) + ' minuti, corsa ' + Math.round(oldRun / 60) + ' → ' + Math.round(s.run / 60) + ' minuti.');
  }
  function treadmillBudget(plan, ctx) {
    const budget = (ctx.settings.budget || 0) * 60;
    if (!budget || plan.session.total <= budget) return plan;
    // i minuti a disposizione sono un limite vero: si accorcia tutto in proporzione, poi si rifinisce se i minimi sforano
    const steps = tmScale(plan.session.steps.map(s => ({ ...s })), budget / plan.session.total);
    tmRebuild(plan, tmFit(steps, budget, 0, .5, .1));
    plan.notes = [...(plan.notes || []), 'Ho adattato la seduta ai tuoi ' + ctx.settings.budget + ' minuti: ho accorciato tutto in proporzione (' + tmParts(plan.session.steps) + ')' + (plan.session.total > budget + 30 ? '. Non ci sta tutta: fai quello che riesci.' : ', stessi ritmi.')];
    return plan;
  }
  // preferenza: sedute espresse in km invece che in minuti
  function applyUnit(plan, ctx) {
    if (ctx.settings.unit !== 'km' || !plan.session || plan.custom || plan.treadmill) return plan;
    const runPace = plan.next?.runPace || ctx.p.ref?.runPace || ctx.p.easyPace || 420;
    plan.unit = 'km';
    const sh = shapeOf(plan.session);
    plan.session.steps.forEach(s => { s.km = s.type === 'run' ? s.sec / runPace : s.type === 'fast' ? s.sec / (runPace * .87) : s.sec / WALK_PACE });
    if (sh.type === 'continuous' && !ctx.checkin.wish && !sh.quality) {
      // arrotonda la corsa principale a un numero di km "pulito"
      const k = kmRound(sh.main.sec / runPace), steps = plan.session.steps.map(s => s === sh.main ? { ...s, sec: Math.round(k * runPace), km: k } : s);
      const old = words(sh.main.sec); plan.session = finish(steps, runPace); plan.session.steps = steps;
      plan.title = (plan.title.includes(old) ? plan.title.replace(old, kmText(k) + ' km') : plan.title).replace(/ \(≈ [\d,.]+ km\)/, '');
    } else if (sh.type === 'continuous') {
      const k = sh.main.sec / runPace, old = words(sh.main.sec);
      if (plan.title.includes(old)) plan.title = plan.title.replace(old, kmText(kmRound(k)) + ' km').replace(/ \(≈ [\d,.]+ km\)/, '');
    } else if (sh.type === 'intervals') plan.notes = [...(plan.notes || []), 'In km: ogni frazione di corsa è circa ' + Math.round(sh.R / runPace * 1000 / 50) * 50 + ' m. Gli intervalli restano a tempo perché all’inizio la durata dello sforzo conta più della distanza.'];
    plan.notes = [...(plan.notes || []), 'Il GPS guida la seduta a tempo; al tuo ritmo facile (' + paceText(runPace) + ') i tempi corrispondono ai km indicati.'];
    return plan;
  }
  function applyTerrain(plan, ctx) {
    const t = ctx.settings.terrain, s = plan.session;
    if (!s || !t || t === 'flat' || plan.custom) return plan;
    if (t === 'treadmill' && (treadmillFromRef(plan, ctx) || treadmillBlocks(plan, ctx))) { plan.treadmill = true; return plan }
    const runPace = plan.next?.runPace || ctx.p.easyPace || 420;
    const add = {
      hills: 'Percorso collinare: in salita accorcia il passo e, se serve, cammina; conta lo sforzo, non il ritmo. In discesa non frenare e non spingere.',
      track: 'In pista: la seduta vale circa ' + Math.round(s.km / .4) + ' giri in prima corsia. Corri in senso antiorario e lascia libera la prima corsia a chi va più veloce.',
      treadmill: 'Sul tapis roulant: corsa a ' + (Math.round(36000 / runPace) / 10).toLocaleString('it-IT') + ' km/h, camminata a 5,5 km/h, pendenza 1% per simulare l’aria aperta.'
    }[t];
    if (add) plan.notes = [...(plan.notes || []), add];
    return plan;
  }
  function watchList(ctx, kind, runPace) {
    const list = [];
    const pace = runPace ? paceText(runPace) : null;
    if (pace) list.push('Ritmo di corsa indicativo: ' + pace + (kind === 'slowDown' ? ' (più lento del solito, apposta)' : '') + '. Più importante del numero: devi poter parlare.');
    if (kind === 'sprintTest') list.push('Lo sprint: 15 secondi, accelerazione progressiva, braccia attive. Poi cammina finché il respiro torna normale.');
    if (kind === 'bothDown' || kind === 'slowDown') list.push('Le prime due frazioni devono sembrarti troppo facili: è giusto così.');
    if (kind === 'walkDown') list.push('Durante le camminate cammina svelto: aiuta il recupero più che fermarsi.');
    if (kind === 'runUp' || kind === 'bothUp') list.push('A metà frazione controlla il respiro: se non riesci a dire una frase, rallenta.');
    list.push('Al termine segna la fatica nel diario: facile, media o impegnativa.');
    return list;
  }
  function paceHint(ctx, plan) { const p = ctx.p; return p.empty ? null : (plan.next?.runPace || p.easyPace) }
  function confidence(p) {
    const n = p.recent.length, exec = p.hasExec;
    if (n >= 5 && exec && !p.missingEffort) return { level: 'alta', text: n + ' uscite recenti con blocchi GPS e fatica registrata.' };
    if (n >= 3 && !p.missingEffort) return { level: 'media', text: n + ' uscite recenti' + (exec ? '' : ', ma senza il confronto con un programma GPS') + '.' };
    return { level: 'bassa', text: (n < 3 ? 'Poche uscite recenti' : 'Manca il giudizio sulla fatica') + ': la proposta è prudente.' };
  }

  // ——— percorso dei prossimi allenamenti ———
  function roadmap(ctx, plan) {
    const out = [], goal = ctx.goal;
    let n = plan.next || {}, lastChange = plan.kind, runPace = n.runPace || ctx.p.easyPace || 420;
    if (n.R) {
      let { R, W, reps } = n;
      for (let i = 0; i < 4; i++) {
        const g = progressIntervals(R, W, reps, lastChange, goal);
        if (g.kind === 'continuousTest') { const t = continuousFromIntervals(R, runPace); out.push({ title: kmText(t.km) + ' km di corsa continua', detail: 'La prova senza camminata', kind: 'continuousTest' }); n = { continuousSec: t.sec }; break }
        out.push({ title: scheme(g.R, g.W, g.reps), detail: LABEL[g.kind], kind: g.kind });
        ({ R, W, reps } = g); lastChange = g.kind;
      }
    }
    if (n.continuousSec && out.length < 4) {
      let sec = n.continuousSec;
      while (out.length < 4) {
        if (sec < 1800) sec = step(sec + clamp(sec * .1, 120, 300)); else sec = step(sec * 1.1);
        out.push({ title: words(sec) + ' di corsa (≈ ' + kmText(sec / runPace) + ' km)', detail: sec < 1800 ? 'Più autonomia' : 'Più distanza', kind: 'timeUp' });
      }
    }
    return out.map((x, i) => ({ ...x, condition: i === 0 ? 'Dopo questa, se la chiudi facile' : 'Se la precedente va facile (1–2 ripetizioni)' }));
  }
  function milestone(ctx, plan) {
    const p = ctx.p, goal = ctx.goal;
    const targets = { run30: { sec: 1800, text: 'correre 30 minuti senza camminare' }, '5k': { km: 5, text: 'correre 5 km senza fermarti' }, '10k': { km: 10, text: 'correre 10 km' } };
    const tgt = targets[goal] || (p.stage <= 3 ? targets.run30 : p.contKm < 5 ? targets['5k'] : p.contKm < 10 ? targets['10k'] : null);
    if (!tgt || plan.kind === 'rest') return null;
    const runPace = plan.next?.runPace || p.easyPace || 420;
    let n = plan.next || {}, steps = 0, lastChange = plan.kind;
    let { R, W, reps } = n, sec = n.continuousSec || 0;
    const reached = () => sec && (tgt.sec ? sec >= tgt.sec : sec / runPace >= tgt.km);
    if (reached()) return { text: tgt.text, sessions: 0, weeks: 0, done: true };
    while (steps < 60 && !reached()) {
      steps++;
      if (!sec) { const g = progressIntervals(R, W, reps, lastChange, goal); if (g.kind === 'continuousTest') sec = continuousFromIntervals(R, runPace).sec; else { ({ R, W, reps } = g); lastChange = g.kind } }
      else sec = sec < 1800 ? step(sec + clamp(sec * .1, 120, 300)) : step(sec * 1.1);
    }
    const sessions = Math.round(steps * 1.6 + 1); // ogni gradino si consolida in media 1–2 volte
    const perWeek = Math.max(1.5, p.freq || 2);
    return { text: tgt.text, sessions, weeks: Math.max(1, Math.round(sessions / perWeek)), done: false, perWeek };
  }

  // ——— osservazioni sui dati ———
  function insights(p) {
    if (p.empty) return [];
    const out = [];
    const w = p.weeks;
    if (p.freq >= 3) out.push({ tone: 'good', text: 'Costanza ottima: in media ' + p.freq.toFixed(1).replace('.', ',') + ' uscite a settimana.' });
    else if (p.freq >= 1.8) out.push({ tone: 'good', text: 'Buona regolarità: circa ' + p.freq.toFixed(1).replace('.', ',') + ' uscite a settimana. Tre a settimana accelererebbero i progressi.' });
    else out.push({ tone: 'warn', text: 'Corri in media ' + p.freq.toFixed(1).replace('.', ',') + ' volte a settimana. Con 2–3 uscite i progressi diventano molto più rapidi.' });
    if (p.paceTrend !== null && Math.abs(p.paceTrend) >= 2) out.push(p.paceTrend < 0 ? { tone: 'good', text: 'Il passo di corsa migliora: circa ' + Math.round(-p.paceTrend) + ' s/km in meno ogni settimana.' } : { tone: 'warn', text: 'Il passo di corsa è un po’ più lento nelle ultime settimane (+' + Math.round(p.paceTrend) + ' s/km a settimana).' });
    if (p.acwr !== null) out.push(p.acwr > 1.5 ? { tone: 'warn', text: 'Questa settimana il carico è molto sopra la tua media: attenzione al sovraccarico.' } : p.acwr < .7 ? { tone: 'info', text: 'Settimana leggera rispetto alla tua media: hai margine.' } : { tone: 'good', text: 'Carico settimanale in linea con le ultime settimane.' });
    if (w[0].minutes) out.push({ tone: 'info', text: 'Ultimi 7 giorni: ' + w[0].runs + ' uscite, ' + Math.round(w[0].minutes) + ' minuti, ' + kmText(w[0].km) + ' km.' });
    const cuts = p.recent.slice(0, 5).filter(a => a.exec.runsCut || a.exec.walksLong).length;
    if (cuts >= 2) out.push({ tone: 'warn', text: 'In ' + cuts + ' delle ultime 5 uscite hai accorciato corse o allungato recuperi rispetto al programma.' });
    else if (p.hasExec) out.push({ tone: 'good', text: 'Rispetti bene i programmi degli intervalli guidati.' });
    const fades = p.recent.slice(0, 5).filter(a => a.fade !== null && a.fade > .08).length;
    if (fades >= 2) out.push({ tone: 'warn', text: 'Spesso rallenti nella seconda metà: probabilmente parti troppo forte.' });
    if (p.maxGap > 10) out.push({ tone: 'info', text: 'Nelle ultime settimane c’è stata una pausa di ' + p.maxGap + ' giorni tra due uscite.' });
    if (p.missingEffort) out.push({ tone: 'warn', text: 'Manca la fatica nelle uscite: senza quel dato le mie proposte sono più prudenti.' });
    const gps = p.recent.filter(a => a.source === 'gps').length;
    if (gps) out.push({ tone: 'info', text: 'In ' + gps + (gps === 1 ? ' uscita' : ' uscite') + ' senza fasi ho ricostruito corsa e camminata dalla velocità GPS.' });
    return out;
  }

  // ——— utilità testuali ———
  const effortWord = e => ({ easy: 'facile', medium: 'media', hard: 'impegnativa' }[e] || 'senza fatica indicata');
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
  const dayLabel = s => new Date(s + 'T12:00:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
  function describeExec(a) {
    const parts = [];
    if (a.exec.runsCut) parts.push('hai accorciato ' + plural(a.exec.runsCut, 'frazione di corsa', 'frazioni di corsa'));
    if (a.exec.walksLong) parts.push('hai allungato ' + plural(a.exec.walksLong, 'camminata', 'camminate'));
    if (a.exec.runsLong) parts.push('hai prolungato ' + plural(a.exec.runsLong, 'frazione', 'frazioni'));
    return parts.join(' e ') || 'blocchi completati';
  }
  return { decide, insights, words, clock, scheme, pair, kmText, paceText, effortWord, dayLabel, describeExec, LABEL, progressIntervals };
})();
