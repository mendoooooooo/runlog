// Runlog · Importazione da screenshot (OCR)
// Legge gli screenshot di Strava e delle app di corsa più diffuse (Garmin, Nike Run Club, Apple Fitness,
// adidas Running, Runkeeper), in italiano o inglese. Il testo viene letto nel browser con Tesseract.
'use strict';
const OCR_MONTHS = { gen: 1, genn: 1, gennaio: 1, jan: 1, january: 1, feb: 2, febbr: 2, febbraio: 2, february: 2, mar: 3, marzo: 3, march: 3, apr: 4, aprile: 4, april: 4, mag: 5, maggio: 5, may: 5, giu: 6, giugno: 6, jun: 6, june: 6, lug: 7, luglio: 7, jul: 7, july: 7, ago: 8, agosto: 8, aug: 8, august: 8, set: 9, sett: 9, settembre: 9, sep: 9, sept: 9, september: 9, ott: 10, ottobre: 10, oct: 10, october: 10, nov: 11, novembre: 11, november: 11, dic: 12, dicembre: 12, dec: 12, december: 12 };
const OCR_LABELS = [
  ['moving', /tempo in movimento|moving time/i],
  ['elapsed', /tempo trascorso|tempo totale|elapsed time|total time/i],
  ['pace', /passo medio|ritmo medio|avg\.? pace|average pace|\bpasso\b|\bpace\b|\britmo\b/i],
  ['distance', /distanza|distance|chilometri|kilometers|kilometres/i],
  ['duration', /\bdurata\b|\bduration\b|tempo allenamento|workout time|\btempo\b|\btime\b/i],
  ['elev', /dislivello|elevation gain|\belev/i],
];
const OCR_SPLITS_HEADER = /\b(intertempi|splits?|parziali|giri|laps?)\b/i;

// Corregge gli errori tipici dell'OCR nei numeri: O→0, l/I/|→1, "6 : 13"→"6:13", virgole e apici.
function ocrCleanLine(line) {
  return line.replace(/[：﹕]/g, ':').replace(/[‚]/g, ',').replace(/[″"]/g, '').replace(/(\d)\s*:\s*(\d)/g, '$1:$2')
    .replace(/(?<=[\d:.,])[Oo]|[Oo](?=[\d:.,]?\d)/g, '0').replace(/(?<=[\d:.,])[lI|]|[lI|](?=[:.,]?\d)/g, '1')
    .replace(/(\d)\s+([.,])\s*(\d)/g, '$1$2$3').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();
}
function ocrDuration(raw) {
  const m = raw.match(/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)$/);
  if (m) return (+m[1] || 0) * 3600 + (+m[2]) * 60 + (+m[3]);
  let sec = 0, seen = false;
  for (const p of raw.matchAll(/(\d+)\s*(h|ore|ora|min|m|sec|s)\b/gi)) { sec += +p[1] * ({ h: 3600, ora: 3600, ore: 3600, min: 60, m: 60, sec: 1, s: 1 }[p[2].toLowerCase()] || 1); seen = true }
  return seen ? sec : 0;
}
// Trova i valori di una riga, nell'ordine in cui compaiono: distanze, tempi, passi, dislivelli.
function ocrValues(line) {
  const out = [], taken = [];
  const add = (type, value, m) => { if (taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) return; taken.push([m.index, m.index + m[0].length]); out.push({ type, value, at: m.index, raw: m[0] }) };
  for (const m of line.matchAll(/(\d{1,2}:[0-5]\d)\s*(?:min)?\s*(?:\/|al|per)\s*(km|mi)\b/gi)) add('pace', ocrDuration(m[1]) * (m[2].toLowerCase() === 'mi' ? 1 / 1.609344 : 1), m);
  for (const m of line.matchAll(/(\d{1,3}(?:[.,]\d{1,3})?)\s*(km|chilometri|kilometers|mi|miglia|miles)\b(?!\s*\/)/gi)) { const v = +m[1].replace(',', '.'); add('km', /^mi|miglia|miles/i.test(m[2]) ? v * 1.609344 : v, m) }
  for (const m of line.matchAll(/([+-]?\d{1,4})\s*m\b(?!in)/g)) add('elev', +m[1], m);
  for (const m of line.matchAll(/(?<![\d:])(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?![\d:])(?!\s*(?:am|pm)\b)/gi)) add('time', ocrDuration(m[0]), m);
  for (const m of line.matchAll(/\b(\d+\s*h\s*)?(\d+\s*(?:min|m)\s*)(\d+\s*(?:sec|s)\b)?/gi)) { if (/\d\s*m\b/.test(m[0]) && !/h|s/.test(m[0])) continue; const v = ocrDuration(m[0]); if (v) add('time', v, m) }
  return out.sort((a, b) => a.at - b.at);
}
function ocrLabels(line) {
  const out = [];
  let rest = line;
  for (const [field, re] of OCR_LABELS) {
    const m = rest.match(re); if (!m) continue;
    out.push({ field, at: m.index }); rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
  }
  return out.sort((a, b) => a.at - b.at);
}
const OCR_TYPE = { distance: 'km', moving: 'time', elapsed: 'time', duration: 'time', pace: 'pace', elev: 'elev' };

function ocrDate(text, today = new Date()) {
  const t = text.toLowerCase(), now = dayKey(today);
  const ok = (y, m, d) => { const s = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return dayKey(new Date(s + 'T12:00:00')) === s ? s : null };
  const noYear = (m, d) => { let y = today.getFullYear(), s = ok(y, m, d); if (s && s > now) s = ok(y - 1, m, d); return s };
  let m;
  if ((m = t.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/))) return ok(+m[1], +m[2], +m[3]);
  if ((m = t.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2}|\d{2})\b/))) return ok(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  const names = Object.keys(OCR_MONTHS).sort((a, b) => b.length - a.length).join('|');
  if ((m = t.match(new RegExp('\\b(\\d{1,2})\\s+(' + names + ')\\.?(?:\\s+(20\\d{2}))?\\b')))) return m[3] ? ok(+m[3], OCR_MONTHS[m[2]], +m[1]) : noYear(OCR_MONTHS[m[2]], +m[1]);
  if ((m = t.match(new RegExp('\\b(' + names + ')\\.?\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?\\b')))) return m[3] ? ok(+m[3], OCR_MONTHS[m[1]], +m[2]) : noYear(OCR_MONTHS[m[1]], +m[2]);
  const shift = /\b(oggi|today)\b/.test(t) ? 0 : /\b(ieri|yesterday)\b/.test(t) ? 1 : null;
  if (shift !== null) { const d = new Date(today); d.setDate(d.getDate() - shift); return dayKey(d) }
  return null;
}

// Analizza il testo di uno screenshot. Restituisce i campi con la riga da cui provengono.
function parseRunTextOne(text, today) {
  const lines = text.split(/\n/).map(ocrCleanLine).filter(Boolean);
  const found = { splits: [], from: {}, warnings: [] };
  const rows = lines.map(l => ({ line: l, labels: ocrLabels(l), values: ocrValues(l) }));
  let splitsAt = rows.findIndex(r => OCR_SPLITS_HEADER.test(r.line) && r.labels.length <= 2);
  const inSplits = i => splitsAt >= 0 && i > splitsAt;
  const used = new Set();
  let labelRow = 0;
  const take = (field, v, i) => { if (found[field] == null) { found[field] = v.value; found.from[field] = i === labelRow ? rows[i].line : rows[labelRow].line + ' → ' + v.raw; used.add(v) } };
  rows.forEach((r, i) => {
    labelRow = i;
    if (inSplits(i)) return;
    r.labels.forEach((lab, k) => {
      const type = OCR_TYPE[lab.field];
      const free = list => list.filter(v => v.type === type && !used.has(v));
      // 1) stessa riga, subito dopo l'etichetta
      const same = free(r.values).filter(v => v.at > lab.at);
      if (same.length && r.labels.length === 1) return take(lab.field, same[0], i);
      // 2) griglia: più etichette su una riga, i valori nella riga sopra o sotto nello stesso ordine
      for (const j of [i - 1, i + 1, i + 2, i - 2]) {
        const near = rows[j]; if (!near || inSplits(j) || near.labels.length) continue;
        const vals = near.values.filter(v => v.type !== 'elev' || type === 'elev');
        if (r.labels.length > 1 && vals.length === r.labels.length && vals[k] && vals[k].type === type && !used.has(vals[k])) return take(lab.field, vals[k], j);
        if (r.labels.length === 1) { const c = free(near.values); if (c.length) return take(lab.field, c[0], j) }
      }
      if (same.length) take(lab.field, same[0], i);
    });
  });
  // tempo generico ("Tempo", "Durata"): vale come tempo in movimento se manca
  if (found.moving == null && found.duration != null) { found.moving = found.duration; found.from.moving = found.from.duration }
  // valori senza etichetta: la distanza e il tempo più plausibili fuori dagli intertempi
  const loose = rows.flatMap((r, i) => inSplits(i) ? [] : r.values.filter(v => !used.has(v)).map(v => ({ ...v, i })));
  if (found.distance == null) { const k = loose.filter(v => v.type === 'km' && v.value >= .1 && v.value <= 120).sort((a, b) => b.value - a.value)[0]; if (k) { found.distance = k.value; found.from.distance = rows[k.i].line } }
  if (found.moving == null) { const tm = loose.filter(v => v.type === 'time' && v.value >= 60 && v.value < 6 * 3600).sort((a, b) => b.value - a.value); if (tm[0]) { found.moving = tm[tm.length > 1 && found.elapsed == null ? 1 : 0].value; found.from.moving = rows[tm[0].i].line; if (tm.length > 1 && found.elapsed == null) { found.elapsed = tm[0].value; found.from.elapsed = rows[tm[0].i].line } } }
  if (found.pace == null) { const p = loose.find(v => v.type === 'pace'); if (p) { found.pace = p.value; found.from.pace = rows[p.i].line } }

  // intertempi
  if (splitsAt >= 0) {
    for (let i = splitsAt + 1; i < rows.length; i++) {
      const line = rows[i].line;
      const m = line.match(/^(\d{1,3}(?:[.,]\d{1,2})?)\s+(.*)$/); if (!m) continue;
      let label = +m[1].replace(',', '.');
      if (/^0[1-9]$/.test(m[1])) label = +('0.' + m[1].slice(1));
      if (!(label > 0 && label <= 100)) continue;
      let rest = m[2], pace = 0;
      const colon = rest.match(/(?<![\d:])(\d{1,2}):([0-5]\d)(?![\d:])/);
      if (colon) { pace = +colon[1] * 60 + +colon[2]; rest = rest.slice(colon.index + colon[0].length) }
      else { const lost = rest.match(/^(\d{1,2})([0-5]\d)\b/); if (lost) { pace = +lost[1] * 60 + +lost[2]; rest = rest.slice(lost[0].length) } }
      if (!(pace >= 120 && pace <= 1800)) continue;
      const elev = rest.match(/^\s*(?:\/\s*km\s*)?([+-]?\d{1,3})(?![.,:]\d)(?:\s*m)?\b/);
      if (found.splits.some(s => s.label === label)) continue;
      found.splits.push({ label, pace, elev: elev ? +elev[1] : null });
    }
  }
  found.date = ocrDate(text, today);
  const titleRe = /^(corsa|uscita|allenamento|camminata|giro)\b.*|\b(morning|afternoon|evening|night|lunch|midday)\s+run\b|\bcorsa\s+(mattutina|pomeridiana|serale|notturna|all.ora di pranzo)\b/i;
  const plain = lines.filter(l => l.length > 4 && l.length < 90 && !ocrValues(l).length && !ocrLabels(l).length && !/strava|garmin|nike|kudos|segui|follow|condividi|share/i.test(l));
  found.title = plain.find(l => titleRe.test(l)) || plain.find(l => /corsa|run|giro|allenamento|mattin|pomerigg|sera/i.test(l)) || null;
  if (found.title) found.from.title = found.title;
  if (found.date) found.from.date = lines.find(l => ocrDate(l, today) === found.date) || 'testo dell’immagine';
  return found;
}

// Unisce i dati di più screenshot e controlla che distanza, tempo e passo siano coerenti.
function parseRunText(texts, today = new Date()) {
  const parts = (Array.isArray(texts) ? texts : [texts]).map(t => parseRunTextOne(t || '', today));
  const out = { splits: [], from: {}, warnings: [], derived: {} };
  for (const p of parts) {
    for (const k of ['title', 'date', 'distance', 'moving', 'elapsed', 'pace']) if (out[k] == null && p[k] != null) { out[k] = p[k]; out.from[k] = p.from[k] }
    for (const s of p.splits) if (!out.splits.some(x => x.label === s.label)) out.splits.push(s);
  }
  // i km interi in ordine, il tratto finale parziale (es. 0,3 km) in fondo
  const splitOrder = s => Number.isInteger(s.label) ? s.label : 1e3 + s.label;
  out.splits.sort((a, b) => splitOrder(a) - splitOrder(b));
  // l'OCR può perdere la virgola: 502 km → 5,02 km, se il passo lo conferma
  if (out.distance != null && out.moving && out.distance > 60 && Number.isInteger(out.distance)) {
    for (const d of [10, 100]) { const k = out.distance / d, p = out.moving / k; if (out.pace ? Math.abs(p / out.pace - 1) < .06 : p > 150 && p < 1200) { out.warnings.push('Ho letto ' + out.distance + ' km: probabilmente è ' + numberIT(k) + ' km (la virgola non era leggibile).'); out.distance = k; break } }
  }
  if (out.distance == null && out.moving && out.pace) { out.distance = Math.round(out.moving / out.pace * 100) / 100; out.derived.distance = true }
  if (out.moving == null && out.distance && out.pace) { out.moving = Math.round(out.distance * out.pace); out.derived.moving = true }
  if (out.distance && out.moving && out.pace) {
    const p = out.moving / out.distance;
    if (Math.abs(p / out.pace - 1) > .06) out.warnings.push('Distanza e tempo danno un passo di ' + fmtPace(p) + '/km, ma lo screenshot indica ' + fmtPace(out.pace) + '/km: controlla i numeri.');
  }
  if (out.elapsed && out.moving && out.elapsed < out.moving) { [out.elapsed, out.moving] = [out.moving, out.elapsed]; out.warnings.push('Ho scambiato tempo trascorso e tempo in movimento: il trascorso deve essere il maggiore.') }
  if (out.date && out.date > dayKey(today)) out.warnings.push('La data letta è nel futuro: controllala.');
  if (out.distance && out.splits.length) {
    const whole = out.splits.filter(s => Number.isInteger(s.label)).length;
    if (whole > Math.ceil(out.distance) + 1) out.warnings.push('Ci sono più intertempi (' + whole + ') dei km della corsa: alcuni potrebbero essere letti male.');
    const missing = []; for (let i = 1; i <= Math.floor(out.distance); i++) if (!out.splits.some(s => s.label === i)) missing.push(i);
    if (missing.length && missing.length < Math.floor(out.distance)) out.warnings.push('Mancano gli intertempi dei km ' + missing.join(', ') + ': aggiungi lo screenshot che li contiene o inseriscili a mano.');
  }
  out.km = out.distance;
  return out;
}
// Nome storico, usato in passato: resta disponibile.
function parseStravaText(text) { return parseRunText([text]) }

let ocrLoader;
function loadOCR() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (ocrLoader) return ocrLoader;
  ocrLoader = new Promise((resolve, reject) => { const script = document.createElement('script'); script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; script.onload = () => resolve(window.Tesseract); script.onerror = () => { ocrLoader = null; script.remove(); reject(Error('Impossibile caricare il lettore. Verifica la connessione e riprova.')) }; document.head.append(script) }); return ocrLoader;
}
function mountScreenshots(host, apply) {
  host.innerHTML = '<span class="eyebrow">Importa da screenshot</span><h2>Parti dai tuoi screenshot</h2><p class="muted">Funziona con Strava, Garmin, Nike Run Club e altre app. Aggiungi fino a 6 immagini della stessa corsa, intertempi compresi: sceglile, trascinale qui o incollale con Ctrl+V.</p><input id="shotFiles" type="file" accept="image/png,image/jpeg,image/webp" multiple hidden><div class="shotDrop" id="shotDrop"><div class="eactions"><button type="button" class="btn" id="addShots">+ Aggiungi immagini</button><button type="button" class="btn primary" id="readShots" disabled>Leggi immagini</button></div><div id="shotList" class="shotList"></div></div><p id="shotStatus" role="status" class="muted"></p><div id="shotReview"></div><p class="muted efine">I dati riconosciuti sono modificabili e vengono copiati nel modulo solo quando lo chiedi. Le immagini vengono lette in questo browser e restano sul dispositivo; la prima volta serve Internet per caricare il lettore.</p>';
  const q = s => host.querySelector(s), shots = []; let active = false, worker = null;
  function draw() {
    q('#shotList').replaceChildren();
    for (const shot of shots) {
      const item = document.createElement('div'); item.className = 'shot';
      item.innerHTML = '<img alt="Anteprima screenshot"><button type="button" class="btn" aria-label="Rimuovi immagine">×</button><small></small><span class="shotState"></span><button type="button" class="btn useMap">Usa come mappa</button>';
      item.querySelector('.useMap').onclick = () => apply({ mapPhoto: shot.url }); item.querySelector('img').src = shot.url; item.querySelector('small').textContent = shot.file.name || 'Immagine incollata';
      item.querySelector('.shotState').textContent = shot.state || '';
      item.querySelector('button').onclick = () => { const i = shots.indexOf(shot); if (i >= 0) shots.splice(i, 1); URL.revokeObjectURL(shot.url); q('#shotReview').replaceChildren(); draw(); q('#shotStatus').textContent = 'Immagine rimossa. Le proposte precedenti sono state cancellate.' };
      q('#shotList').append(item);
    }
    q('#readShots').disabled = !shots.length || active;
  }
  function addFiles(files) {
    let added = 0;
    for (const file of files) {
      if (shots.length >= 6) { q('#shotStatus').textContent = 'Puoi caricare al massimo 6 immagini.'; break }
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 15 * 1024 * 1024) { q('#shotStatus').textContent = 'Scegli un’immagine PNG, JPG o WebP entro 15 MB.'; continue }
      shots.push({ id: crypto.randomUUID?.() || Math.random().toString(36), file, url: URL.createObjectURL(file), text: '', state: 'Da leggere' }); added++;
    }
    if (added) { q('#shotReview').replaceChildren(); q('#shotStatus').textContent = added + (added === 1 ? ' immagine aggiunta.' : ' immagini aggiunte.') + ' Premi Leggi immagini.' }
    draw();
  }
  q('#addShots').onclick = () => q('#shotFiles').click();
  q('#shotFiles').onchange = e => { addFiles([...e.target.files]); e.target.value = '' };
  const drop = q('#shotDrop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over') };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addFiles([...e.dataTransfer.files]) };
  const onPaste = e => { if (!host.isConnected) { document.removeEventListener('paste', onPaste); return } const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/')); if (files.length) { e.preventDefault(); addFiles(files) } };
  document.addEventListener('paste', onPaste);

  // Prepara l'immagine per l'OCR: scala di grigi, contrasto, inversione dei temi scuri, ingrandimento se piccola.
  async function inputCanvas(shot) {
    const img = new Image(); img.src = shot.url; await img.decode();
    const long = Math.max(img.width, img.height), ratio = long > 2600 ? 2600 / long : img.width < 900 ? Math.min(2, 1400 / img.width) : 1;
    const c = document.createElement('canvas'); c.width = Math.round(img.width * ratio); c.height = Math.round(img.height * ratio);
    const ctx = c.getContext('2d'); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(img, 0, 0, c.width, c.height);
    const pixels = ctx.getImageData(0, 0, c.width, c.height), data = pixels.data, hist = new Uint32Array(256);
    let sum = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) { const l = Math.round(.299 * data[i] + .587 * data[i + 1] + .114 * data[i + 2]); data[i] = l; hist[l]++; sum += l; n++ }
    const invert = sum / n < 110;
    let lo = 0, hi = 255, acc = 0; for (; lo < 255 && (acc += hist[lo]) < n * .01; lo++); acc = 0; for (; hi > 0 && (acc += hist[hi]) < n * .01; hi--);
    const span = Math.max(30, hi - lo);
    for (let i = 0; i < data.length; i += 4) { let v = (data[i] - lo) * 255 / span; v = Math.max(0, Math.min(255, v)); if (invert) v = 255 - v; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255 }
    ctx.putImageData(pixels, 0, 0); return c;
  }
  function propose() {
    const found = parseRunText(shots.map(s => s.text));
    const review = q('#shotReview');
    review.innerHTML = '<h3>Controlla i dati riconosciuti</h3><p class="muted">Modifica i valori e lascia spuntati solo quelli da copiare nel modulo. Il pulsante non salva la corsa.</p><div class="ocrWarnings"></div><div class="ocrFields"></div><button type="button" class="btn primary" id="applyShots">Usa questi dati nel modulo</button><details class="ocrText"><summary>Testo letto dalle immagini</summary><p class="muted">Se un numero è sbagliato puoi correggerlo qui e ricalcolare.</p><button type="button" class="btn" id="reparseOCR">Ricalcola i dati</button></details>';
    for (const shot of shots) { const area = document.createElement('textarea'); area.rows = 8; area.value = shot.text; area.setAttribute('aria-label', 'Testo di ' + (shot.file.name || 'immagine')); area.oninput = () => shot.text = area.value; review.querySelector('.ocrText').insertBefore(area, q('#reparseOCR')) }
    q('#reparseOCR').onclick = propose;
    review.querySelector('.ocrWarnings').innerHTML = found.warnings.map(w => '<p class="ocrWarn">' + esc(w) + '</p>').join('');
    const roads = document.createElement('div'); review.append(roads);
    (async () => {
      const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); const raw = norm(shots.map(s => s.text).join(' ')), names = new Map();
      for (const key of Object.keys(localStreetTiles)) { const [z, x, y] = key.split('/').map(Number); for (const feature of await getStreetTile(z, x, y)) { if (feature.name !== 'transportation_name' || !feature.label || !raw.includes(norm(feature.label)) || names.has(feature.label)) continue; const path = feature.paths[0], pt = path?.[Math.floor(path.length / 2)]; if (!pt) continue; const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * (y + pt[1] / feature.extent) / 2 ** z))) * 180 / Math.PI, lon = (x + pt[0] / feature.extent) / 2 ** z * 360 - 180; names.set(feature.label, [lat, lon]) } }
      if (!names.size || !roads.isConnected) return; roads.innerHTML = '<h3>Strade riconosciute nella zona di Granarolo</h3><p>Tocca i nomi nell’ordine percorso. Ogni tappa è una posizione indicativa sulla strada: controlla il risultato sulla mappa.</p>'; for (const [name, pt] of names) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = '+ ' + name; b.onclick = () => apply({ roadPoint: pt }); roads.append(b) }
    })().catch(() => { });
    const src = (k, fallback) => found.derived[k] ? 'Calcolato da passo e ' + fallback : found.from[k] ? 'Letto da «' + found.from[k].slice(0, 60) + '»' : 'Non trovato: inseriscilo a mano';
    const options = [['title', 'Titolo', found.title, src('title')], ['date', 'Data', found.date, src('date')], ['km', 'Distanza (km)', found.km != null ? String(Math.round(found.km * 1000) / 1000).replace('.', ',') : '', src('distance', 'tempo')], ['moving', 'Tempo in movimento', found.moving ? fmtTime(found.moving) : '', src('moving', 'distanza')], ['elapsed', 'Tempo trascorso', found.elapsed ? fmtTime(found.elapsed) : '', src('elapsed')]];
    for (const [name, label, v, from] of options) {
      const row = document.createElement('label'); row.className = 'ocrChoice';
      row.innerHTML = '<input type="checkbox" ' + (v ? 'checked' : '') + '><span>' + label + '</span><input class="ocrValue" aria-label="' + label + ' riconosciuto" value="' + esc(v || '') + '"><small class="ocrFrom">' + esc(from) + '</small>';
      row.dataset.field = name; review.querySelector('.ocrFields').append(row);
    }
    if (found.pace) review.querySelector('.ocrFields').insertAdjacentHTML('beforeend', '<p class="muted ocrPace">Passo medio indicato: ' + fmtPace(found.pace) + '/km (usato per verificare distanza e tempo).</p>');
    if (found.splits.length) {
      const row = document.createElement('label'); row.className = 'ocrSplit'; row.innerHTML = '<input type="checkbox" id="useShotSplits" checked> Copia gli intertempi riconosciuti (' + found.splits.length + ')'; review.insertBefore(row, q('#applyShots'));
      const list = document.createElement('ol'); list.className = 'ocrSplitList';
      list.innerHTML = found.splits.map(s => '<li><b>' + (Number.isInteger(s.label) ? 'Km ' + s.label : numberIT(s.label) + ' km') + '</b><span>' + fmtPace(s.pace) + '/km</span><small>' + (s.elev != null ? (s.elev > 0 ? '+' : '') + s.elev + ' m' : '') + '</small></li>').join('');
      review.insertBefore(list, q('#applyShots'));
    }
    q('#applyShots').onclick = () => {
      const selected = {};
      for (const row of review.querySelectorAll('[data-field]')) if (row.querySelector('[type=checkbox]').checked) { let v = row.querySelector('.ocrValue').value.trim(); if (row.dataset.field === 'km') v = v.replace(',', '.'); selected[row.dataset.field] = v }
      if (q('#useShotSplits')?.checked) selected.splits = found.splits;
      apply(selected); q('#shotStatus').textContent = 'Dati copiati nel modulo. Controlla ogni campo e premi Salva attività quando è tutto corretto.';
    };
    const got = ['km', 'moving', 'date'].filter(k => found[k]).length;
    q('#shotStatus').textContent = got === 3 ? 'Lettura completata: controlla i dati qui sotto.' : 'Lettura completata, ma alcuni dati mancano. Completali qui sotto o aggiungi un altro screenshot.';
  }
  const cleanup = new MutationObserver(() => { if (host.isConnected) return; cleanup.disconnect(); document.removeEventListener('paste', onPaste); for (const shot of shots) URL.revokeObjectURL(shot.url); if (worker) worker.terminate().catch(() => { }); }); cleanup.observe(app, { childList: true });
  q('#readShots').onclick = async () => {
    if (active) return; active = true; draw(); q('#shotReview').replaceChildren();
    try {
      q('#shotStatus').textContent = 'Caricamento del lettore…'; const T = await loadOCR();
      let current = null;
      worker = await T.createWorker('ita+eng', 1, { logger: m => { if (host.isConnected && m.status === 'recognizing text' && current) { current.state = 'Lettura ' + Math.round(m.progress * 100) + '%'; q('#shotStatus').textContent = 'Lettura immagine ' + (shots.indexOf(current) + 1) + ' di ' + shots.length + ' · ' + Math.round(m.progress * 100) + '%'; const el = q('#shotList').children[shots.indexOf(current)]?.querySelector('.shotState'); if (el) el.textContent = current.state } } });
      await worker.setParameters({ preserve_interword_spaces: '1' });
      for (const shot of shots.slice()) { if (!shots.includes(shot) || !host.isConnected) continue; current = shot; const result = await worker.recognize(await inputCanvas(shot)); shot.text = result.data.text; shot.state = 'Letta ✓'; draw() }
      if (!host.isConnected) return;
      propose();
    } catch (e) { if (host.isConnected) q('#shotStatus').textContent = 'Lettura non riuscita. ' + e.message + ' Puoi continuare a compilare a mano.' }
    finally { if (worker) { await worker.terminate(); worker = null } active = false; if (host.isConnected) draw() }
  };
}
