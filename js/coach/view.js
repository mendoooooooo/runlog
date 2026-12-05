// Runlog · Coach — schermata dedicata
// Le preferenze del coach stanno in una chiave separata (runlog.coach.v1): l'archivio e i backup non cambiano.
'use strict';
const coachKey = 'runlog.coach.v1';
let coachLivePlan = null;
function takeCoachLivePlan() { const p = coachLivePlan; coachLivePlan = null; return p }
const RunCoach = (() => {
  const P = CoachPlanner;
  const FEELINGS = [['great', 'In forma'], ['normal', 'Normale'], ['tired', 'Stanco'], ['sore', 'Indolenzito'], ['pain', 'Ho un dolore'], ['stop', 'Voglio riposare']];
  const BUDGETS = [[0, 'Senza limite'], [20, '20 min'], [30, '30 min'], [45, '45 min'], [60, '60 min']];
  const TERRAINS = [['flat', 'Piano'], ['hills', 'Collinare'], ['track', 'Pista'], ['treadmill', 'Tapis roulant']];
  const GOALS = [['auto', 'Lascia decidere al coach'], ['run30', 'Correre 30 minuti senza fermarmi'], ['5k', 'Correre 5 km'], ['10k', 'Arrivare ai 10 km'], ['faster', 'Diventare più veloce'], ['fitness', 'Stare in forma, senza fretta']];
  let state, chatLog = [];
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(coachKey)) || {} } catch { }
    const today = dayKey(new Date());
    if (!s.checkin || s.checkin.date !== today) s.checkin = { date: today, feeling: 'normal', budget: 0, terrain: 'flat' };
    s.goal = GOALS.some(g => g[0] === s.goal) ? s.goal : 'auto';
    s.unit = s.unit === 'km' ? 'km' : 'time';
    return s;
  }
  function save() { try { localStorage.setItem(coachKey, JSON.stringify(state)) } catch { } }
  // riferimento per il tapis roulant: la corsa più recente registrata sul tapis roulant con il ritmo delle fasi,
  // oppure la seduta raccontata in chat; in mancanza, i valori di partenza dell'atleta.
  const TREADMILL_START = { source: 'start', date: '2026-12-03', blocks: [{ sec: 600, pace: 600, kind: 'walk' }, { sec: 300, pace: 360, kind: 'jog' }, { sec: 300, pace: 257, kind: 'run' }, { sec: 240, pace: 720, kind: 'walk' }, { sec: 360, pace: 600, kind: 'walk' }], total: { km: 4, sec: 1842, pace: 460 } };
  function treadmillRefFromRuns() {
    const list = (typeof runs !== 'undefined' ? runs : []).filter(r => r.place === 'treadmill' && (r.blocks || []).some(b => b.pace)).sort((a, b) => b.date.localeCompare(a.date));
    const r = list[0]; if (!r) return null;
    const groups = [];
    for (const b of r.blocks) { const g = b.group ?? 0; (groups[g] = groups[g] || { reps: b.reps || 1, phases: [] }).phases.push(b) }
    const blocks = [];
    for (const g of groups.filter(Boolean)) for (let i = 0; i < g.reps; i++) for (const b of g.phases) {
      if (!b.pace || b.type === 'rest') continue;
      blocks.push({ sec: Math.round(b.unit === 'min' ? b.value * 60 : b.value / 1000 * b.pace), pace: b.pace, ...(b.type === 'walk' ? { kind: 'walk' } : b.type === 'fast' ? { kind: 'run' } : {}), ...(Number.isFinite(b.incline) ? { incline: b.incline } : {}) });
    }
    return blocks.length ? { source: 'run', date: r.date, title: r.title, blocks, total: { km: r.km, sec: r.moving } } : null;
  }
  function treadmillRef() {
    const found = [treadmillRefFromRuns(), state.treadmillRef && { source: 'chat', ...state.treadmillRef }].filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
    return found[0] || TREADMILL_START;
  }
  function compute() {
    const p = CoachAnalysis.profile(runs);
    const plan = CoachPlanner.decide(p, state.checkin, { goal: state.goal, budget: state.checkin.budget, terrain: state.checkin.terrain, unit: state.unit, variant: state.checkin.variant || 0, treadmillRef: treadmillRef() });
    return { p, plan };
  }

  // anteprima per il riquadro nella pagina delle statistiche
  function teaser() {
    try {
      state = load(); const { plan } = compute();
      return '<span class="coachTeaser"><b>' + esc(plan.title) + '</b><small>' + esc(plan.label) + ' · ' + esc(plan.when.text) + '</small></span>';
    } catch { return '<p>Apri il coach per preparare il tuo allenamento.</p>' }
  }

  // ——— rendering ———
  const chip = (group, value, label, current) => '<button type="button" class="cxChip" data-' + group + '="' + value + '" aria-pressed="' + (String(value) === String(current)) + '">' + label + '</button>';
  function gauge(score) {
    const r = 46, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, score)) / 100;
    const tone = score >= 75 ? 'Pronto a spingere' : score >= 55 ? 'Pronto, con giudizio' : score >= 35 ? 'Meglio andare piano' : 'Giornata di recupero';
    return '<div class="cxGauge" role="img" aria-label="Prontezza ' + score + ' su 100: ' + tone + '"><div class="ring"><svg viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="' + r + '" class="track"/><circle cx="55" cy="55" r="' + r + '" class="val" stroke-dasharray="' + (c * v) + ' ' + c + '" transform="rotate(-90 55 55)"/></svg><strong>' + score + '</strong></div><small><b>Prontezza</b>' + tone + '</small></div>';
  }
  // Il coach: un omino con la maglietta Runlog (lime, con il logo del sito sul petto)
  function mascot(cls) {
    return '<span class="' + cls + '" aria-hidden="true"><svg viewBox="0 0 64 64"><path class="m-shirt" d="M9 64c0-13 9-21 23-21s23 8 23 21z"/><path class="m-sleeve" d="M9 64c0-7 2-12 6-15l5 15zM55 64c0-7-2-12-6-15l-5 15z"/><path class="m-collar" d="M26 43.5l6 5 6-5"/><g transform="translate(26.4 50.6) scale(.5)"><path class="m-logo" d="m2 19 8-14h5L7 19zm9 0 8-14h4l-8 14z"/></g><rect class="m-skin" x="28" y="36" width="8" height="8" rx="3"/><circle class="m-skin" cx="18.4" cy="27" r="2.8"/><circle class="m-skin" cx="45.6" cy="27" r="2.8"/><circle class="m-skin" cx="32" cy="25" r="14"/><path class="m-hair" d="M18.5 22c0-9 6-14 13.5-14S45.5 13 45.5 22c-3-4-7-6-13.5-6S21.5 18 18.5 22z"/><path class="m-hair" d="M29 9.5c1.5-3.6 6.5-4.6 9.5-2.2-3 .2-5 1.2-6.2 3.2z"/><path class="m-band" d="M18.4 21.2c4-3.4 8.6-4.6 13.6-4.6s9.6 1.2 13.6 4.6l-.4 3.2c-4-3-8.4-4.2-13.2-4.2s-9.2 1.2-13.2 4.2z"/><circle class="m-eye" cx="26.5" cy="27.5" r="1.8"/><circle class="m-eye" cx="37.5" cy="27.5" r="1.8"/><circle class="m-cheek" cx="23" cy="31.5" r="2.2"/><circle class="m-cheek" cx="41" cy="31.5" r="2.2"/><path class="m-smile" d="M28.5 32q3.5 3.2 7 0"/></svg></span>';
  }
  function msgHTML(who, text, choice) {
    const buttons = choice ? '<div class="cxChoice"><button type="button" class="cxChip yes" data-force="yes">Sì, aumenta comunque</button><button type="button" class="cxChip" data-force="no">No, va bene così</button></div>' : '';
    const bubble = '<div class="cxMsg ' + who + '">' + esc(text).replace(/\n/g, '<br>') + buttons + '</div>';
    return who === 'coach' ? '<div class="cxLine coach">' + mascot('cxFace') + bubble + '</div>' : bubble;
  }
  function compactSteps(steps, custom) {
    const out = [];
    if (custom) return steps.slice();
    for (let i = 0; i < steps.length;) {
      const a = steps[i], b = steps[i + 1];
      if (a.type === 'run' && b && b.type === 'walk') {
        let n = 0, j = i;
        while (steps[j]?.type === 'run' && steps[j].sec === a.sec && steps[j + 1]?.type === 'walk' && steps[j + 1].sec === b.sec) { n++; j += 2 }
        const tail = steps[j]?.type === 'run' && steps[j].sec === a.sec && steps[j + 1]?.type !== 'fast';
        if (tail) { n++; j++ }
        if (n >= 2) { out.push({ group: true, n, run: a, walk: b, tail }); i = j; continue }
      }
      out.push(a); i++;
    }
    return out;
  }
  function stepsHTML(session) {
    return '<ol class="cxSteps">' + compactSteps(session.steps, session.custom).map(s => {
      if (s.group) return '<li class="grp"><span class="cxTag run">× ' + s.n + '</span><div><b>' + P.clock(s.run.sec) + ' corsa + ' + P.clock(s.walk.sec) + ' camminata</b><small>' + (s.tail ? 'L’ultima frazione di corsa finisce senza camminata. ' : '') + (s.run.note || 'Ritmo facile, da conversazione.') + '</small></div><span class="cxDur">' + (s.run.km ? kmShort(s.run.km) + '<small>a frazione</small>' : fmtTime(s.n * s.run.sec + (s.tail ? s.n - 1 : s.n) * s.walk.sec)) + '</span></li>';
      return '<li><span class="cxTag ' + s.type + '">' + ({ warm: 'Inizio', cool: 'Fine', run: 'Corsa', walk: 'Cammino', fast: 'Veloce' })[s.type] + '</span><div><b>' + esc(s.label) + '</b>' + (s.note ? '<small>' + esc(s.note) + '</small>' : '') + '</div><span class="cxDur">' + (s.km && s.type !== 'warm' && s.type !== 'cool' ? kmShort(s.km) + '<small>' + fmtTime(s.sec) + '</small>' : fmtTime(s.sec)) + '</span></li>';
    }).join('') + '</ol>';
  }
  const kmShort = k => k < 1 ? Math.round(k * 1000 / 50) * 50 + ' m' : P.kmText(Math.round(k * 10) / 10) + ' km';
  const runKm = s => s.steps.filter(x => x.type === 'run' || x.type === 'fast').reduce((a, x) => a + (x.km || 0), 0);
  const WISH_TEXT = { runMin: 'Più minuti di corsa', more: 'Correre di più', moreKm: 'Più km', moreTime: 'Più minuti', less: 'Seduta più corta', harder: 'Più intensa', easier: 'Più facile', lessWalk: 'Meno camminata', moreWalk: 'Più recupero', longerRuns: 'Frazioni più lunghe', fewerReps: 'Meno ripetizioni', insert: 'Un blocco in più', part: 'Una parte cambiata' };
  const wishText = w => w.type === 'custom' ? 'Seduta scritta da te (' + w.blocks.length + ' blocchi)' : w.type === 'km' ? String(w.km).replace('.', ',') + ' km' : w.type === 'min' ? w.min + ' minuti' : w.type === 'runMin' ? 'Almeno ' + w.min + ' minuti di corsa' : WISH_TEXT[w.type] || 'Modifica';
  function timeline(session) {
    return '<div class="cxBar" aria-hidden="true">' + session.steps.map(s => '<i class="' + s.type + '" style="flex:' + s.sec + '" title="' + esc(s.label) + ' ' + fmtTime(s.sec) + '"></i>').join('') + '</div><div class="cxLegend"><span class="run">Corsa</span><span class="walk">Camminata</span><span class="fast">Veloce</span><span class="warm">Riscaldamento e defaticamento</span></div>';
  }
  function ladder(p) {
    const st = CoachAnalysis.STAGES;
    return '<ol class="cxLadder">' + [1, 2, 3, 4, 5, 6].map(i => '<li class="' + (i < (p.stage || 0) ? 'done' : i === p.stage ? 'now' : '') + '"><span>' + i + '</span><div><b>' + st[i].name + '</b>' + (i === p.stage ? '<small>' + st[i].text + '</small>' : '') + '</div></li>').join('') + '</ol>';
  }
  function evidence(p) {
    if (p.empty) return '<p class="muted">Nessuna uscita ancora.</p>';
    const struct = a => a.structure === 'intervals' ? P.scheme(a.R, a.W, a.reps) : /continuous/.test(a.structure) ? 'Continua · ' + P.words(a.main) : a.structure === 'mixed' ? 'Corsa e cammino (stimato)' : 'Struttura non registrata';
    const exec = a => !a.exec.planned ? (a.source === 'gps' ? 'Ricostruita dal GPS' : '—') : (a.exec.runsCut || a.exec.walksLong ? P.describeExec(a) : 'Programma rispettato');
    return '<div class="cxTable" role="table">' + p.recent.slice(0, 10).map(a => '<button type="button" role="row" class="cxRow" data-run="' + esc(a.id) + '"><span role="cell"><b>' + P.dayLabel(a.date) + '</b><small>' + P.kmText(a.km) + ' km · ' + fmtTime(a.moving) + (a.group ? ' · gruppo' : '') + '</small></span><span role="cell">' + esc(struct(a)) + '<small>' + esc(exec(a)) + '</small></span><span role="cell" class="cxEff ' + (a.effort || '') + '">' + P.effortWord(a.effort) + '</span></button>').join('') + '</div>';
  }
  function chatHTML() {
    return chatLog.map(m => msgHTML(m.who, m.text, m.choice && pendingForce)).join('');
  }

  function render() {
    const { p, plan } = compute();
    const s = plan.session;
    if (!chatLog.length) chatLog.push({ who: 'coach', text: p.empty ? 'Ciao! Sono il tuo coach. Il diario è vuoto: ti ho preparato una prima uscita sicura. Chiedimi qualsiasi cosa sulla corsa.' : 'Ciao! Ho letto le tue ultime ' + p.recent.length + ' uscite. ' + plan.headline });
    const ins = P.insights(p);
    const app = document.getElementById('app');
    app.innerHTML = '<div class="cx">' +
      '<section class="cxHero"><div class="cxHeroMain"><span class="eyebrow"><i class="dot"></i> Runlog / Coach personale</span><h1>Il tuo <i>coach.</i></h1>' +
      '<div class="cxSay">' + mascot('cxAvatar') + '<p>' + esc(plan.headline) + '</p></div>' +
      '<div class="cxMeta"><span class="cxBadge">' + esc(plan.label) + '</span><span>⏱ ' + esc(plan.when.text) + '</span><span>Affidabilità ' + esc(plan.confidence.level) + '</span></div></div>' +
      '<div class="cxHeroSide">' + gauge(plan.readiness.score) + (p.empty ? '' : '<div class="cxStage"><small>Livello</small><b>' + p.stage + ' / 6</b><span>' + esc(p.stageInfo.name) + '</span></div>') + '</div></section>' +

      '<section class="panel cxCheck"><div class="cxCheckHead"><div><span class="eyebrow">Check-in di oggi</span><h2>Come arrivi a questa uscita?</h2></div><label class="cxGoal">Il tuo traguardo<select id="cxGoal">' + GOALS.map(g => '<option value="' + g[0] + '"' + (g[0] === state.goal ? ' selected' : '') + '>' + g[1] + '</option>').join('') + '</select></label></div>' +
      '<div class="cxRowChips"><small>Sensazioni</small><div>' + FEELINGS.map(f => chip('feeling', f[0], f[1], state.checkin.feeling)).join('') + '</div></div>' +
      '<div class="cxRowChips"><small>Tempo</small><div>' + BUDGETS.map(b => chip('budget', b[0], b[1], state.checkin.budget)).join('') + '</div></div>' +
      '<div class="cxRowChips"><small>Terreno</small><div>' + TERRAINS.map(t => chip('terrain', t[0], t[1], state.checkin.terrain)).join('') + '</div></div>' +
      '<div class="cxRowChips"><small>Indicazioni</small><div>' + chip('unit', 'time', 'In minuti', state.unit) + chip('unit', 'km', 'In km', state.unit) + '</div></div>' +
      (state.checkin.wish ? '<div class="cxRowChips"><small>Richiesta</small><div><span class="cxWish' + (plan.wishResult?.applied ? '' : ' off') + '">' + esc(wishText(state.checkin.wish)) + (plan.wishResult && !plan.wishResult.applied ? ' · non applicata' : '') + '</span><button type="button" class="cxChip" id="cxWishOff">Togli</button></div></div>' : '') + '</section>' +

      '<div class="cxGrid"><div class="cxCol">' +
      '<section class="panel cxSession"><div class="cxSessionHead"><span class="eyebrow">La prossima uscita</span><span class="cxBadge light">' + esc(plan.label) + '</span></div><h2>' + esc(plan.title) + '</h2>' +
      (s ? '<div class="cxNums">' + (plan.unit === 'km' ? '<div><small>Distanza</small><strong>' + P.kmText(s.km) + ' <small>km</small></strong></div><div><small>Di corsa</small><strong>' + P.kmText(runKm(s)) + ' <small>km</small></strong></div><div><small>Durata stimata</small><strong>' + fmtTime(s.total) + '</strong></div>' : '<div><small>Durata</small><strong>' + fmtTime(s.total) + '</strong></div><div><small>Distanza stimata</small><strong>' + P.kmText(s.km) + ' <small>km</small></strong></div><div><small>Di corsa</small><strong>' + fmtTime(s.run) + '</strong></div>') + '</div>' : '') +
      (plan.lever ? '<div class="cxLever"><span>' + esc(plan.lever.from) + '</span><b aria-label="diventa">→</b><span>' + esc(plan.lever.to) + '</span></div>' : '') +
      (s ? timeline(s) + stepsHTML(s) : '') +
      ((plan.notes || []).length ? '<div class="cxNotes">' + plan.notes.map(n => '<p>' + esc(n) + '</p>').join('') + '</div>' : '') +
      '<div class="cxActions">' + (s && plan.kind !== 'rest' ? '<button class="btn primary" id="cxLive">Avvia con il GPS ↗</button>' : '') + '<button class="btn" id="cxAskWhy">Perché questa seduta?</button></div></section>' +

      '<section class="panel"><span class="eyebrow">Il ragionamento</span><h2>Perché te la propongo</h2><ul class="cxWhy">' + (plan.reasons || []).map(r => '<li>' + esc(r) + '</li>').join('') + '</ul>' +
      (plan.readiness.notes.length ? '<p class="muted">Segnali di oggi: ' + esc(plan.readiness.notes.join(', ')) + '.</p>' : '') + '<p class="muted">' + esc(plan.confidence.text) + '</p></section>' +

      ((plan.ifHard || plan.ifGreat || (plan.watch || []).length) ? '<section class="panel"><span class="eyebrow">Durante la corsa</span><h2>Cosa tenere d’occhio</h2><ul class="cxWhy">' + (plan.watch || []).map(w => '<li>' + esc(w) + '</li>').join('') + '</ul><div class="cxIf">' + (plan.ifHard ? '<div class="hard"><b>Se diventa dura</b><p>' + esc(plan.ifHard) + '</p></div>' : '') + (plan.ifGreat ? '<div class="great"><b>Se va alla grande</b><p>' + esc(plan.ifGreat) + '</p></div>' : '') + '</div></section>' : '') +

      ((plan.roadmap || []).length ? '<section class="panel"><span class="eyebrow">Il percorso</span><h2>I prossimi passi</h2><ol class="cxRoad"><li class="now"><b>' + esc(plan.title) + '</b><small>Oggi · ' + esc(plan.label) + '</small></li>' + plan.roadmap.map(r => '<li><b>' + esc(r.title) + '</b><small>' + esc(r.condition) + ' · ' + esc(r.detail) + '</small></li>').join('') + '</ol>' +
        (plan.milestone ? '<div class="cxMilestone">' + (plan.milestone.done ? '🏁 Hai già raggiunto il traguardo: <b>' + esc(plan.milestone.text) + '</b>. Scegline uno nuovo nel check-in.' : '🏁 Traguardo: <b>' + esc(plan.milestone.text) + '</b>. Stima: circa <b>' + plan.milestone.sessions + ' uscite</b>, ' + plan.milestone.weeks + (plan.milestone.weeks === 1 ? ' settimana' : ' settimane') + ' con ' + plan.milestone.perWeek.toFixed(1).replace('.', ',') + ' uscite a settimana.') + '</div>' : '') + '<p class="muted">Il percorso si ricalcola dopo ogni corsa registrata: se un passo risulta duro, lo ripetiamo o torniamo indietro.</p></section>' : '') +
      '</div><div class="cxCol">' +

      '<section class="panel cxChat"><span class="eyebrow">Chiedi al coach</span><h2>Parliamone</h2><div class="cxLog" id="cxLog" aria-live="polite">' + chatHTML() + '</div>' +
      '<div class="cxSuggest">' + CoachChat.SUGGESTIONS.map(q => '<button type="button" class="cxChip" data-ask="' + esc(q) + '">' + esc(q) + '</button>').join('') + '</div>' +
      '<form id="cxForm" class="cxForm"><input id="cxInput" autocomplete="off" maxlength="200" placeholder="Scrivi una domanda… es. «ho solo 25 minuti»" aria-label="Domanda per il coach"><button class="btn primary" aria-label="Invia">↑</button></form></section>' +

      (p.empty ? '' : '<section class="panel"><span class="eyebrow">Il tuo livello</span><h2>Dove sei arrivato</h2>' + ladder(p) + '</section>') +
      (ins.length ? '<section class="panel"><span class="eyebrow">Analisi</span><h2>Cosa vedo nei tuoi dati</h2><ul class="cxInsights">' + ins.map(i => '<li class="' + i.tone + '">' + esc(i.text) + '</li>').join('') + '</ul></section>' : '') +
      (p.empty ? '' : '<details class="panel cxEvidence"><summary><span class="eyebrow">Le uscite che ho analizzato</span></summary>' + evidence(p) + '</details>') +
      '</div></div><p class="cxDisclaimer muted">Il coach ragiona sui dati del tuo diario e su principi di allenamento prudenti. Non sostituisce il parere di un medico: in caso di dolore, fermati.</p></div>';
    bind(plan, p);
  }

  function bind(plan, p) {
    const app = document.getElementById('app');
    app.querySelectorAll('[data-feeling]').forEach(b => b.onclick = () => { state.checkin.feeling = b.dataset.feeling; save(); rerender() });
    app.querySelectorAll('[data-budget]').forEach(b => b.onclick = () => { state.checkin.budget = +b.dataset.budget; save(); rerender() });
    app.querySelectorAll('[data-terrain]').forEach(b => b.onclick = () => { state.checkin.terrain = b.dataset.terrain; save(); rerender() });
    app.querySelectorAll('[data-unit]').forEach(b => b.onclick = () => { state.unit = b.dataset.unit; save(); rerender() });
    const wishOff = app.querySelector('#cxWishOff'); if (wishOff) wishOff.onclick = () => { delete state.checkin.wish; save(); rerender() };
    app.querySelector('#cxGoal').onchange = e => { state.goal = e.target.value; save(); rerender() };
    app.querySelectorAll('[data-run]').forEach(b => b.onclick = () => openRun(b.dataset.run));
    const live = app.querySelector('#cxLive');
    if (live) live.onclick = () => {
      if (liveState) { toast('C’è già una registrazione GPS in corso: terminala o scartala prima.'); go('live'); return }
      coachLivePlan = plan.session.live; go('live'); toast('Ho caricato la seduta negli intervalli guidati.');
    };
    app.querySelector('#cxAskWhy').onclick = () => ask('Perché questa seduta?');
    app.querySelectorAll('[data-ask]').forEach(b => b.onclick = () => ask(b.dataset.ask));
    app.querySelectorAll('[data-force]').forEach(b => b.onclick = () => ask(b.dataset.force === 'yes' ? 'Sì, aumenta comunque' : 'No, va bene così'));
    app.querySelector('#cxForm').onsubmit = e => { e.preventDefault(); const i = app.querySelector('#cxInput'); if (i.value.trim()) ask(i.value.trim()); i.value = '' };
    const log = app.querySelector('#cxLog'); log.scrollTop = log.scrollHeight;
  }
  function rerender() { const y = window.scrollY; render(); window.scrollTo(0, y) }
  let busy = false;
  // il coach ha frenato un aumento e ha chiesto «vuoi aumentare comunque?»: qui c'è la richiesta in attesa di risposta
  let pendingForce = null;
  // le versioni precedenti della proposta, per «torna alla proposta di prima»
  const undoStack = [];
  const snapshot = () => { undoStack.push(JSON.stringify({ checkin: state.checkin, goal: state.goal, unit: state.unit, treadmillRef: state.treadmillRef })); if (undoStack.length > 20) undoStack.shift() };
  function forceAnswer(text) {
    const yes = pendingForce, t = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
    pendingForce = null;
    chatLog.push({ who: 'me', text });
    if (/^(si|ok|certo|confermo|aumenta|vai|procedi|fallo)\b/.test(t)) {
      snapshot(); state.checkin.wish = { ...yes, force: true }; state.checkin.budget = 0; save();
      const { plan } = compute(), r = plan.wishResult;
      chatLog.push({ who: 'coach', text: 'Va bene, la decisione è tua. ' + (r && r.applied ? 'Ecco cosa cambia: ' + r.text : 'Ho aggiornato la proposta qui sopra.') + (plan.session ? '\n\nOra la seduta dura ' + Math.round(plan.session.total / 60) + ' minuti, di cui ' + Math.round(plan.session.run / 60) + ' di corsa.' : '') });
    } else chatLog.push({ who: 'coach', text: 'Perfetto, teniamo la versione prudente. Se oggi va bene, alla prossima uscita aumento io.' });
    rerender();
  }
  function ask(text) {
    if (busy) return;
    if (pendingForce) {
      const t = text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
      if (/^(si|ok|certo|confermo|aumenta|vai|procedi|fallo|no|lascia|va bene cosi|meglio di no|non importa)\b/.test(t)) return forceAnswer(text);
      pendingForce = null;
    }
    busy = true;
    const log = document.getElementById('cxLog');
    chatLog.push({ who: 'me', text });
    log.insertAdjacentHTML('beforeend', msgHTML('me', text) + '<div class="cxLine coach">' + mascot('cxFace') + '<div class="cxMsg coach typing"><i></i><i></i><i></i></div></div>');
    log.scrollTop = log.scrollHeight;
    const { p, plan } = compute();
    const answer = CoachChat.reply(text, { p, plan });
    setTimeout(() => {
      busy = false;
      if (answer.set) {
        const set = answer.set;
        // «torna alla proposta di prima»: ripristino lo stato prima dell'ultima modifica
        if (set.undo) {
          const prev = undoStack.pop();
          let msg = 'Non ho una proposta precedente in questa conversazione. Se vuoi tornare a quella calcolata da me, scrivi «annulla».';
          if (prev) { Object.assign(state, JSON.parse(prev)); save(); const pl = compute().plan; msg = 'Ecco, sono tornato alla proposta di prima: ' + pl.title + (pl.session ? ' (' + Math.round(pl.session.total / 60) + ' minuti, di cui ' + Math.round(pl.session.run / 60) + ' di corsa).' : '.') }
          pendingForce = null; chatLog.push({ who: 'coach', text: msg }); rerender(); return;
        }
        if (Object.keys(set).some(k => k !== 'refresh')) snapshot();
        // una durata chiesta sostituisce i «minuti a disposizione» salvati prima. Un limite di tempo invece non cancella
        // la richiesta: se è più corto la seduta si accorcia, se è più lungo non cambia niente.
        const DUR = ['min', 'runMin', 'more', 'moreTime', 'moreKm', 'km', 'longerRuns', 'part'];
        if (set.wish && DUR.includes(set.wish.type)) state.checkin.budget = 0;
        if ('budget' in set) state.checkin.budget = set.budget;
        // se oggi hai già scelto di aumentare comunque, la nuova richiesta di durata vale allo stesso modo
        // ma solo fino a quanto avevi accettato: più minuti di corsa di quelli confermati vanno richiesti di nuovo
        const pw = state.checkin.wish;
        if (set.wish && pw?.force && (['min', 'more', 'moreTime', 'moreKm', 'longerRuns'].includes(set.wish.type) || (set.wish.type === 'runMin' && pw.type === 'runMin' && set.wish.min <= pw.min))) set.wish = { ...set.wish, force: true };
        if ('feeling' in set) state.checkin.feeling = set.feeling;
        if ('terrain' in set) state.checkin.terrain = set.terrain;
        if ('goal' in set) state.goal = set.goal;
        if ('unit' in set) state.unit = set.unit;
        if ('treadmillRef' in set) state.treadmillRef = set.treadmillRef;
        if ('incline' in set) {
          if (set.incline == null) delete state.checkin.incline;
          else {
            // { warm: 5, cool: 5 } si somma alle pendenze chieste prima; null riporta quella parte al consiglio del coach
            const old = state.checkin.incline, prev = Number.isFinite(old) ? { run: old, fast: old } : old && typeof old === 'object' ? old : {};
            const next = { ...prev, ...(Number.isFinite(set.incline) ? { run: set.incline, fast: set.incline } : set.incline) };
            Object.keys(next).forEach(k => { if (next[k] == null) delete next[k] });
            if (Object.keys(next).length) state.checkin.incline = next; else delete state.checkin.incline;
          }
        }
        if ('variant' in set) state.checkin.variant = (state.checkin.variant || 0) + set.variant;
        const prevWish = state.checkin.wish;
        // un blocco aggiunto si somma alla modifica già fatta (durata, ritmo…), non la sostituisce
        // lo stesso vale per una parte cambiata (riscaldamento, defaticamento, corsa): si somma a tutto quello di prima
        if (set.wish?.type === 'insert' && prevWish) { const b = prevWish.type === 'insert' ? prevWish.base : prevWish; if (b) set.wish = { ...set.wish, base: b } }
        if (set.wish?.type === 'part' && prevWish) set.wish = { ...set.wish, base: prevWish };
        if ('wish' in set) { if (set.wish) state.checkin.wish = set.wish; else delete state.checkin.wish }
        // una richiesta che oggi non posso applicare non deve cancellare quella di prima, che era applicata
        let kept = null, refused = null;
        if (set.wish && prevWish) { const r = compute().plan.wishResult; if (r && !r.applied) { refused = r; state.checkin.wish = prevWish; const r0 = compute().plan.wishResult; if (r0 && r0.applied) kept = r0; else state.checkin.wish = set.wish } }
        save();
        // la risposta dice anche cosa è cambiato davvero nella seduta (o perché no)
        let text = answer.text;
        if ('budget' in set && set.budget) { const pl = compute().plan; if (pl.session && pl.session.total <= set.budget * 60 && !(pl.notes || []).some(n => /adattato la seduta/.test(n))) text = 'La seduta di oggi dura già ' + Math.round(pl.session.total / 60) + ' minuti, quindi sta nei tuoi ' + set.budget + ' minuti: non la accorcio. Se invece volevi correre di più, scrivimi per esempio «vorrei almeno ' + set.budget + ' minuti di corsa».' }
        if (set.wish && kept) { const pl = compute().plan; text = 'Questa richiesta oggi non la applico: ' + refused.text + '\n\nTengo quella di prima (' + kept.label + '): ' + kept.text + '\n\nLa seduta resta di ' + Math.round(pl.session.total / 60) + ' minuti.'; if (refused.canForce) { text += '\n\nVuoi aumentare comunque?'; pendingForce = set.wish } }
        else if (set.wish) {
          const r = compute().plan.wishResult;
          if (r && r.caution) text = 'Va bene, ma sii prudente: ' + r.caution + '.\n\nEcco cosa cambia: ' + r.text;
          else if (r) text += '\n\n' + (r.applied ? 'Ecco cosa cambia: ' : 'Però: ') + r.text;
          if (r && r.canForce) { text += '\n\nVuoi aumentare comunque?'; pendingForce = set.wish }
        }
        else if ('incline' in set) { const pl = compute().plan; text += pl.incline ? '\n\n' + pl.incline.text : '\n\nLa pendenza vale per le sedute sul tapis roulant: quando scegli «Tapis roulant» come terreno la trovi in ogni blocco.' }
        else if (set.terrain || set.variant) { const pl = compute().plan; if (pl.session) text += '\n\nLa mia proposta: ' + pl.title.replace(/^Tapis roulant: /, '') + ' (' + Math.round(pl.session.total / 60) + ' minuti con riscaldamento e defaticamento, circa ' + P.kmText(pl.session.km) + ' km).' }
        chatLog.push({ who: 'coach', text, choice: !!pendingForce });
        rerender();
      } else if (document.getElementById('cxLog')) {
        chatLog.push({ who: 'coach', text: answer.text });
        const l = document.getElementById('cxLog'); l.querySelector('.typing')?.parentElement.remove();
        l.insertAdjacentHTML('beforeend', msgHTML('coach', answer.text)); l.scrollTop = l.scrollHeight;
      }
    }, 450 + Math.min(900, answer.text.length * 3));
  }
  function show() { state = load(); render() }
  return { show, teaser };
})();
function showCoach() { RunCoach.show() }
