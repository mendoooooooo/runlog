// Runlog · Coach — conversazione: interpreta la domanda e risponde con i dati dell'atleta.
'use strict';
const CoachChat = (() => {
  const P = () => CoachPlanner;
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ');
  const SUGGESTIONS = [
    'Perché questa seduta?', 'Quando potrò correre senza camminare?', 'Come sto andando?', 'Ho solo 20 minuti', 'Oggi sono stanco',
    'Posso provare uno sprint?', 'Devo ripetere la stessa seduta?', 'Quante volte a settimana devo correre?', 'Che ritmo devo tenere?', 'Fra quanto arrivo a 5 km?'
  ];
  // ogni intento: parole chiave (regex sul testo normalizzato) e risposta
  const INTENTS = [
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
    { id: 'plan', re: /cosa (faccio|devo fare)|prossim|oggi|domani|allenamento|seduta|consigl/, answer: plan },
    { id: 'hello', re: /^(ciao|ehi|buongiorno|buonasera|salve|hey)\b/, answer: hello },
    { id: 'thanks', re: /grazie|perfetto|ottimo|ok\b|va bene/, answer: thanks },
  ];
  function reply(text, ctx) {
    const t = norm(text);
    const intent = INTENTS.find(i => i.re.test(t));
    if (!intent) return { text: fallback(ctx) };
    return intent.answer(t, ctx);
  }

  // ——— risposte ———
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
  function fallback(ctx) { return 'Non sono sicuro di aver capito. Posso aiutarti con: la seduta di oggi e il perché, quando potrai correre senza camminare, ritmo, frequenza, sprint, fiato, dolori, tempi su 5 o 10 km, oppure adattare la seduta se sei stanco o hai poco tempo (es. «ho solo 25 minuti»).' }
  return { reply, SUGGESTIONS };
})();
