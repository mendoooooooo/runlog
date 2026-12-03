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
    plan = applyBudget(plan, ctx);
    plan = applyTerrain(plan, ctx);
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
    if (!budget || !plan.session || plan.session.total <= budget) return plan;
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
  function applyTerrain(plan, ctx) {
    const t = ctx.settings.terrain, s = plan.session;
    if (!s || !t || t === 'flat') return plan;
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
