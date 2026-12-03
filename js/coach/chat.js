// Runlog · Coach — conversazione: interpreta la domanda e risponde con i dati dell'atleta.
'use strict';
const CoachChat = (() => {
  const P = () => CoachPlanner;
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  const SUGGESTIONS = [
    'Perché questa seduta?', 'Vorrei correre più km', 'Preferisco le sedute in km', 'Meno camminata', 'Quando potrò correre senza camminare?', 'Come sto andando?', 'Ho solo 20 minuti', 'Oggi sono stanco',
    'Posso provare uno sprint?', 'Devo ripetere la stessa seduta?', 'Quante volte a settimana devo correre?', 'Che ritmo devo tenere?', 'Fra quanto arrivo a 5 km?'
  ];
  // ogni intento: parole chiave (regex sul testo normalizzato) e risposta
  const INTENTS = [
    { id: 'variant', re: /\b(un altra|altra) (proposta|seduta|struttura|opzione|idea|variante)|qualcos altro|qualcosa di diverso|(cambia|varia|cambiami) (la )?(seduta|proposta|struttura)|non mi piace|diversa|alternativa/, answer: variant },
    { id: 'reset', re: /annull|torna\w* (alla|come|indietro)|proposta (originale|iniziale)|come (era )?prima|lascia (decidere|fare) (a te|al coach)|decidi tu/, answer: reset },
    { id: 'pain', re: /dolor|male a|fa male|infortun|tendin|ginocch|caviglia|stinc|polpacc|fascite|anca|schiena/, answer: pain },
    { id: 'budget', re: /(\d{1,3})\s*(min|minuti|')|poco tempo|di fretta|mezz ?ora|un ora/, answer: budget },
    { id: 'tired', re: /stanc|distrutt|scarico|senza energ|pesant|dormito (male|poco)|sonno|indolenz|dolori muscolari|dolorante|acido latt/, answer: tired },
    { id: 'great', re: /in forma|carico|benissimo|alla grande|pieno di energ|mi sento bene/, answer: great },
    { id: 'why', re: /perche|motiv|spiega|come mai|ragion/, answer: why },
    { id: 'continuous', re: /senza (camminar|fermar|pause)|corsa continua|tutta di fila|eliminare la cammin|togliere la cammin|correre di fila|non camminare/, answer: continuous },
    { id: 'distance', re: /(\d{1,2})\s*km|cinque chilometri|dieci chilometri|mezza maratona|maratona|gara/, answer: distance },
    { id: 'progress', re: /come sto andando|progress|miglior|andamento|stato|livello|a che punto/, answer: progress },
    { id: 'sprint', re: /sprint|scatt|allung|veloc|ripetut|fartlek|piu forte|piu veloce/, answer: sprint },
    { id: 'repeat', re: /ripet|stessa seduta|stesso allenamento|uguale|di nuovo/, answer: repeat },
    { id: 'pace', re: /ritmo|passo|lento|piano|troppo forte|andatura|min\/km/, answer: pace },
    { id: 'frequency', re: /quante volte|frequenz|ogni quanto|giorni di riposo|riposare|tutti i giorni|due giorni di fila|di fila/, answer: frequency },
    { id: 'breath', re: /fiato|respir|affann|fiatone|milza|fitta/, answer: breath },
    { id: 'walk', re: /cammin|recuper/, answer: walkQ },
    { id: 'weather', re: /caldo|freddo|pioggia|piove|vento|estate|inverno|neve/, answer: weather },
    { id: 'food', re: /mangi|colazion|digiun|acqua|bere|idrata|integrat/, answer: food },
    { id: 'warm', re: /riscald|stretching|allungament|defatic|mobilita/, answer: warm },
    { id: 'shoes', re: /scarp|abbigliam|vestit/, answer: shoes },
    { id: 'weight', re: /peso|dimagr|calori|grasso/, answer: weight },
    { id: 'last', re: /ultima (corsa|uscita|volta)|com e andata|ieri come|l altra volta/, answer: lastRun },
    { id: 'motivation', re: /non ho voglia|voglia di correre|motivaz|pigr|svogliat|annoiat|noia/, answer: motivation },
    { id: 'week', re: /settiman|programma|piano di allenamento|tabella/, answer: week },
    { id: 'plan', re: /cosa (faccio|devo fare)|prossim|oggi|domani|allenamento|seduta|consigl/, answer: plan },
    { id: 'hello', re: /^(ciao|ehi|buongiorno|buonasera|salve|hey)\b/, answer: hello },
    { id: 'thanks', re: /grazie|perfetto|ottimo|ok\b|va bene/, answer: thanks },
  ];
  // ——— richieste che modificano la seduta (più km, meno camminata, in km invece che in minuti…) ———
  const KM = /\b(km|kilometr\w*|chilometr\w*|kilometr\w*|distanz\w*|strada)\b/, TIME = /\b(minut\w*|tempo|tempi|durata|ore|ora)\b/;
  const WANT = /\b(voglio|vorrei|volevo|preferire\w*|preferisco|farei|correrei|fammi|dammi|mettimi|proponimi|oggi|posso|potrei|proviamo|provare|metti|aggiungi|puoi)\b/;
  function unitOf(t) {
    // la negazione decide: «a tempo, non in km» → minuti; «in km, non a tempo» → km
    if (/\bnon (a|di|in|per) (km|kilom|chilom|distanz)/.test(t)) return 'time';
    if (/\bnon (a|di|in|per) (tempo|tempi|minuti)/.test(t)) return 'km';
    if (/in termini di (km|kilom|chilom|distanz)|\b(a|in) (km|kilometri|chilometri)\b|ragion\w* (in|a|per) (km|kilom|chilom|distanz)|non (a|di|in|per) (tempo|tempi|minuti)|preferisc\w* (i |la )?(km|kilom|chilom|distanz)|misur\w* (in|a) (km|kilom|chilom)|(km|kilometri|chilometri|distanza),? non (il |i |a )?(tempo|tempi|minuti)/.test(t)) return 'km';
    if (/in termini di (tempo|minuti)|\ba tempo\b|\bin minuti\b|non (a|di|in|per) (km|kilom|chilom|distanz)|preferisc\w* (il |i )?(tempo|minuti)|(tempo|minuti),? non (i |a )?(km|kilom|chilom)/.test(t)) return 'time';
    return null;
  }
  function wishOf(t) {
    if (/\bnon\b[^.]{0,20}\b(di piu|piu (km|minuti|lung|forte|intens))/.test(t)) return null;
    const asks = /quando|fra quanto|tra quanto|riuscir|sar(o|ei) pronto|arrivo a|arrivare a/.test(t);
    let m;
    if (!asks && (m = t.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(km|kilom|chilom)/)) && WANT.test(t)) return { type: 'km', km: +m[1].replace(',', '.') };
    if (!asks && (m = t.match(/(\d{1,3})\s*(min|minuti|')/)) && WANT.test(t) && !/\b(solo|soltanto|massimo|al massimo|non piu di|a disposizione|ho \d)/.test(t)) return { type: 'min', min: +m[1] };
    if (/(meno|ridur\w*|accorc\w*|togli\w*|diminu\w*) (la |le |di )?cammin|cammin\w* (di )?meno|camminat\w* piu cort|recuper\w* piu cort/.test(t)) return { type: 'lessWalk' };
    if (/(piu|allung\w*|aument\w*) (la |le |di )?(cammin|recuper)|cammin\w* di piu|(camminat|recuper)\w* piu lung/.test(t)) return { type: 'moreWalk' };
    if (/frazion\w* (di corsa )?piu lung|(allung|aument)\w* (le |la )?frazion|blocchi piu lung|piu a lungo di fila|corr\w* piu a lungo senza/.test(t)) return { type: 'longerRuns' };
    if (/meno (ripetiz|serie|giri|blocchi)/.test(t)) return { type: 'fewerReps' };
    if (/piu (facile|legger|tranquill|soft|blanda|calma)|meno (intens|dur|fatic|impegnativ)|alleggerisc|alleggerir|ammorbid|semplific|vacci piano|andiamoci piano/.test(t)) return { type: 'easier' };
    if (/piu (intens|impegnativ|tost|dura|sfidant|cattiv)|alza\w* l intensita|aument\w* l intensita|(seduta|allenamento|uscita) piu (veloce|forte)|qualcosa di piu (veloce|forte)/.test(t)) return { type: 'harder' };
    if (/(meno|ridur\w*|accorc\w*|abbass\w*|diminu\w*) (i |il |la |le |di )?(km|kilom|chilom|minuti|tempo|corsa|ripetiz|distanz|volume|durata)|piu cort|\bdi meno\b|corr\w* meno|fare meno/.test(t)) return { type: 'less' };
    if (/\bdi piu\b|piu (km|kilom|chilom|minuti|tempo|corsa|distanz|strada|lung|lontan|volume|ripetiz|a lungo)|(aument|allung|alz)\w* (i |il |la |le )?(km|kilom|chilom|minuti|tempo|corsa|distanz|volume|durata|seduta|allenamento)|correr\w* piu\b|fare piu\b|farne di piu|mi sembra poco|e poco|troppo (facile|poco|cort)|potrei fare (di )?piu|posso fare (di )?piu/.test(t)) {
      if (asks) return null;
      return { type: KM.test(t) ? 'moreKm' : TIME.test(t) ? 'moreTime' : 'more' };
    }
    return null;
  }
  const TERRAIN_RE = [['treadmill', /tapis|tapirulan|tappeto (mobile|da corsa)|treadmill|palestra|al chiuso/], ['track', /\b(in|sulla|alla) pista\b|pista di atletica|campo di atletica|stadio/], ['hills', /salit|collin|montagn|sterrat|trail|dislivell|sentier|bosco/], ['flat', /in piano|pianeggiant|lungomare|in citta|ciclabile|asfalto|al parco/]];
  const GOAL_RE = [['10k', /10 ?km|dieci (km|chilom)/], ['5k', /5 ?km|cinque (km|chilom)/], ['run30', /30 minuti|mezz ?ora (di fila|senza)/], ['faster', /piu veloc|velocita|migliorare il (tempo|ritmo)/], ['fitness', /forma|salute|dimagr|benesser|senza fretta/]];
  // seduta scritta a parole, in una frase o in elenco: «5 minuti a 8 min/km, 10 a 12 min/km, altri 5 a 8min/km»,
  // «10 minuti camminata 10:00/km», «20 min a 7,5 km/h», «2 km a 7:30/km». Ogni ritmo prende la durata scritta prima di lui.
  // Una riga di totale («totale 4 km - 30:42 -> 7:40/km») non è un blocco: serve solo come controllo.
  const PACE_RE = /(\d{1,2}(?:[:.,]\d{1,2})?)\s*(min\s*(?:\/|al|per|a)\s*(?:km|chilom\w*|kilom\w*)|\/\s*km|al km|km\s*\/?\s*h\b|kmh|km all ora|all ora)/g;
  function paceOf(raw, unit) {
    if (/h|ora/.test(unit)) { const v = +raw.replace(',', '.'); return v >= 3 && v <= 25 ? 3600 / v : 0 }
    const [a, b] = raw.split(/[:.,]/), pace = +a * 60 + (b === undefined ? 0 : b.length === 1 ? +b * 6 : +b);
    return pace >= 150 && pace <= 1200 ? pace : 0;
  }
  function blocksOf(t) {
    const out = [], total = {};
    let from = 0;
    for (const m of t.matchAll(PACE_RE)) {
      const before = t.slice(from, m.index); from = m.index + m[0].length;
      const pace = paceOf(m[1], m[2]); if (!pace) continue;
      if (/total|in tutto|media|complessiv|riepilog/.test(before)) {
        const km = before.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(km|chilom|kilom)/), tm = before.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
        if (km) total.km = +km[1].replace(',', '.');
        if (tm) total.sec = tm[3] ? +tm[1] * 3600 + +tm[2] * 60 + +tm[3] : +tm[1] * 60 + +tm[2];
        total.pace = Math.round(pace); continue;
      }
      // durata: minuti («10 minuti», «10'», o solo «10»), oppure una distanza («2 km»)
      const d = before.match(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(min\w*|km\b|chilom\w*|kilom\w*)?/);
      if (!d) continue;
      const n = +d[1].replace(',', '.'), sec = d[2] && /^(km|chilom|kilom)/.test(d[2]) ? n * pace : n * 60;
      if (!(sec >= 30 && sec <= 3 * 3600)) continue;
      const kind = /cammin|passeggi|walk/.test(before) ? 'walk' : /corsett|jog|trott|lent/.test(before) ? 'jog' : /corsa|corr|run|sprint|veloc|ripetut/.test(before) ? 'run' : null;
      out.push({ sec: Math.round(sec), pace: Math.round(pace), ...(kind ? { kind } : {}) });
    }
    if (out.length && (total.km || total.sec)) out.total = total;
    return out;
  }
  // la seduta raccontata è già stata fatta: diventa il riferimento per il tapis roulant
  const PAST_RE = /ultima volta|l altra volta|ho fatto|avevo fatto|ho corso|ieri|la scorsa|di solito|solitamente|faccio sempre|l ultima seduta/;
  function reference(t, blocks) {
    const walk = b => b.kind === 'walk' || (!b.kind && b.pace >= 540), mins = s => Math.round(s / 60);
    const ws = blocks.filter(walk), rs = blocks.filter(b => !walk(b));
    const km = blocks.reduce((a, b) => a + b.sec / b.pace, 0), sec = blocks.reduce((a, b) => a + b.sec, 0);
    const speed = pace => (Math.round(36000 / pace) / 10).toLocaleString('it-IT') + ' km/h';
    let text = 'Ricevuto, la salvo come tua seduta di riferimento in palestra: ' + mins(sec) + ' minuti, circa ' + P().kmText(km) + ' km';
    const tot = blocks.total;
    if (tot && tot.km && Math.abs(tot.km - km) > .3) text += ' (tu indichi ' + P().kmText(tot.km) + ' km: tengo buono il tuo totale, la differenza viene da arrotondamenti di velocità)';
    text += '. ';
    if (rs.length) text += 'Di corsa ' + mins(rs.reduce((a, b) => a + b.sec, 0)) + ' minuti: ' + rs.map(b => mins(b.sec) + '′ a ' + P().paceText(b.pace) + ' (' + speed(b.pace) + ')').join(', ') + '. ';
    if (ws.length) text += 'Camminata ' + mins(ws.reduce((a, b) => a + b.sec, 0)) + ' minuti tra ' + P().paceText(Math.min(...ws.map(b => b.pace))) + ' e ' + P().paceText(Math.max(...ws.map(b => b.pace))) + '. ';
    const fast = rs.length > 1 && Math.min(...rs.map(b => b.pace)) < Math.max(...rs.map(b => b.pace)) * .88;
    if (fast) text += 'Il blocco a ' + P().paceText(Math.min(...rs.map(b => b.pace))) + ' è un ritmo davvero sostenuto: lo tengo come tuo ritmo veloce, da usare poco e con recuperi. ';
    text += 'Da adesso le proposte sul tapis roulant partono dai tuoi ritmi, non da quelli stimati all’aperto. Se vuoi che conti anche nel carico settimanale, registrala nel diario.';
    return { text, set: { treadmillRef: { blocks: blocks.map(b => ({ ...b })), total: tot || null, date: dayKey(new Date()) }, terrain: 'treadmill' } };
  }
  function custom(t, blocks, ctx) {
    const tr = TERRAIN_RE.find(([, re]) => re.test(t));
    const set = { wish: { type: 'custom', blocks } };
    if (tr) set.terrain = tr[0];
    const list = blocks.map(b => P().words(b.sec) + ' a ' + P().paceText(b.pace) + ' (' + (Math.round(36000 / b.pace) / 10).toLocaleString('it-IT') + ' km/h)').join(', poi ');
    return { text: 'Ricevuto, la imposto come l’hai scritta' + (tr ? ', ' + { treadmill: 'sul tapis roulant', track: 'in pista', hills: 'su percorso collinare', flat: 'in piano' }[tr[0]] : '') + ': ' + list + '. La trovi qui sopra, pronta da avviare.', set };
  }
  function reply(text, ctx) {
    const t = norm(text);
    const blocks = blocksOf(t);
    if (blocks.length && PAST_RE.test(t) && (blocks.length >= 2 || TERRAIN_RE[0][1].test(t))) return reference(t, blocks);
    if (blocks.length) return custom(t, blocks, ctx);
    // obiettivo, terreno e "oggi salto" cambiano il check-in
    if (/\b(obiettivo|traguardo|punto a|il mio scopo|vorrei arrivare|voglio arrivare)\b/.test(t)) { const g = GOAL_RE.find(([, re]) => re.test(t)); if (g) return goalSet(g[0]) }
    { const tr = TERRAIN_RE.find(([, re]) => re.test(t)); if (tr && !wishOf(t) && !/\b(dolor|male)\b/.test(t)) return terrainSet(tr[0], ctx) }
    if (/oggi (non (corro|esco|mi alleno|ce la faccio)|salto|riposo|passo)|salto (l uscita|la corsa|oggi)|non ho voglia di (uscire|correre) oggi/.test(t)) return { text: 'Va bene: oggi riposo. Ho messo il check-in su «Voglio riposare». Un giorno libero non cancella niente, anzi: il corpo si adatta proprio mentre recupera. Domani rivaluto la proposta.', set: { feeling: 'stop' } };
    const unit = unitOf(t), wish = wishOf(t);
    if (unit || wish) return preference(t, unit, wish, ctx);
    const intent = INTENTS.find(i => i.re.test(t));
    if (!intent) return { text: fallback(ctx) };
    return intent.answer(t, ctx);
  }

  // ——— risposte ———
  const WISH_ASK = { more: 'correre un po’ di più', moreKm: 'fare più km', moreTime: 'correre più minuti', less: 'fare meno', harder: 'una seduta più intensa', easier: 'una seduta più facile', lessWalk: 'camminare meno', moreWalk: 'recuperare di più camminando', longerRuns: 'frazioni di corsa più lunghe', fewerReps: 'meno ripetizioni' };
  function preference(t, unit, wish, { p }) {
    const set = {}, parts = [];
    if (unit) { set.unit = unit; parts.push(unit === 'km' ? 'd’ora in poi ragiono in chilometri, le sedute te le indico in km, con il tempo solo come riferimento' : 'd’ora in poi ti indico le sedute a tempo, in minuti') }
    if (wish) {
      set.wish = wish;
      parts.push(wish.type === 'km' ? 'oggi provo a portarti a ' + String(wish.km).replace('.', ',') + ' km' : wish.type === 'min' ? 'oggi imposto la seduta su circa ' + wish.min + ' minuti' : 'per oggi ' + (unit ? 'cerco di farti ' : 'vuoi ') + WISH_ASK[wish.type]);
    }
    let text = 'Capito. ' + parts.map(x => x[0].toUpperCase() + x.slice(1)).join('. ') + '.';
    if (wish && unit === 'km' && wish.type === 'more') set.wish = { type: 'moreKm' };
    if (wish) text += ' Ho ricalcolato la proposta qui sopra.';
    else text += ' La proposta qui sopra è già aggiornata.';
    if (!p.empty && unit === 'km' && p.stage <= 3) text += ' Finché alterni corsa e camminata gli intervalli restano a tempo, ma ti dico quanti metri sono.';
    return { text, set };
  }
  function variant(t, { plan }) { if (!plan.treadmillVariant) return { text: 'Strutture alternative le preparo per il tapis roulant (dimmi «sono sul tapis roulant»). Qui puoi chiedermi di cambiare la seduta: più facile, più intensa, frazioni più lunghe, meno camminata, più km, oppure scrivimi tu i blocchi.' }; return { text: plan.treadmillVariant && plan.treadmillVariant.count < 2 ? 'Per il tuo livello di oggi questa è l’unica struttura che ti consiglio sul tapis roulant. Se vuoi, scrivimi tu i blocchi (es. «6 minuti a 7:30/km, 3 a 12:00/km, 6 a 7:30/km»).' : 'Ecco un’altra struttura.', set: { variant: 1 } } }
  function reset() { return { text: 'Fatto: ho tolto la richiesta di oggi e torno alla proposta che avevo calcolato io.', set: { wish: null } } }
  function goalSet(goal) {
    const names = { '10k': 'arrivare ai 10 km', '5k': 'correre 5 km', run30: 'correre 30 minuti senza fermarti', faster: 'diventare più veloce', fitness: 'stare in forma, senza fretta' };
    return { text: 'Segnato: il tuo traguardo è ' + names[goal] + '. Da adesso il percorso e le stime puntano lì.', set: { goal } };
  }
  function terrainSet(terrain, { plan }) {
    const names = { treadmill: 'tapis roulant', track: 'pista', hills: 'percorso collinare', flat: 'percorso in piano' };
    const tips = {
      treadmill: 'Sul tapis roulant metti la pendenza all’1% (compensa l’assenza di vento), imposta le velocità indicate nella seduta, una per blocco. Tieni una bottiglia vicino: al chiuso si suda di più. Il GPS del telefono lì non misura la distanza, quindi registra a mano i km che segna il tapis roulant.',
      track: 'In pista un giro in prima corsia è 400 m: comodo per contare i km. Corri in senso antiorario e lascia libera la prima corsia a chi va più veloce.',
      hills: 'In salita accorcia il passo e conta lo sforzo, non il ritmo; se serve cammina. In discesa lasciati andare senza frenare né spingere.',
      flat: 'Perfetto per tenere un ritmo regolare.'
    };
    return { text: 'Ok, ' + names[terrain] + ': ho aggiornato il check-in e adattato le indicazioni della seduta. ' + tips[terrain], set: { terrain } };
  }
  function lastRun(t, { p }) {
    if (p.empty) return { text: 'Non hai ancora registrato uscite.' };
    const a = p.last;
    const struct = a.structure === 'intervals' ? P().scheme(a.R, a.W, a.reps) : /continuous/.test(a.structure) ? 'corsa continua' : 'corsa e camminata';
    let s = 'L’ultima uscita (' + P().dayLabel(a.date).toLowerCase() + '): ' + P().kmText(a.km) + ' km in ' + fmtTime(a.moving) + ', ' + struct + ', segnata «' + P().effortWord(a.effort).toLowerCase() + '». ';
    if (a.exec?.planned) s += a.exec.runsCut || a.exec.walksLong ? 'Rispetto al programma: ' + P().describeExec(a) + '. ' : 'Hai rispettato il programma. ';
    if (a.fade > .06) s += 'Nella seconda parte hai rallentato: la prossima volta parti un po’ più piano. ';
    else if (a.fade !== null && a.fade < -.03) s += 'Hai chiuso più forte di come hai iniziato: ottimo segno. ';
    return { text: s + 'Da lì nasce la proposta di oggi.' };
  }
  function motivation(t, { plan }) { return { text: 'Succede a tutti. Due trucchi: decidi solo di uscire e fare i primi 10 minuti (quasi sempre poi continui), e prepara le scarpe in vista. Se proprio non va, la seduta di oggi si può accorciare: dimmi «ho solo 20 minuti». Una corsa corta vale più di una saltata.' } }
  function week(t, { p, plan }) {
    if (p.empty) return { text: 'Questa settimana: 3 uscite a giorni alterni, partendo dalla prima che ti ho proposto.' };
    const steps = [plan.title, ...(plan.roadmap || []).slice(0, 2).map(r => r.title)];
    return { text: 'Per questa settimana: 3 uscite a giorni alterni (' + plan.when.text.toLowerCase() + ' la prima).\n' + steps.map((x, i) => '• ' + (i ? 'Poi, se va bene: ' : 'Prossima: ') + x).join('\n') + '\nNei giorni liberi va bene camminare o pedalare piano.' };
  }
  function plan(t, { plan }) {
    return { text: plan.headline + '\n\nIn pratica: ' + plan.title + ' — ' + P().words(plan.session?.total || 0) + ' in tutto. ' + plan.when.text + '.' };
  }
  function why(t, { plan, p }) {
    const lines = (plan.reasons || []).slice(0, 4).map(x => '• ' + x).join('\n');
    return { text: 'Ecco come ci sono arrivato:\n' + lines + (plan.readiness ? '\n• Prontezza di oggi: ' + plan.readiness.score + '/100' + (plan.readiness.notes.length ? ' (' + plan.readiness.notes.join(', ') + ')' : '') + '.' : '') + '\n\nIn sintesi: ' + (plan.lever ? 'cambio una sola cosa, da «' + plan.lever.from + '» a «' + plan.lever.to + '».' : 'non cambio la struttura, oggi conta consolidare.') };
  }
  function budget(t, ctx) {
    const m = t.match(/(\d{1,3})\s*(min|minuti|')/);
    let minutes = m ? +m[1] : /mezz ?ora/.test(t) ? 30 : /un ora/.test(t) ? 60 : 20;
    minutes = Math.max(10, Math.min(120, minutes));
    return { text: 'Va bene, adatto la seduta a ' + minutes + ' minuti. Accorcio riscaldamento e defaticamento e, se serve, tolgo qualche ripetizione: l’intensità resta quella giusta. Trovi la nuova proposta qui sopra.', set: { budget: minutes } };
  }
  function tired(t) {
    const sore = /indolenz|dolori muscolari|dolorante|acido/.test(t);
    return { text: sore ? 'Muscoli indolenziti: è la normale risposta all’allenamento, non un problema. Ho ricalcolato la seduta con un carico più leggero. Se l’indolenzimento cambia il tuo modo di correre, oggi riposa.' : 'Capito. Ho abbassato la prontezza di oggi e ricalcolato: ti propongo una versione più leggera. Ricorda che saltare un’uscita quando sei davvero stanco non fa perdere nulla.', set: { feeling: sore ? 'sore' : 'tired' } };
  }
  function great() { return { text: 'Ottimo! Ho alzato la prontezza di oggi. Attenzione però: sentirsi bene non è un motivo per fare il doppio. Se la proposta prevede una progressione, la faccio scattare; altrimenti goditi una seduta facile fatta bene.', set: { feeling: 'great' } } }
  function pain() { return { text: 'Con un dolore vero (non la stanchezza dei muscoli) oggi non correre. Segnali da non ignorare: dolore in un punto preciso, che peggiora correndo o scendendo le scale, gonfiore, o che ti fa zoppicare. Se dura più di 2–3 giorni rivolgiti a un medico o a un fisioterapista: non posso fare diagnosi. Ho messo la proposta di oggi in modalità riposo.', set: { feeling: 'pain' } } }
  function continuous(t, { p, plan }) {
    if (p.empty) return { text: 'Prima registra qualche uscita: di solito chi parte da zero arriva a 20–30 minuti di corsa continua in 8–10 settimane, correndo 3 volte a settimana.' };
    if (p.stage >= 4) return { text: 'Lo fai già: la tua corsa continua più lunga di recente è di ' + P().words(p.cont) + '. Ora il lavoro è costruire distanza e ritmo.' };
    const m = plan.milestone;
    const ref = p.ref;
    let s = 'Adesso la tua frazione di corsa tipica è di ' + P().clock(ref.R || 0) + ' con ' + P().clock(ref.W || 0) + ' di cammino. ';
    s += 'Ti dirò che sei pronto quando riuscirai a correre circa 8 minuti di fila con un recupero di un minuto e mezzo, segnando la seduta facile per due volte. ';
    if (plan.kind === 'continuousTest') s = 'Sei pronto adesso: la proposta di oggi è proprio la prova senza camminata. ';
    else if (m) s += 'Al tuo ritmo attuale (' + m.perWeek.toFixed(1).replace('.', ',') + ' uscite a settimana) stimo circa ' + m.sessions + ' uscite, cioè ' + m.weeks + (m.weeks === 1 ? ' settimana' : ' settimane') + ', per ' + m.text + '. È una stima: la aggiorno dopo ogni corsa.';
    return { text: s };
  }
  function distance(t, { p, plan }) {
    const m = t.match(/(\d{1,2})\s*km/);
    const km = m ? +m[1] : /mezza/.test(t) ? 21.1 : /maratona/.test(t) ? 42.2 : /dieci/.test(t) ? 10 : 5;
    if (p.empty) return { text: 'Per ' + km + ' km serve prima una base: registra qualche uscita e ti do una stima precisa.' };
    const pace = p.easyPace || 420;
    const now = p.contKm || 0;
    if (now >= km) return { text: 'Hai già corso ' + P().kmText(now) + ' km di fila di recente: i ' + km + ' km sono alla tua portata. Al tuo ritmo facile ci metteresti circa ' + fmtTime(km * pace) + '.' };
    let s = 'Ad oggi ' + (now ? 'la tua corsa continua più lunga è di circa ' + P().kmText(now) + ' km' : 'stai ancora costruendo la corsa continua') + '. ';
    const weeksToCont = p.stage <= 3 && plan.milestone ? plan.milestone.weeks : 0;
    const base = Math.max(now, 2.5), growth = Math.log(km / base) / Math.log(1.1); // +10% a settimana circa
    const weeks = Math.ceil(weeksToCont + Math.max(0, growth) * 1.2);
    s += 'Con una progressione prudente (circa +10% a settimana, con settimane di consolidamento) potresti correre ' + km + ' km in circa ' + weeks + ' settimane. Al ritmo facile attuale sarebbero circa ' + fmtTime(km * pace) + '.';
    if (km >= 21) s += ' Per distanze così lunghe servono almeno 3 uscite a settimana e un lungo settimanale.';
    return { text: s };
  }
  function progress(t, { p }) {
    if (p.empty) return { text: 'Non ho ancora dati: registra la prima corsa e ti faccio il punto.' };
    const ins = CoachPlanner.insights(p).slice(0, 4).map(i => '• ' + i.text).join('\n');
    const first = p.all.at(-1), now = p.ref;
    let s = 'Sei al livello «' + p.stageInfo.name + '» (' + p.stage + ' di 6). ';
    if (first && first !== now && first.R && now.R) s += 'Dalle prime uscite registrate sei passato da frazioni di ' + P().clock(first.R) + ' a ' + P().clock(now.R) + '. ';
    s += 'In totale ' + p.count + ' uscite e ' + P().kmText(p.totalKm) + ' km.\n' + ins;
    return { text: s };
  }
  function sprint(t, { p, plan }) {
    if (p.empty || p.stage === 1) return { text: 'Non ancora. Finché le frazioni di corsa sono sotto i 3 minuti, la velocità non serve: costruisci prima il fiato. Ti proporrò io il primo sprint quando sarà il momento.' };
    if (plan.kind === 'sprintTest' || ['strides', 'fartlek', 'tempo', 'progressive'].includes(plan.kind)) return { text: 'Sì, è già nella seduta di oggi. Regola d’oro: veloce ma rilassato, mai al massimo, e recupero completo dopo.' };
    if (plan.readiness.score < 70 || p.ref.effort !== 'easy') return { text: 'Oggi no: l’ultima uscita non era facile o la prontezza è bassa. La velocità si inserisce solo su una base riposata.' };
    return { text: 'Puoi farlo: nell’ultima frazione di corsa, negli ultimi 15–20 secondi, accelera in modo progressivo fino a un ritmo brillante (circa l’85% del massimo). Uno solo, poi cammina. Annota come ti sei sentito: se va bene, lo inserirò io nelle prossime sedute.' };
  }
  function repeat(t, { p, plan }) {
    if (plan.kind === 'repeat' || plan.kind === 'sprintTest') return { text: 'Sì: ripeti la stessa seduta' + (plan.repeatTimes ? ' ' + (plan.repeatTimes === 1 ? 'ancora una volta' : 'per 1–2 volte') : '') + '. Ripetere fa sì che il corpo si adatti: il segnale per andare avanti è quando la segni «facile» e completi tutti i blocchi.' };
    return { text: 'No, oggi si cambia: ' + (plan.lever ? 'da «' + plan.lever.from + '» a «' + plan.lever.to + '». ' : '') + 'Le ultime uscite mi dicono che lo stimolo precedente è stato assorbito. Se però la nuova seduta risulta dura, la ripeteremo.' };
  }
  function pace(t, { p, plan }) {
    if (p.empty) return { text: 'All’inizio il ritmo giusto è quello in cui riesci a parlare a frasi intere. Se hai il fiatone, sei troppo veloce.' };
    const pc = plan.paceHint || p.easyPace;
    return { text: 'Il tuo ritmo facile di corsa è intorno a ' + P().paceText(pc) + '. ' + (plan.kind === 'slowDown' ? 'Oggi però corri apposta più piano: ' + P().paceText(pc) + ' o più lento. ' : '') + 'Il numero è solo un riferimento: la regola vera è il test della conversazione. Se riesci a parlare a frasi intere sei nel ritmo giusto; a monosillabi è un ritmo da allenamento di qualità; se non riesci a parlare, rallenta. Quasi tutti i principianti corrono troppo forte: l’80% delle uscite deve essere facile.' };
  }
  function frequency(t, { p }) {
    const f = p.empty ? 0 : p.freq;
    return { text: 'Per progredire l’ideale sono 3 uscite a settimana a giorni alterni' + (p.stage >= 5 ? ' (anche 4, se una è facile e corta)' : '') + '. ' + (f ? 'Adesso sei a circa ' + f.toFixed(1).replace('.', ',') + '. ' : '') + 'Correre due giorni di fila all’inizio è sconsigliato: i tendini si adattano più lentamente del fiato. Nei giorni liberi vanno benissimo camminate, bici o nuoto leggero.' };
  }
  function breath(t) {
    if (/milza|fitta/.test(t)) return { text: 'La fitta al fianco: rallenta, espira con forza quando appoggi il piede sinistro e premi con le dita sul punto. Evita di mangiare nelle 2 ore prima. Passa quasi sempre in un paio di minuti.' };
    return { text: 'Il fiato corto quasi sempre vuol dire ritmo troppo alto. Respira con naso e bocca insieme, senza forzare un ritmo particolare; prova a espirare a lungo. Il fiato è la cosa che migliora più in fretta: nelle prime 4–6 settimane vedrai una grande differenza, se tieni le uscite facili.' };
  }
  function walkQ(t, { p, plan }) {
    if (p.empty || p.stage >= 4) return { text: 'Camminare non è un fallimento: è uno strumento. Se in una corsa continua ti serve, cammina un minuto e riparti.' };
    return { text: 'La camminata serve a far recuperare il cuore abbastanza da correre bene la frazione successiva. Adesso la tua è di ' + P().clock(p.ref.W || 60) + '. La riduco quando completi le frazioni facilmente; la allungo se ti serve più recupero. Cammina sempre a passo svelto, non fermarti.' };
  }
  function weather(t) {
    if (/caldo|estate/.test(t)) return { text: 'Con il caldo: corri presto la mattina o la sera, rallenta di 15–30 s/km senza sensi di colpa, bevi prima e porta acqua se superi i 40 minuti. Se senti brividi, nausea o capogiri, fermati all’ombra.' };
    if (/freddo|inverno|neve/.test(t)) return { text: 'Con il freddo: vestiti a strati, come se ci fossero 10 gradi in più (ti scalderai). Riscaldamento più lungo, cappello e guanti. Attenzione al ghiaccio: meglio una seduta sul tapis roulant che una caduta.' };
    return { text: 'Con pioggia o vento: va benissimo correre, accorcia il giro e scegli percorsi senza buche. Con vento forte parti controvento, così torni con il vento a favore quando sei più stanco.' };
  }
  function food() { return { text: 'Per uscite sotto l’ora non servono integratori. Mangia qualcosa di leggero 1–2 ore prima (pane e miele, una banana), bevi durante la giornata e un bicchiere d’acqua prima. Dopo la corsa acqua e un pasto normale. Non sono un nutrizionista: per esigenze specifiche chiedi a un professionista.' } }
  function warm() { return { text: 'Riscaldamento: 5 minuti di camminata svelta, qualche rotazione di caviglie e anche, poi parti piano. Lo stretching statico è meglio farlo dopo, non prima. Defaticamento: 3–5 minuti di camminata, poi allungamenti leggeri di polpacci, cosce e glutei, 20–30 secondi ciascuno.' } }
  function shoes() { return { text: 'Scarpe da corsa comode, scelte provandole (non per il marchio): devono avere un dito di spazio in punta. Si cambiano ogni 600–800 km. Vestiti tecnici, non cotone: evitano irritazioni e freddo da sudore.' } }
  function weight(t, { p }) { return { text: 'Correre aiuta, ma per il peso conta soprattutto la costanza: 3 uscite a settimana per mesi valgono più di qualche corsa intensa. Una corsa facile di 30 minuti consuma all’incirca 1 kcal per kg di peso per km. Per un piano alimentare rivolgiti a un professionista.' } }
  function hello(t, { p, plan }) { return { text: 'Ciao! ' + (p.empty ? 'Registra la prima corsa e da lì costruisco il tuo percorso.' : 'Ho analizzato le tue ultime ' + p.recent.length + ' uscite. ' + plan.headline) } }
  function thanks() { return { text: 'Quando vuoi. Dopo la corsa registrala con la fatica: la prossima proposta parte da lì.' } }
  function fallback(ctx) { return 'Non sono sicuro di aver capito. Puoi chiedermi di cambiare la seduta («vorrei correre più km», «meno camminata», «oggi 6 km», «più facile», «più intensa», «preferisco ragionare in km», «ho solo 25 minuti», «corro sul tapis roulant») oppure domande come: perché questa seduta, com’è andata l’ultima corsa, quando correrò senza camminare, ritmo, frequenza, sprint, fiato, dolori, tempi su 5 o 10 km.' }
  return { reply, SUGGESTIONS };
})();
