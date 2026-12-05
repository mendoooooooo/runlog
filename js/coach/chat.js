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
    { id: 'unchanged', re: /\b(e |ancora |sempre )?rimast[ao]\b|non (vedo|noto) (nessun\w* |il |la |alcun\w* |le )?(cambiament|differenz|modific)|non (e |si e )?(cambiat|aggiornat|modificat)|non (cambia|e cambiato) (niente|nulla)|non hai cambiato|\be (sempre |ancora )?(uguale|identic\w*|la stessa|lo stesso)\b|\bma e (ancora |sempre )?(a )?\d+|sempre \d+ minuti|non funziona/, answer: unchanged },
    { id: 'define', re: /\b(cos e|cosa e|cosa sono|che cos|che cosa|vuol dire|vuole dire|significa|significato)\b/, answer: define },
    { id: 'app', re: /chi sei|come funzion|cosa (sai|puoi) fare|come (posso |si )?(registr|salv|inser|aggiung|caric)\w* (una |la |le |un |i )?(corsa|corse|uscit\w*|allenament\w*|dati)|\bgps\b|\bbackup\b|esport\w* (i |le )?(dati|corse)|da strava|screenshot/, answer: appHelp },
    { id: 'sick', re: /raffredd|febbr|mal di testa|emicrania|nausea|influenz|mal di gola|\btosse|malat|covid|naso chiuso/, answer: sick },
    { id: 'cycle', re: /\bciclo\b|mestru|\bperiodo del mese/, answer: cycle },
    { id: 'sore', re: /(fanno|fa) (molto )?male (le |i |tutt\w* )?(gambe|muscoli|cosce|quadricipiti|glutei)|male (alle|ai) (gambe|muscoli|cosce)|gambe (dure|pesanti|di legno|a pezzi|rotte)|\bdoms\b/, answer: () => tired('indolenz') },
    { id: 'comeback', re: /saltat\w*|ho perso (\w+ )?(allenament|uscit|sedut|giorn)|ferm\w* (da |per )?(una|un|due|tre|qualche|\d+) (settiman|giorn|mes)|dopo (una |la |tanta )?pausa|ricominci|riprendere a correre|tornare a correre|torno a correre|non corro da|non ho corso/, answer: comeback },
    { id: 'form', re: /postur|appogg|tecnica|braccia|busto|falcata|cadenza|come (si )?corre (bene|correttamente)|correre (bene|correttamente)/, answer: form },
    { id: 'music', re: /musica|cuffi|auricolar|podcast|playlist|canzon/, answer: music },
    { id: 'cross', re: /\bpesi\b|\bforza\b|squat|addominal|potenziament|cyclette|\bbici\b|nuoto|piscina|yoga|pilates|altri sport|\bcalcio\b|palestra/, answer: cross },
    { id: 'records', re: /record|primat|medagli|personal best|\bpb\b|miglior (tempo|prestazion|risultat)|(piu veloce|piu lunga) (che ho|di sempre|mai)|(corsa|uscita) piu (lunga|veloce) (che|di sempre|mai)|(e|stata) (la )?(mia )?(corsa|uscita) piu/, answer: records },
    { id: 'totals', re: /quant\w* (km|chilometri|kilometri|corse|uscite|minuti|ore) (ho|abbiamo) (fatto|corso|percorso|accumulato)|(km|chilometri|uscite|corse) (in )?total\w*|total\w* (dei |di )?(km|chilometri|uscite|corse)|quanto ho corso|questo mese/, answer: totals },
    { id: 'timeOfDay', re: /mattina o (la )?sera|sera o (la )?mattina|a che ora|che ora|orario|meglio (correre )?(la |di )?(mattina|sera|pomeriggio)|prima di (andare a )?dormire|dopo cena|pausa pranzo/, answer: timeOfDay },
    { id: 'motivation', re: /non ho voglia|voglia di correre|demotiv|poco motivat|senza motivazion|motivarmi|pigr|svogliat|annoi|\bnoia\b|mollare/, answer: motivation },
    { id: 'milestone', re: /(quanto manca|quando|fra quanto|tra quanto|dopo quanto|quanto ci vuole|quanto tempo).*(di fila|senza (fermar|camminar|pause)|continu)/, answer: continuous },
    { id: 'results', re: /(vedere|vedo|notare|noto) (i |dei )?(risultat|miglioram|progress|cambiament)|quanto (tempo )?ci (vuole|mette) (per |a )?miglior|quando (inizier\w* a |comincer\w* a )?miglior/, answer: results },
    { id: 'sleep', re: /quanto (devo |dovrei |bisogna )?dorm|ore di sonno|il sonno (e|conta)|dormire (bene|di piu)/, answer: sleep },
    { id: 'medical', re: /gravidanz|incinta|allatt|cardiopat|\bcuore\b|pressione|diabet|asma|\bnon sono piu giovane|(\d{2}) anni|troppo (vecchio|vecchia|anzian\w*)|sovrappes|obes|tant\w* chili|visita medica|certificato/, answer: medical },
    { id: 'company', re: /\bamic\w*|in gruppo|di gruppo|compagn\w*|da sol\w*|\bcane\b|passeggino|fidanzat\w*|partner|mio marito|mia moglie|\bfigli/, answer: company },
    { id: 'bye', re: /buonanotte|a domani|a dopo|ci sentiamo|alla prossima|ci vediamo|notte\b/, answer: () => ({ text: 'A presto! Quando corri, registra l’uscita con la fatica: la prossima proposta parte da lì.' }) },
    { id: 'refresh', re: /^(ok |dai |allora |si |ora )*(vai|procedi|aggiorna\w*|ricalcol\w*|applica\w*|fallo|fai pure|conferm\w*)( pure| la seduta| il piano| la proposta| aggiorna)*[.! ]*$|\b(aggiorna|ricalcola|rifai|applica) (la seduta|il piano|la proposta)|non (e |si e )?(cambiat|aggiornat)/, answer: refresh },
    { id: 'variant', re: /\b(un altra|altra) (proposta|seduta|struttura|opzione|idea|variante)|qualcos altro|qualcosa di diverso|(cambia|varia|cambiami) (la )?(seduta|proposta|struttura)|non mi piace|diversa|alternativa/, answer: variant },
    { id: 'undo', re: /(torna\w*|tornare|rimetti|ripristin\w*|ridammi|rifammi) (all |alla |a |la |quella )?(ultima|precedente|di prima|proposta (precedente|di prima|che mi avevi))|(proposta|seduta|versione) (precedente|di prima|che mi avevi dato)|quella di prima|torna\w* indietro|come (era )?prima|annulla (l ultima|quest ultima)( modifica| richiesta)?|\bundo\b/, answer: () => ({ text: 'Torno alla proposta di prima.', set: { undo: true } }) },
    { id: 'reset', re: /annull|torna\w* (alla|come) (proposta )?(original|inizial|tua)|proposta (originale|iniziale)|lascia (decidere|fare) (a te|al coach)|decidi tu/, answer: reset },
    { id: 'pain', re: /dolor|\bmale (a|al|alla|alle|ai|agli|allo)\b|fa male|slog|storta|infortun|tendin|ginocch|caviglia|stinc|polpacc|fascite|\banca\b|schiena/, answer: pain },
    { id: 'continuous', re: /senza (camminar|fermar|pause)|corsa continua|tutta di fila|eliminare la cammin|togliere la cammin|correre di fila|non camminare/, answer: continuous },
    { id: 'breath', re: /fiato|respir|affann|fiatone|milza|fitta/, answer: breath },
    { id: 'budget', re: /(\d{1,3})\s*(min|minuti|')|poco tempo|di fretta|mezz ?ora|un ora/, answer: budget },
    { id: 'tired', re: /stanc|distrutt|scarico|senza energ|debole|fiacc|spossat|giu di corda|sottotono|pesant|dormito (male|poco)|sonno|indolenz|dolori muscolari|dolorante|acido latt/, answer: tired },
    { id: 'great', re: /in forma|carico|benissimo|alla grande|pieno di energ|mi sento bene|una bomba|una scheggia|un leone|in gran forma|mi sento forte|a mille/, answer: great },
    { id: 'why', re: /perche|motiv|spiega|come mai|ragion/, answer: why },
    { id: 'distance', re: /(\d{1,2})\s*km|cinque chilometri|dieci chilometri|mezza maratona|maratona|gara/, answer: distance },
    { id: 'progress', re: /come sto andando|progress|miglior|andamento|stato di forma|livello|a che punto/, answer: progress },
    { id: 'sprint', re: /sprint|scatt|allung|veloc|ripetut|fartlek|piu forte|piu veloce/, answer: sprint },
    { id: 'repeat', re: /ripet|stessa seduta|stesso allenamento|uguale|di nuovo/, answer: repeat },
    { id: 'pace', re: /ritmo|passo|lento|piano|troppo forte|andatura|min\/km/, answer: pace },
    { id: 'frequency', re: /quante volte|quanto riposo|riposo tra|frequenz|ogni quanto|giorni di riposo|riposare|tutti i giorni|due giorni di fila|di fila/, answer: frequency },
    { id: 'walk', re: /cammin|recuper/, answer: walkQ },
    { id: 'weather', re: /caldo|freddo|pioggia|piove|vento|estate|inverno|neve|\d+ gradi|\bafa\b|umid|gelo/, answer: weather },
    { id: 'food', re: /mangi|\bfame\b|stomaco|colazion|digiun|acqua|bere|idrata|integrat/, answer: food },
    { id: 'warm', re: /riscald|scald|stretching|allungament|defatic|mobilita/, answer: warm },
    { id: 'shoes', re: /scarp|abbigliam|vestit|vescic|calz(e|ini)|unghi|sfregament|irritazion/, answer: shoes },
    { id: 'weight', re: /peso|dimagr|calori|grasso/, answer: weight },
    { id: 'last', re: /ultima (corsa|uscita|volta)|com e andata|ieri come|l altra volta/, answer: lastRun },
    { id: 'week', re: /settiman|programma|piano di allenamento|tabella/, answer: week },
    { id: 'plan', re: /cosa (faccio|devo fare)|prossim|oggi|domani|allenamento|seduta|consigl/, answer: plan },
    { id: 'hello', re: /^(ciao|ehi|buongiorno|buonasera|salve|hey)\b/, answer: hello },
    { id: 'thanks', re: /grazie|perfetto|buonanotte|ottimo|ok\b|va bene/, answer: thanks },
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
  // «un'ora e mezza», «un'ora», «mezz'ora», «2 ore» → minuti, così valgono come «90 minuti», «60 minuti»…
  const hoursToMin = t => t
    .replace(/\bun ora e mezz[ao]\b/g, '90 minuti').replace(/\bun ora e un quarto\b/g, '75 minuti').replace(/\btre quarti d ora\b/g, '45 minuti')
    .replace(/\bun ora\b/g, '60 minuti').replace(/\bmezz ?ora\b/g, '30 minuti').replace(/\bun quarto d ora\b/g, '15 minuti')
    .replace(/\b(\d)(?:[.,](\d))? ?(?:ore|h)\b/g, (m, h, d) => Math.round((+h + (d ? +d / 10 : 0)) * 60) + ' minuti');
  function wishOf(t) {
    t = hoursToMin(t);
    if (/\b(e stata|stata la|ho mai|di sempre|ho fatto finora)\b|\bmia (corsa|uscita) piu/.test(t)) return null;
    if (/\bnon\b[^.]{0,20}\b(di piu|piu (km|minuti|lung|forte|intens))/.test(t)) return null;
    // domanda sul futuro («fra quanto arrivo a 5 km?») oppure richiesta per oggi («vorrei arrivare almeno a 25 minuti di corsa»)
    const asks = /quando|fra quanto|tra quanto|quanto manca|manca (molto|tanto|poco)|riuscir|sar(o|ei) pronto/.test(t) || (/arriv(o|are|ero) a/.test(t) && /\?|quanto|quando/.test(t));
    let m;
    // «5 minuti in più», «altri 5 minuti», «aggiungi 5 minuti», «10 minuti in meno»: si sommano alla seduta di adesso
    if (!asks && ((m = t.match(/(\d{1,3})\s*(?:min\w*|')\s*(?:di corsa |a correre |correndo )?(in piu|di piu|in meno|di meno)\b/)) || (m = t.match(/\b(?:altri|aggiung\w* (?:altri )?|toglimi|togli)\s*(\d{1,3})\s*(?:min\w*|')/)))) {
      const less = /in meno|di meno|\btogli/.test(t), n = +m[1];
      if (n > 0) return { type: 'minDelta', delta: less ? -n : n, run: /di corsa|a correre|correndo|\bcorr/.test(t) };
    }
    if (!asks && (m = t.match(/(\d{1,2}(?:[.,]\d{1,2})?)\s*(km|kilom|chilom)/)) && WANT.test(t)) return { type: 'km', km: +m[1].replace(',', '.') };
    if (!asks && ((m = t.match(/(\d{1,3})\s*(?:min\w*|')\s*(?:di corsa|correndo|a correre|di fila|corsi)/)) || (m = t.match(/\bcorr\w*\s+(?:almeno |per |circa |tipo )*(\d{1,3})\s*(?:min\w*|')/)))) return { type: 'runMin', min: +m[1] };
    if (!asks && (m = t.match(/(\d{1,3})\s*(min|minuti|')/)) && (WANT.test(t) || /in tutto|total[ei]|complessiv|durat\w*|deve (essere|durare)|dev essere|\b(uscita|seduta|allenamento|corsa|sessione) da \d/.test(t)) && !/\b(solo|soltanto|massimo|al massimo|non piu di|a disposizione|ho \d)/.test(t)) return { type: 'min', min: +m[1] };
    if (/(meno|ridur\w*|accorc\w*|togli\w*|diminu\w*) (la |le |di )?cammin|cammin\w* (di )?meno|camminat\w* piu cort|recuper\w* piu cort/.test(t)) return { type: 'lessWalk' };
    if (/(piu|allung\w*|aument\w*) (la |le |di )?(cammin|recuper)|cammin\w* di piu|(camminat|recuper)\w* piu lung/.test(t)) return { type: 'moreWalk' };
    if (/frazion\w* (di corsa )?piu lung|(allung|aument)\w* (le |la )?frazion|blocchi piu lung|piu a lungo di fila|corr\w* piu a lungo senza/.test(t)) return { type: 'longerRuns' };
    if (/meno (ripetiz|serie|giri|blocchi)/.test(t)) return { type: 'fewerReps' };
    if (/piu (facile|legger|tranquill|soft|blanda|calma)|meno (intens|dur|fatic|impegnativ)|troppo (difficil|dur|pesant|tost|impegnativ|intens)|alleggerisc|alleggerir|ammorbid|semplific|vacci piano|andiamoci piano/.test(t)) return { type: 'easier' };
    if (/piu (intens|impegnativ|tost|dura|difficil|sfidant|cattiv)|alza\w* l intensita|aument\w* l intensita|(seduta|allenamento|uscita) piu (veloce|forte)|qualcosa di piu (veloce|forte)/.test(t)) return { type: 'harder' };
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
  function insert(t, b) {
    const where = /all inizio|prima della corsa|per iniziare|per primo|subito/.test(t) ? 'start' : /alla fine|in fondo|per finire|per ultimo|prima del defatic/.test(t) ? 'end' : 'middle';
    const take = /(ricav|prend|togli|sottra|rubal|rubalo|levalo|leva)\w* .*(riscald|defatic|cammin)|(riscald|defatic)\w* (piu cort|di meno)|stessa durata|senza allungare|durata (resta|uguale)/.test(t);
    const desc = P().words(b.sec) + (b.pace ? ' a ' + P().paceText(b.pace) + ' (' + (Math.round(36000 / b.pace) / 10).toLocaleString('it-IT') + ' km/h)' : ' al tuo ritmo veloce');
    return { text: 'Ok, aggiungo ' + desc + ' ' + { start: 'all’inizio della corsa', end: 'alla fine della corsa', middle: 'in mezzo alla corsa' }[where] + (take ? ', togliendo quel tempo da riscaldamento e defaticamento' : '') + '.', set: { wish: { type: 'insert', block: b.pace ? { sec: b.sec, pace: b.pace } : { sec: b.sec, kind: 'fast' }, where, take } } };
  }
  // «aggiungi 5 minuti di sprint in mezzo alla corsa»: un blocco veloce senza ritmo scritto (lo sceglie il coach)
  const NUM_WORDS = { un: 1, uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10 };
  function fastBlockOf(t) {
    if (!/\b(aggiung\w*|inserisc\w*|inserire|metti\w*|infila\w*|ci metto|ci metti|vorrei|voglio|fammi|fai)\b|in mezzo|in piu/.test(t)) return null;
    const m = t.match(/(\d{1,2}(?:[.,]5)?|un|uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci)\s*(minuti|minuto|min\b|′|')\s*(di |a |al |in )?(sprint|scatt\w*|veloc\w*|allungo|ritmo (veloce|sostenuto|forte|medio)|corsa (veloce|sostenuta|forte|svelta)|fartlek)/);
    if (!m) return null;
    const n = NUM_WORDS[m[1]] || +m[1].replace(',', '.');
    return n > 0 && n <= 30 ? { sec: Math.round(n * 60) } : null;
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
    // «aggiungi 5 minuti a 12 km/h in mezzo alla corsa»: un blocco in più nella seduta di adesso, non una seduta nuova
    if (blocks.length === 1 && /\b(aggiung\w*|inserisc\w*|inserire|metti\w*|infila\w*|ci metto|ci metti|in piu|in mezzo)\b/.test(t)) return insert(t, blocks[0]);
    if (blocks.length) return custom(t, blocks, ctx);
    { const fb = fastBlockOf(t); if (fb) return insert(t, fb) }
    // pendenza del tapis roulant: «che pendenza metto?», «metti la pendenza al 2%», «togli la pendenza»
    if (/pendenz|inclinaz/.test(t)) { const a = incline(t, ctx); if (a) return a }
    // «no, non nella corsa: in riscaldamento e defaticamento» subito dopo aver chiesto una pendenza
    if (ctx?.plan?.incline?.ask && Object.keys(ctx.plan.incline.ask).length && /\bnon (nel|nella|nelle|sul|sulla|in|per)( |l )?(\w+ )?(cors|riscald|defatic|raffredd|cammin|veloc|sprint)/.test(t) && !/\d/.test(t)) { const a = incline(t, ctx, true); if (a) return a }
    // «abbassa il riscaldamento a 6 minuti»: cambia solo quella parte, non tutta la seduta
    { const parts = partsOf(t); if (parts) return partSet(parts) }
    // obiettivo, terreno e "oggi salto" cambiano il check-in
    // «vorrei arrivare a 30 minuti senza fermarmi» è un traguardo; «vorrei arrivare ad almeno 30 minuti» (oggi) no
    if (/\b(obiettivo|traguardo|il mio scopo)\b/.test(t) || (/\b(vorrei arrivare|voglio arrivare|punto a)\b/.test(t) && !/almeno|oggi|in questa|stavolta|questa volta|seduta|sessione|allenamento|uscita|totali|in tutto/.test(t))) { const g = GOAL_RE.find(([, re]) => re.test(t)); if (g) return goalSet(g[0]) }
    if (/\b(meglio|differenza|conviene|pro e contro)\b/.test(t) && TERRAIN_RE.some(([, re]) => re.test(t)) + /asfalto|sterrat|erba|sabbia|fuori|all aperto|strada/.test(t) >= 1 && /\bo\b|oppure|rispetto|differenza|pro e contro/.test(t)) return surface(t);
    { const tr = TERRAIN_RE.find(([, re]) => re.test(t)); if (tr && !wishOf(t) && !/\b(dolor|male|pesi|forza|squat|addominali|esercizi)\b/.test(t)) return terrainSet(tr[0], ctx) }
    if (/oggi (non (corro|esco|mi alleno|ce la faccio)|salto|riposo|passo)|salto (l uscita|la corsa|oggi)|non ho voglia di (uscire|correre) oggi/.test(t)) return { text: 'Va bene: oggi riposo. Ho messo il check-in su «Voglio riposare». Un giorno libero non cancella niente, anzi: il corpo si adatta proprio mentre recupera. Domani rivaluto la proposta.', set: { feeling: 'stop' } };
    const unit = unitOf(t), wish = wishOf(t);
    if (unit || wish) return preference(t, unit, wish, ctx);
    // un intento può rinunciare (risponde null) e lasciare il posto al successivo
    for (const i of INTENTS) if (i.re.test(t)) { const r = i.answer(t, ctx); if (r) return r }
    return { text: fallback(ctx) };
  }

  // ——— risposte ———
  const WISH_ASK = { more: 'correre un po’ di più', moreKm: 'fare più km', moreTime: 'correre più minuti', less: 'fare meno', harder: 'una seduta più intensa', easier: 'una seduta più facile', lessWalk: 'camminare meno', moreWalk: 'recuperare di più camminando', longerRuns: 'frazioni di corsa più lunghe', fewerReps: 'meno ripetizioni' };
  function preference(t, unit, wish, { p, plan }) {
    const set = {}, parts = [];
    // «5 minuti in più»: diventa una durata precisa partendo dalla seduta di adesso
    if (wish?.type === 'minDelta') {
      const s = plan?.session;
      if (!s) return { text: 'Oggi non ho una seduta da allungare o accorciare. Dimmi quanti minuti vuoi in tutto, per esempio «30 minuti in tutto».' };
      const now = Math.round((wish.run ? s.run : s.total) / 60), min = Math.max(wish.run ? 1 : 5, now + wish.delta);
      wish = wish.run ? { type: 'runMin', min } : { type: 'min', min };
      parts.push((wish.type === 'runMin' ? 'corsa da ' + now + ' a ' + min + ' minuti' : 'seduta da ' + now + ' a ' + min + ' minuti in tutto'));
      set.wish = wish;
      return { text: 'Capito: ' + parts[0] + '. Ho ricalcolato la proposta qui sopra.', set };
    }
    if (unit) { set.unit = unit; parts.push(unit === 'km' ? 'd’ora in poi ragiono in chilometri, le sedute te le indico in km, con il tempo solo come riferimento' : 'd’ora in poi ti indico le sedute a tempo, in minuti') }
    if (wish) {
      set.wish = wish;
      parts.push(wish.type === 'runMin' ? 'oggi punto ad almeno ' + wish.min + ' minuti di corsa' : wish.type === 'km' ? 'oggi provo a portarti a ' + String(wish.km).replace('.', ',') + ' km' : wish.type === 'min' ? 'oggi imposto la seduta su circa ' + wish.min + ' minuti' : 'per oggi ' + (unit ? 'cerco di farti ' : 'vuoi ') + WISH_ASK[wish.type]);
    }
    let text = 'Capito. ' + parts.map(x => x[0].toUpperCase() + x.slice(1)).join('. ') + '.';
    if (wish && unit === 'km' && wish.type === 'more') set.wish = { type: 'moreKm' };
    if (wish) text += ' Ho ricalcolato la proposta qui sopra.';
    else text += ' La proposta qui sopra è già aggiornata.';
    if (!p.empty && unit === 'km' && p.stage <= 3) text += ' Finché alterni corsa e camminata gli intervalli restano a tempo, ma ti dico quanti metri sono.';
    return { text, set };
  }
  function variant(t, { plan }) { if (!plan.treadmillVariant) return { text: 'Strutture alternative le preparo per il tapis roulant (dimmi «sono sul tapis roulant»). Qui puoi chiedermi di cambiare la seduta: più facile, più intensa, frazioni più lunghe, meno camminata, più km, oppure scrivimi tu i blocchi.' }; return { text: plan.treadmillVariant && plan.treadmillVariant.count < 2 ? 'Per il tuo livello di oggi questa è l’unica struttura che ti consiglio sul tapis roulant. Se vuoi, scrivimi tu i blocchi (es. «6 minuti a 7:30/km, 3 a 12:00/km, 6 a 7:30/km»).' : 'Ecco un’altra struttura.', set: { variant: 1 } } }
  // «ma è rimasta a 21»: dico com'è la seduta adesso e, se una richiesta non è passata, perché
  function unchanged(t, { plan }) {
    const now = plan.session ? ' (' + Math.round(plan.session.total / 60) + ' minuti, di cui ' + Math.round(plan.session.run / 60) + ' di corsa)' : '';
    const r = plan.wishResult;
    if (r && !r.applied) return { text: 'Hai ragione, non l’ho cambiata: ' + r.text + '\n\nLa seduta resta: ' + plan.title + now + '.', set: { refresh: true } };
    if (r && r.applied) return { text: 'Adesso la seduta è: ' + plan.title + now + '. La tua richiesta (' + r.label + ') è applicata: ' + r.text + ' Se i numeri qui sopra non sono questi, ricarica la pagina.', set: { refresh: true } };
    return { text: 'Per oggi non ho richieste tue in sospeso, quindi la seduta è quella calcolata da me: ' + plan.title + now + '. Dimmi cosa vuoi cambiare, per esempio «25 minuti in tutto», «più corsa» o «più facile».', set: { refresh: true } };
  }
  function refresh(t, { plan }) { return { text: 'Ecco la proposta di adesso: ' + plan.title + (plan.session ? ' (' + Math.round(plan.session.total / 60) + ' minuti, di cui ' + Math.round(plan.session.run / 60) + ' di corsa)' : '') + '. Se ti aspettavi un cambiamento che non vedi, dimmelo con parole tue, per esempio «vorrei 25 minuti di corsa» o «più km».', set: { refresh: true } } }
  // parti della seduta: riscaldamento, defaticamento o la corsa (quest'ultima solo se dici che il resto resta uguale,
  // altrimenti «vorrei 30 minuti di corsa» allunga tutto in proporzione)
  const KEEP_REST = /il resto|resto (uguale|com|cosi)|solo la corsa|la parte di corsa|corsa (centrale|principale)|lascia\w* (uguale|stess|com|cosi|invariat)|senza toccare/;
  function partsOf(t) {
    if (!/riscald|defatic|raffredd/.test(t) && !KEEP_REST.test(t)) return null;
    // domande («il riscaldamento di 5 minuti basta?») e racconti di uscite passate non cambiano la seduta
    if (/\?\s*$/.test(t) && /\b(va bene|basta|bastano|e giusto|e troppo|e poco|serve|servono|perche|quanto|meglio)\b/.test(t)) return null;
    if (/\b(ho fatto|ho corso|ho camminato|ieri|l altra volta|la volta scorsa)\b/.test(t)) return null;
    const pieces = t.replace(/\s(e|poi|mentre)\s(?=(il |la |lo |l )?(riscald|defatic|raffredd|cors))/g, '|').split(/[|,;]/);
    const out = [];
    for (const x of pieces) {
      const part = /riscald/.test(x) ? 'warm' : /defatic|raffredd/.test(x) ? 'cool' : /\bcors\w*|\bcorrere\b/.test(x) && KEEP_REST.test(t) ? 'run' : null;
      if (!part || out.some(o => o.part === part)) continue;
      const n = x.match(/(\d{1,3}(?:[.,]5)?)\s*(minuti|minuto|min\b|′|')?/);
      if (!n) { if (/\b(niente|senza|togli\w*|elimina\w*|leva\w*|salta\w*|via)\b/.test(x) && part !== 'run') out.push({ part, min: 0 }); continue }
      const v = +n[1].replace(',', '.');
      const down = /\b(accorci\w*|abbass\w*|riduc\w*|togli\w*|leva\w*|diminui\w*|meno)\b/.test(x), up = /\b(allung\w*|aument\w*|alza\w*|aggiung\w*|in piu|di piu)\b/.test(x);
      const absolute = /\b(a|da|fino a|sui|su)\s+\d/.test(x) || (!down && !up);
      out.push(absolute ? { part, min: v } : { part, delta: down ? -v : v });
    }
    return out.length ? out : null;
  }
  function partSet(parts) {
    const names = { warm: 'il riscaldamento', cool: 'il defaticamento', run: 'la corsa' };
    return { text: 'Va bene, cambio solo ' + parts.map(q => names[q.part]).join(' e ') + ', il resto della seduta resta com’è.', set: { wish: { type: 'part', parts } } };
  }
  const INCLINE_PARTS = [['warm', /riscald/, 'nel riscaldamento'], ['cool', /defatic|raffredd/, 'nel defaticamento'], ['walk', /cammin|recuper/, 'nelle camminate'], ['fast', /veloc|sprint|scatt/, 'nei tratti veloci'], ['run', /\bcors[ao]\b|\bcorrere\b|corsett/, 'nella corsa']];
  const pctIt = v => v.toLocaleString('it-IT') + '%';
  function incline(t, ctx, fix) {
    const cur = ctx?.plan?.incline;
    // le parti nominate; con «non nella corsa» la corsa è esclusa (torna al consiglio del coach)
    const not = INCLINE_PARTS.filter(([, re]) => new RegExp('\\bnon (nel|nella|nelle|sul|sulla|in|per)( |l )?(\\w+ )?(' + re.source + ')').test(t)).map(([k]) => k);
    const named = INCLINE_PARTS.filter(([k, re]) => re.test(t) && !not.includes(k)).map(([k]) => k);
    const where = keys => keys.map(k => INCLINE_PARTS.find(([x]) => x === k)[2]).join(' e ');
    const setFor = (keys, v) => { const o = {}; keys.forEach(k => { o[k] = v; if (k === 'run' && !keys.includes('fast')) o.fast = v }); not.forEach(k => { if (!(k in o)) { o[k] = null; if (k === 'run') o.fast = null } }); return o };
    const n = t.match(/(-?\d{1,2}(?:[.,]\d)?)\s*(%|per ?cento)?/);
    // correzione senza numero: sposto il valore chiesto prima sulle parti giuste
    if (!n && (fix || not.length) && named.length) {
      const ask = cur?.ask || {}, v = [ask.run, ask.warm, ask.cool, ask.walk, ask.fast].find(Number.isFinite);
      if (v != null) return { text: 'Scusa, avevo capito male: metto la pendenza al ' + pctIt(v) + ' ' + where(named) + (not.length ? ', e ' + where(not) + ' torna come te la consigliavo io' : '') + '.', set: { incline: setFor(named, v) } };
    }
    if (/\b(togli\w*|senza|zero|niente|nessuna)\b/.test(t) && !/\d/.test(t)) { const keys = named.length ? named : ['run']; return { text: 'Va bene, ' + where(keys) + ' niente pendenza (0%).', set: { incline: setFor(keys, 0) } } }
    if (n && /\b(metti\w*|imposta\w*|vorrei|voglio|mettere|usa|al|a|con|preferisco|aumenta\w*|alza\w*|abbassa\w*|porta\w*)\b/.test(t)) {
      const v = Math.round(+n[1].replace(',', '.') * 10) / 10, keys = named.length ? named : ['run'];
      if (!(v >= -5 && v <= 15)) return { text: 'Una pendenza così non te la imposto: resta tra 0% e 15%. Dimmi un valore in quell’intervallo.' };
      const walking = keys.some(k => ['warm', 'cool', 'walk'].includes(k));
      return { text: 'Va bene, metto la pendenza al ' + pctIt(v) + ' ' + where(keys) + '.' + (v > 3 && keys.includes('run') ? ' Sopra il 3% la fatica sale parecchio: se il respiro si fa corto, abbassa la velocità invece di fermarti.' : v >= 5 && walking ? ' Camminare in pendenza consuma molto più che in piano: va benissimo, ma il defaticamento deve restare tranquillo.' : ''), set: { incline: setFor(keys, v) } };
    }
    const base = k => cur ? cur[k] : (k === 'cool' ? 0 : 1);
    if (/\b(piu|aumenta\w*|alza\w*)\b/.test(t) && cur) { const keys = named.length ? named : ['run']; const v = Math.min(15, base(keys[0]) + 1); return { text: 'Va bene, alzo la pendenza ' + where(keys) + ' a ' + pctIt(v) + '.', set: { incline: setFor(keys, v) } } }
    if (/\b(meno|diminuisc\w*|abbass\w*|riduc\w*)\b/.test(t) && cur) { const keys = named.length ? named : ['run']; const v = Math.max(0, base(keys[0]) - 1); return { text: 'Va bene, abbasso la pendenza ' + where(keys) + ' a ' + pctIt(v) + '.', set: { incline: setFor(keys, v) } } }
    if (cur) return { text: cur.text + ' Se vuoi un valore diverso, scrivimi per esempio «metti la pendenza al 2%» o «pendenza al 3% nel riscaldamento».' };
    return { text: 'Sul tapis roulant metti 1% di pendenza nella corsa: compensa l’assenza di vento. 1% anche nel riscaldamento e nelle camminate, 0% nel defaticamento. Se oggi corri in palestra, scegli «Tapis roulant» come terreno e te la indico blocco per blocco.' };
  }
  function reset() { return { text: 'Fatto: ho tolto le richieste di oggi (anche il limite di tempo) e torno alla proposta che avevo calcolato io.', set: { wish: null, budget: 0, incline: null } } }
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
    const km = plan.session && plan.session.km && /\b(km|chilometr\w*|kilometr\w*|distanza)\b/.test(t) ? ' Sono circa ' + P().kmText(plan.session.km) + ' km.' : '';
    return { text: (/domani|prossim/.test(t) ? 'La prossima seduta che ti propongo (vale anche per domani, se non corri oggi): ' : '') + plan.headline + '\n\nIn pratica, la seduta: ' + plan.title + ' — ' + P().words(plan.session?.total || 0) + ' in tutto.' + km + ' ' + plan.when.text + '.' };
  }
  // ——— definizioni, uso dell'app, salute e abitudini ———
  function define(t, ctx) {
    const { p, plan } = ctx;
    if (/(ritmo|passo|corsa|andatura) (facile|lento|da conversazion)|ritmo lento|conversazion/.test(t)) return pace(t, ctx);
    if (/prontezza/.test(t)) return { text: 'La prontezza (da 0 a 100) è la mia stima di quanto sei pronto oggi. Tiene conto dei giorni passati dall’ultima corsa, della fatica delle ultime uscite, del carico delle ultime settimane e di come ti senti nel check-in. Sotto 50 propongo solo sedute leggere o riposo.' + (plan.readiness ? ' Oggi sei a ' + plan.readiness.score + '/100.' : '') };
    if (/livell|stadi|fase/.test(t)) { const S = p.STAGES || []; return { text: 'Il livello va da 1 a 6 e dipendono da quanto riesci a correre senza fermarti: ' + S.slice(1).map((s, i) => (i + 1) + ' ' + s.name.toLowerCase()).join(', ') + '. Si sale quando le corse diventano facili, mai per calendario.' + (p.empty ? '' : ' Tu sei al ' + p.stage + ': «' + p.stageInfo.name + '». ' + p.stageInfo.text) } }
    if (/allung/.test(t)) return { text: 'Un allungo è un’accelerazione breve, 15–20 secondi, fino a un ritmo brillante ma rilassato: non uno sprint al massimo. Dopo recuperi completamente camminando o trottando. Serve a migliorare tecnica e velocità senza stancarti.' };
    if (/fartlek/.test(t)) return { text: 'Fartlek vuol dire «gioco di velocità» in svedese: durante una corsa facile alterni tratti più svelti e tratti lenti, a sensazione o con riferimenti (fino a quel lampione, fino alla curva), senza tempi rigidi. È un modo leggero per abituarsi a cambiare ritmo.' };
    if (/ripetut|interval/.test(t)) return { text: 'Le ripetute sono tratti di corsa a un ritmo stabilito ripetuti più volte, con un recupero fisso in mezzo: per esempio 4 × 3′ di corsa con 1′ di camminata. Le alternanze corsa e camminata che fai sono già ripetute.' };
    if (/progressiv/.test(t)) return { text: 'Una corsa progressiva parte piano e accelera un po’ alla volta: l’ultima parte è la più svelta, ma sempre controllata. Insegna a gestire il ritmo e a chiudere bene.' };
    if (/passo|ritmo|andatura|min ?\/ ?km|km ?\/ ?h/.test(t)) return { text: 'Il passo (o ritmo) è il tempo che ci metti per fare un km, in minuti al km: 7:00/km vuol dire 7 minuti per ogni km. Più è basso, più vai veloce. Sul tapis roulant si usano i km/h: km/h = 60 diviso i minuti al km, quindi 7:00/km ≈ 8,6 km/h e 6:00/km = 10 km/h.' };
    if (/riscald|defatic/.test(t)) return warm();
    if (/cadenza/.test(t)) return { text: 'La cadenza è il numero di passi al minuto. Non serve inseguire un numero preciso: passi corti e frequenti, con il piede che atterra sotto il corpo, sono più leggeri per le gambe di falcate lunghe.' };
    if (/rpe|fatica percepit/.test(t)) return { text: 'La fatica che segni quando registri una corsa (facile, media, dura) è il dato più importante per me: mi dice se lo stimolo era giusto. Sii sincero: una corsa «dura» non è un fallimento, mi aiuta a calibrare la prossima.' };
    return null;
  }
  function appHelp(t) {
    if (/\bgps\b/.test(t)) return { text: 'Dalla Home tocca «Avvia corsa GPS». Qui nel coach, «Avvia con il GPS» carica anche i blocchi della seduta di oggi. Consenti la posizione al browser e tieni la pagina aperta: puoi mettere in pausa e, alla fine, rivedi i dati prima di salvare. Sul tapis roulant il GPS non serve: registra la corsa a mano.' };
    if (/registr|salv|inser|aggiung|caric|screenshot|strava/.test(t)) return { text: 'Tocca «Registra» (in basso sul telefono, in alto da computer). Inserisci data, distanza, tempo e fatica; se vuoi aggiungi la struttura (blocchi di corsa e camminata, anche con il ritmo), il percorso, oppure uno screenshot dell’app che usi, da cui leggo io i dati. Per il tapis roulant scegli «Tapis roulant» in «Dove». A ogni corsa salvata la mia proposta si aggiorna.' };
    if (/backup|esport/.test(t)) return { text: 'Con «Backup» in alto puoi esportare le tue corse in un file e reimportarlo, per esempio su un altro telefono. I dati restano solo sul tuo dispositivo: fai un backup ogni tanto.' };
    return { text: 'Sono il coach di Runlog. Leggo il tuo diario (corse, blocchi, ritmi e fatica che registri) e propongo la prossima seduta, spiegandoti perché. Non uso dati esterni: più corse registri, più le proposte sono precise. Puoi chiedermi di cambiare la seduta (più km, più facile, ho solo 20 minuti, sono sul tapis roulant…) o farmi domande su ritmo, fiato, dolori, scarpe e obiettivi.' };
  }
  function sick(t) {
    if (/mal di testa|emicrania|nausea/.test(t)) return { text: 'Con mal di testa forte o nausea oggi riposa. Se è leggero, bevi, mangia qualcosa e valuta una camminata o una corsa molto facile: se peggiora, fermati. Se torna spesso quando corri, parlane con il medico.' };
    if (/febbr|influenz|covid/.test(t)) return { text: 'Con la febbre o l’influenza niente corsa: riposo completo, e riparti solo dopo almeno un giorno senza febbre, con una seduta facile e corta. Correre con la febbre può essere pericoloso per il cuore. Ho messo oggi su riposo.', set: { feeling: 'stop' } };
    return { text: 'Regola del collo: se i sintomi sono sopra il collo (naso chiuso, raffreddore, leggero mal di gola) puoi fare una corsa facile e più corta, se te la senti. Se sono sotto il collo (tosse di petto, dolori, febbre), riposa. Nel dubbio, un giorno di riposo non ti toglie niente. Se vuoi una versione leggera dimmi «oggi più facile».' };
  }
  function cycle() { return { text: 'Durante il ciclo puoi correre: per molte persone una corsa facile aiuta anche con i crampi. Ascolta le sensazioni: se ti senti scarica, chiedimi «oggi più facile» o prenditi un giorno di riposo, senza sensi di colpa. Bevi un po’ di più. Se i dolori sono molto forti o insoliti, parlane con il medico.' } }
  function comeback(t, { p }) {
    const d = p.empty ? 0 : p.daysSince;
    return { text: 'Saltare qualche uscita non cancella niente: una o due settimane di stop si recuperano in pochi giorni. Non provare a «recuperare» facendo di più. Riparti dalla seduta che ti propongo: tiene già conto dei giorni passati dall’ultima corsa' + (d ? ' (ora sono ' + d + ')' : '') + '. Dopo più di due settimane riparto un gradino indietro, dopo un mese ancora più cauto.' };
  }
  function form() { return { text: 'Tecnica e postura in pochi punti, senza ossessioni: busto dritto e appena inclinato in avanti, spalle basse e rilassate, braccia piegate a 90° che oscillano avanti e indietro, senza incrociare davanti al petto. Appoggia il piede sotto il corpo, non lontano davanti: passi corti e frequenti sono meglio di falcate lunghe. Tallone, pianta o avampiede: va bene l’appoggio che ti viene naturale, non forzarlo. Sguardo avanti, non ai piedi.' } }
  function music() { return { text: 'Sì, la musica aiuta molto nelle uscite facili. Due accortezze: volume basso, o cuffie che lasciano le orecchie libere, per sentire auto e bici. E nelle sedute con ritmi precisi segui le sensazioni, non il tempo delle canzoni. Un podcast è perfetto per restare al ritmo da conversazione.' } }
  function cross(t) {
    if (/cyclette|bici|nuoto|piscina|yoga|pilates|calcio|altri sport/.test(t) && !/\bpesi\b|forza|squat|potenziament/.test(t)) return { text: 'Sì: nei giorni senza corsa cyclette, bici, nuoto o yoga leggeri vanno benissimo. Allenano il fiato e aiutano a recuperare senza i colpi della corsa sulle gambe. Tienili facili: il giorno dopo devi essere fresco per correre.' };
    return { text: 'Sì, anzi è consigliato. 1–2 sedute di forza a settimana (squat, affondi, ponte per i glutei, sollevamenti sui polpacci, plank) riducono il rischio di infortuni e rendono la corsa più efficiente. Falle nei giorni senza corsa o dopo una corsa facile, mai prima di una seduta impegnativa. Se ti fanno venire dolori muscolari forti, il giorno dopo corri piano.' };
  }
  function records(t, { p }) {
    if (p.empty) return { text: 'Non hai ancora corse registrate: dalla prima in poi tengo io i tuoi record.' };
    const longest = p.all.reduce((a, b) => b.km > a.km ? b : a);
    const fast = p.all.filter(a => a.km >= 1).reduce((a, b) => !a || b.pace < a.pace ? b : a, null);
    const day = a => new Date(a.date + 'T12:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
    let s = 'I tuoi migliori finora: uscita più lunga ' + P().kmText(longest.km) + ' km (' + day(longest) + ')' + (fast ? ', ritmo medio più veloce ' + P().paceText(fast.pace) + ' (' + day(fast) + ')' : '') + (p.cont ? ', corsa senza fermarti più lunga ' + P().words(p.cont) : '') + '.';
    if (typeof medalRanking === 'function') {
      const m = [[1, '1 km'], [5, '5 km'], [10, '10 km']].map(([k, l]) => { const r = medalRanking(k)[0]; return r ? l + ' in ' + P().clock(r.s) : '' }).filter(Boolean);
      if (m.length) s += ' Migliori tempi: ' + m.join(', ') + '.';
    }
    return { text: s + ' Tutte le medaglie le trovi in «Attività e statistiche».' };
  }
  function totals(t, { p }) {
    if (p.empty) return { text: 'Non hai ancora corse registrate.' };
    const span = days => { const l = p.all.filter(a => a.age < days); return l.length + (l.length === 1 ? ' uscita, ' : ' uscite, ') + P().kmText(l.reduce((s, a) => s + a.km, 0)) + ' km' };
    return { text: 'In totale: ' + p.count + ' uscite e ' + P().kmText(p.totalKm) + ' km. Ultimi 7 giorni: ' + span(7) + '. Ultimi 30 giorni: ' + span(30) + '.' };
  }
  function timeOfDay() { return { text: 'Il momento migliore è quello che riesci a tenere con costanza. La mattina è più facile essere regolari, e d’estate fa meno caldo; la sera il corpo è più sciolto e spesso si corre meglio. Due cose da evitare: correre nelle 2 ore dopo un pasto abbondante e, se poi fai fatica ad addormentarti, una seduta intensa a tarda sera.' } }
  function why(t, { plan, p }) {
    const lines = (plan.reasons || []).slice(0, 4).map(x => '• ' + x).join('\n');
    return { text: 'Ecco come ci sono arrivato:\n' + lines + (plan.readiness ? '\n• Prontezza di oggi: ' + plan.readiness.score + '/100' + (plan.readiness.notes.length ? ' (' + plan.readiness.notes.join(', ') + ')' : '') + '.' : '') + '\n\nIn sintesi: ' + (plan.lever ? 'cambio una sola cosa, da «' + plan.lever.from + '» a «' + plan.lever.to + '».' : 'non cambio la struttura, oggi conta consolidare.') };
  }
  function budget(t, ctx) {
    // «il riscaldamento di 5 minuti basta?» parla di una parte, non del tempo a disposizione
    if (/riscald|defatic|raffredd/.test(t)) return null;
    const m = t.match(/(\d{1,3})\s*(min|minuti|')/);
    let minutes = m ? +m[1] : /mezz ?ora/.test(t) ? 30 : /un ora/.test(t) ? 60 : 20;
    minutes = Math.max(10, Math.min(120, minutes));
    return { text: 'Va bene, adatto la seduta a ' + minutes + ' minuti. Accorcio tutto in proporzione, con gli stessi ritmi. Trovi la nuova proposta qui sopra.', set: { budget: minutes } };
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
    const g = t.match(/(-?\d+) gradi/); if (g) t = +g[1] >= 24 ? 'caldo' : +g[1] <= 8 ? 'freddo' : t;
    if (g && t !== 'caldo' && t !== 'freddo') return { text: 'Con ' + g[1] + ' gradi si corre benissimo: vestiti leggero, come se ci fossero 10 gradi in più, e porta acqua solo se esci per più di un’ora.' };
    if (/caldo|estate/.test(t)) return { text: 'Con il caldo: corri presto la mattina o la sera, rallenta di 15–30 s/km senza sensi di colpa, bevi prima e porta acqua se superi i 40 minuti. Se senti brividi, nausea o capogiri, fermati all’ombra.' };
    if (/freddo|inverno|neve/.test(t)) return { text: 'Con il freddo: vestiti a strati, come se ci fossero 10 gradi in più (ti scalderai). Riscaldamento più lungo, cappello e guanti. Attenzione al ghiaccio: meglio una seduta sul tapis roulant che una caduta.' };
    return { text: 'Con pioggia o vento: va benissimo correre, accorcia il giro e scegli percorsi senza buche. Con vento forte parti controvento, così torni con il vento a favore quando sei più stanco.' };
  }
  function food(t) {
    if (/digiun|stomaco vuoto/.test(t)) return { text: 'A stomaco vuoto va bene per una corsa facile sotto i 45–60 minuti, se ti senti bene: molti corrono così la mattina. Bevi un bicchiere d’acqua prima. Se ti gira la testa o ti senti senza forze, mangia qualcosa di leggero (mezza banana, una fetta biscottata) 20–30 minuti prima. Per le sedute intense o lunghe meglio aver mangiato.' };
    if (/acqua|bere|bevi|idrata/.test(t) && !/mangi/.test(t)) return { text: 'Bevi normalmente durante la giornata e un bicchiere d’acqua prima di uscire. Sotto i 45–60 minuti non serve portare acqua (con il caldo sì). Dopo, bevi finché la sete passa: l’urina chiara è il segnale che sei idratato.' };
    return { text: 'Per uscite sotto l’ora non servono integratori. Mangia qualcosa di leggero 1–2 ore prima (pane e miele, una banana), bevi durante la giornata e un bicchiere d’acqua prima. Dopo la corsa acqua e un pasto normale. Non sono un nutrizionista: per esigenze specifiche chiedi a un professionista.' } }
  function warm() { return { text: 'Riscaldamento: 5 minuti di camminata svelta, qualche rotazione di caviglie e anche, poi parti piano. Lo stretching statico è meglio farlo dopo, non prima. Defaticamento: 3–5 minuti di camminata, poi allungamenti leggeri di polpacci, cosce e glutei, 20–30 secondi ciascuno.' } }
  function shoes(t) {
    if (/vescic|calz|unghi|sfregament|irritazion/.test(t)) return { text: 'Vesciche e sfregamenti di solito vengono da calze di cotone o scarpe della misura sbagliata. Usa calze tecniche senza cuciture, lascia un dito di spazio in punta e allaccia bene sul collo del piede. Sulle zone a rischio un cerotto o un po’ di vaselina prima di uscire. Non bucare le vesciche grandi: proteggile e, se si infiammano, senti il medico.' };
    return { text: 'Scarpe da corsa comode, scelte provandole (non per il marchio): devono avere un dito di spazio in punta. Si cambiano ogni 600–800 km. Vestiti tecnici, non cotone: evitano irritazioni e freddo da sudore.' } }
  function weight(t, { p }) { return { text: 'Correre aiuta, ma per il peso conta soprattutto la costanza: 3 uscite a settimana per mesi valgono più di qualche corsa intensa. Una corsa facile di 30 minuti consuma all’incirca 1 kcal per kg di peso per km in piano; in salita di più: con il 5% di pendenza circa un quinto in più, e camminare in pendenza consuma molto più che in piano. Segna la pendenza negli intertempi e la stima delle calorie ne tiene conto. Per un piano alimentare rivolgiti a un professionista.' } }
  function surface(t) {
    if (/tapis|palestra/.test(t)) return { text: 'Vanno bene entrambi. Il tapis roulant è comodo con brutto tempo o buio, ti fa tenere il ritmo preciso ed è un po’ più morbido; metti 1% di pendenza per avvicinarti alla corsa fuori. All’aperto invece alleni equilibrio e gestione del ritmo, e di solito è più piacevole. Se puoi, alterna: dimmi «sono sul tapis roulant» e adatto la seduta.' };
    if (/pista/.test(t)) return { text: 'La pista è perfetta per le ripetute e per controllare il ritmo (400 m a giro), ma girando sempre nello stesso senso stressa un po’ caviglie e anche: cambia senso ogni tanto. Per le uscite facili meglio strada o parco.' };
    return { text: 'Lo sterrato (parco, sentiero battuto, erba) è più morbido per articolazioni e tendini e allena l’equilibrio, ma è più irregolare: guarda dove metti i piedi. L’asfalto è regolare e veloce, ideale per tenere un ritmo preciso. Per le uscite facili lo sterrato è ottimo; con buche, radici o fango vai più piano.' };
  }
  function results() { return { text: 'Il fiato migliora presto: dopo 3–4 settimane di uscite regolari noterai che la stessa seduta costa meno fatica. Gambe e tendini si adattano più lentamente, in 2–3 mesi. La chiave è la costanza: 3 uscite a settimana per qualche mese valgono più di qualsiasi seduta eroica. Chiedimi «come sto andando?» per il punto sui tuoi dati.' } }
  function sleep() { return { text: 'Il sonno è il momento in cui il corpo si adatta all’allenamento: punta a 7–9 ore. Dopo una notte corta (meno di 6 ore) meglio una seduta facile o più breve; dimmi «ho dormito poco» e la alleggerisco. Evita le sedute intense a tarda sera se poi fai fatica ad addormentarti.' } }
  function medical(t) {
    if (/gravidanz|incinta|allatt/.test(t)) return { text: 'In gravidanza molte persone continuano a correre, ma deve dirlo il tuo medico o la tua ostetrica, perché dipende dalla tua situazione. Se hai il via libera: solo uscite facili, al ritmo da conversazione, e ti fermi a qualsiasi segnale strano. Non posso darti indicazioni mediche.' };
    if (/(\d{2}) anni|vecchi|anzian|giovane/.test(t)) return { text: 'Sì, si può iniziare a correre a qualsiasi età: il metodo è lo stesso, corsa e camminata con progressi graduali. Oltre i 40–50 anni, o se non fai sport da tempo, fatti fare prima una visita medica (in Italia serve comunque il certificato per le gare). Dai un giorno di riposo in più se ti senti rigido.' };
    return { text: 'Con una condizione medica (cuore, pressione, diabete, asma, molti chili da perdere) la corsa di solito fa bene, ma prima serve il via libera del medico, che può dirti anche quali limiti tenere. Io ti propongo comunque una progressione graduale. Fermati subito in caso di dolore al petto, capogiri o fiato che non torna.' };
  }
  function company(t) {
    if (/\bcane\b/.test(t)) return { text: 'Correre con il cane è bellissimo: lascialo scaldare camminando, scegli fondi morbidi e ombra, porta acqua anche per lui e occhio al caldo (i cani lo soffrono più di noi). I cuccioli e alcune razze non dovrebbero correre a lungo: chiedi al veterinario.' };
    if (/piu (veloce|allenat|fort)|va piu|corre piu/.test(t)) return { text: 'Con chi è più veloce il rischio è correre al suo ritmo invece che al tuo. Chiedigli di adattarsi a te: per lui sarà una corsa facile, per te quella giusta. Se non è possibile, fate insieme riscaldamento e defaticamento e la parte centrale ognuno al proprio ritmo.' };
    return { text: 'In gruppo o con un amico la corsa vola e la costanza aumenta, ed è perfetta per le uscite facili, dove il ritmo giusto è quello in cui riuscite a parlare. Da solo sei più libero di seguire la seduta precisa. Va bene alternare. Quando registri la corsa puoi segnarla «di gruppo».' };
  }
  function hello(t, { p, plan }) { return { text: 'Ciao! ' + (p.empty ? 'Registra la prima corsa e da lì costruisco il tuo percorso.' : 'Ho analizzato le tue ultime ' + p.recent.length + ' uscite. ' + plan.headline) } }
  function thanks() { return { text: 'Quando vuoi. Dopo la corsa registrala con la fatica: la prossima proposta parte da lì.' } }
  function fallback(ctx) { return 'Non sono sicuro di aver capito. Puoi chiedermi di cambiare la seduta («vorrei correre più km», «meno camminata», «oggi 6 km», «più facile», «più intensa», «preferisco ragionare in km», «ho solo 25 minuti», «corro sul tapis roulant») oppure domande come: perché questa seduta, com’è andata l’ultima corsa, quando correrò senza camminare, ritmo, frequenza, sprint, fiato, dolori, tempi su 5 o 10 km.' }
  return { reply, SUGGESTIONS };
})();
