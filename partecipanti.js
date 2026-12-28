// Liste dei partecipanti. Stanno solo in questo telefono (localStorage): nessun nome viene mandato in rete.
const CHIAVE = 'escursioni-partecipanti';
const SPUNTE = [['confermato', 'Confermato'], ['presente', 'Presente'], ['saldato', 'Saldato']];
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const giorno = g => g ? new Date(g + 'T12:00').toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }) : 'Senza data';
const tutti = r => [r, ...(r.altri || [])]; // chi ha prenotato e chi porta con sé
const somma = (righe, k) => righe.reduce((t, r) => t + (k ? tutti(r).filter(x => x[k]).length : r.persone), 0);
const aperti = new Set(); // gruppi aperti nella lista
const persone = n => n === 1 ? '1 persona' : n + ' persone';

let liste = leggi(), bozza = null, sporca = false;
function leggi() { try { return (JSON.parse(localStorage.getItem(CHIAVE)) || []).map(l => ({ ...l, righe: l.righe.map(Interprete.converti) })); } catch { return []; } }
function salva() {
  try { localStorage.setItem(CHIAVE, JSON.stringify(liste)); return true; }
  catch { alert('Il telefono non mi lascia salvare la lista. Libera spazio o esci dalla navigazione in incognito.'); return false; }
}
const trova = i => liste.find(l => l.id === i);

// ---------- schermate: #  · #nuova[/id] · #modifica · #lista/id ----------
function mostra() {
  const [dove, i] = location.hash.slice(1).split('/');
  if (dove === 'lista' && trova(i)) lista(trova(i));
  else if (dove === 'nuova') messaggio(trova(i));
  else if (dove === 'modifica' && bozza) modifica();
  else casa();
  scrollTo(0, 0);
}
let qui = location.hash;
addEventListener('popstate', () => {
  if (qui === '#modifica' && sporca && location.hash !== '#modifica' && !confirm('Uscire senza salvare la lista?')) { history.pushState(null, '', '#modifica'); return; }
  sporca = false; qui = location.hash; mostra();
});
function vai(h, sostituisci) { history[sostituisci ? 'replaceState' : 'pushState']({ dentro: true }, '', h || location.pathname); qui = location.hash; mostra(); }
const indietro = '<button class="back" data-a="indietro">‹ Indietro</button>';

function casa() {
  const ordinate = [...liste].sort((a, b) => (b.giorno || '').localeCompare(a.giorno || ''));
  app.innerHTML = `<a class="back" href="./">‹ Escursioni</a><h1>Partecipanti</h1>
    <div class="azioni"><button class="primary" data-a="nuova">+ Nuova lista dal messaggio</button></div>
    ${ordinate.map(l => `<button class="voce" data-a="apri" data-id="${l.id}">${esc(l.titolo || 'Senza titolo')}<small>${giorno(l.giorno)} · ${persone(somma(l.righe))} · ${somma(l.righe, 'presente')} presenti</small></button>`).join('') || '<p class="sub">Nessuna lista. Copia da WhatsApp il messaggio con i nomi e incollalo qui.</p>'}
    <p class="stato" id="offline"></p><p class="stato">Le liste restano solo in questo telefono.</p>`;
  statoOffline();
}

function messaggio(l) {
  app.innerHTML = `${indietro}<h1>${l ? 'Aggiorna ' + esc(l.titolo || 'lista') : 'Nuova lista'}</h1>
    <p class="sub">${l ? 'Incolla il messaggio aggiornato: spunte e note di chi c’è già restano.' : 'Incolla il messaggio WhatsApp, oppure scegli uno screenshot.'}</p>
    <textarea id="testo" rows="10" aria-label="Messaggio" placeholder="ETNA 29&#10;Maria&#10;Luca +2&#10;…"></textarea>
    <p class="stato" id="stato" role="status"></p>
    <div class="azioni"><button data-a="incolla">Incolla</button><label>Da screenshot<input type="file" id="foto" accept="image/*"></label>
    <button class="primary" data-a="interpreta" data-id="${l ? l.id : ''}">Trova i partecipanti</button></div>`;
}

function modifica() {
  const b = bozza;
  app.innerHTML = `${indietro}<h1>Controlla la lista</h1>
    <div class="testata"><label class="f">Escursione<input type="text" data-t="titolo" value="${esc(b.titolo)}"></label><label class="f">Giorno<input type="date" data-t="giorno" value="${b.giorno || ''}"></label></div>
    ${b.ignorate.length ? `<div class="avviso">Righe che non mi sembrano nomi:<ul>${b.ignorate.map((t, i) => `<li><span>${esc(t)}</span><button data-a="recupera" data-i="${i}">Aggiungi</button></li>`).join('')}</ul></div>` : ''}
    <p class="stato" id="conto"></p>
    <div>${b.righe.map((r, i) => `<div class="m">${r.stato === 'nuovo' ? '<em>Nuovo</em>' : r.stato === 'tolto' ? '<em>Non è più nel messaggio: toglilo con ✕ se non viene</em>' : ''}<input type="text" data-r="${i}" data-k="nome" value="${esc(r.nome)}" aria-label="Nome" placeholder="Nome"><input type="number" class="n" data-r="${i}" data-k="persone" value="${r.persone}" min="1" max="99" inputmode="numeric" aria-label="Quante persone"><button data-a="togli" data-i="${i}" aria-label="Togli ${esc(r.nome)}">✕</button><input type="text" class="nota" data-r="${i}" data-k="nota" value="${esc(r.nota)}" aria-label="Nota" placeholder="Nota"></div>`).join('')}</div>
    <div class="azioni"><button data-a="aggiungi">+ Aggiungi persona</button></div>
    <div class="fondo"><button class="primary" data-a="salva">Salva la lista</button></div>`;
  conto();
}
function conto() { $('#conto').textContent = `${bozza.righe.length} nomi, ${persone(somma(bozza.righe))} in tutto`; }

const caselle = (x, i, j, nome) => SPUNTE.map(([k, n]) => `<label><input type="checkbox" data-s="${k}" data-i="${i}" data-j="${j}" ${x[k] ? 'checked' : ''} aria-label="${n}: ${esc(nome)}"></label>`).join('');
const quantiPresenti = r => `${tutti(r).filter(x => x.presente).length} di ${r.persone} presenti`;
function prenotazione(r, i) {
  const nota = r.nota ? `<small>${esc(r.nota)}</small>` : '', aperto = aperti.has(r.id);
  const nome = r.persone > 1
    ? `<button class="apri" data-a="gruppo" data-i="${i}" aria-expanded="${aperto}" aria-controls="g${i}"><span class="freccia">▸</span> ${esc(r.nome)} <span class="quanti">+${r.persone - 1}</span><small id="c${i}">${quantiPresenti(r)}</small>${nota}</button>`
    : `<div>${esc(r.nome)}${nota}</div>`;
  return `<div class="r p ${r.presente ? 'ok' : ''}">${nome}${caselle(r, i, 0, r.nome)}</div>` + (r.persone > 1 ? `<div class="gruppo" id="g${i}" ${aperto ? '' : 'hidden'}>${r.altri.map((x, n) => {
    const chi = `Persona ${n + 2}`;
    return `<div class="r p ${x.presente ? 'ok' : ''}"><div><input type="text" data-n="${i}" data-j="${n + 1}" value="${esc(x.nome)}" placeholder="${chi}" aria-label="Nome: ${chi} con ${esc(r.nome)}"></div>${caselle(x, i, n + 1, x.nome || `${chi} con ${r.nome}`)}</div>`;
  }).join('')}</div>` : '');
}

function lista(l) {
  app.innerHTML = `${indietro}<h1>${esc(l.titolo || 'Senza titolo')}</h1><p class="sub">${giorno(l.giorno)}</p>
    <div class="r testa" id="testa"></div>
    ${l.righe.map(prenotazione).join('')}
    <div class="azioni"><button data-a="modifica" data-id="${l.id}">Modifica o aggiungi</button><button data-a="aggiorna" data-id="${l.id}">Aggiorna dal messaggio</button><button data-a="copia" data-id="${l.id}">Copia per Google Sheets</button><button class="danger" data-a="elimina" data-id="${l.id}">Elimina lista</button></div>
    <p class="stato" id="stato" role="status"></p>`;
  totali(l);
}
function totali(l) { $('#testa').innerHTML = `<span><b>${somma(l.righe)}</b>Persone</span>` + SPUNTE.map(([k, n]) => `<span><b>${somma(l.righe, k)}</b>${n}</span>`).join(''); }

// ---------- lettura dello screenshot (serve internet, l'immagine non lascia il telefono) ----------
const OCR = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let ocr;
const caricaOcr = () => ocr ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = OCR; s.onload = ok; s.onerror = () => { ocr = null; s.remove(); no(new Error('rete')); }; document.head.append(s); });
// Porta tutto a testo nero su bianco: spariscono lo sfondo di WhatsApp e il tema scuro.
async function prepara(file) {
  const img = await createImageBitmap(file), scala = Math.min(2, 2400 / Math.max(img.width, img.height) > 1 ? 2 : 1);
  const c = document.createElement('canvas'); c.width = img.width * scala; c.height = img.height * scala;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data, grigi = new Uint8Array(p.length / 4), conta = new Array(256).fill(0);
  for (let i = 0; i < grigi.length; i++) conta[grigi[i] = p[i * 4] * .3 + p[i * 4 + 1] * .59 + p[i * 4 + 2] * .11]++;
  let meta = 0, sfondo = 0; while ((meta += conta[sfondo]) < grigi.length / 2) sfondo++;
  const scuro = sfondo < 128;
  for (let i = 0; i < grigi.length; i++) {
    const v = scuro ? 255 - (grigi[i] - sfondo) * 255 / (255 - sfondo) : grigi[i] * 255 / sfondo; // 255 = sfondo, 0 = testo
    p[i * 4] = p[i * 4 + 1] = p[i * 4 + 2] = Math.max(0, Math.min(255, (v - 40) * 255 / 60)); // il grigio di orari e "Modificato" diventa bianco
  }
  g.putImageData(d, 0, 0); return c;
}
async function leggiFoto(file) {
  const campo = $('#testo'), di = t => { const s = $('#stato'); if (s) s.textContent = t; };
  let w;
  try {
    di('Preparo la lettura…'); const tela = await prepara(file);
    if (!navigator.onLine) throw new Error('rete');
    await caricaOcr();
    w = await Tesseract.createWorker('ita', 1, { errorHandler() {}, logger: m => m.status === 'recognizing text' && di(`Leggo lo screenshot… ${Math.round(m.progress * 100)}%`) });
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    const { data } = await w.recognize(tela);
    if (!campo.isConnected) return;
    // Una parola staccata da molto spazio è l'orario del messaggio, non il nome: si taglia lì.
    campo.value = data.lines.map(({ words, bbox }) => {
      const fine = words.findIndex((x, i) => i && x.bbox.x0 - words[i - 1].bbox.x1 > 2 * (bbox.y1 - bbox.y0));
      return (fine < 0 ? words : words.slice(0, fine)).map(x => x.text).join(' ');
    }).join('\n').trim();
    di(campo.value ? 'Ecco cosa ho letto. Correggi se serve, poi tocca “Trova i partecipanti”.' : 'Non ho trovato testo in questa immagine.');
  } catch { di('Non riesco a leggere lo screenshot: per questo serve internet. Puoi incollare o scrivere i nomi qui sopra.'); }
  finally { w?.terminate(); }
}

// ---------- azioni ----------
const nuovaRiga = (r = {}) => ({ id: id(), nome: '', persone: 1, nota: '', ...r });
const AZIONI = {
  indietro: () => history.state?.dentro ? history.back() : vai('', true),
  nuova: () => vai('#nuova'),
  apri: b => vai('#lista/' + b.dataset.id),
  aggiorna: b => vai('#nuova/' + b.dataset.id),
  async incolla() {
    try { $('#testo').value = await navigator.clipboard.readText(); $('#stato').textContent = ''; }
    catch { $('#stato').textContent = 'Tieni premuto nel riquadro e scegli Incolla.'; $('#testo').focus(); }
  },
  interpreta(b) {
    const r = Interprete.interpreta($('#testo').value), l = trova(b.dataset.id);
    if (!r.righe.length && !r.ignorate.length) return $('#stato').textContent = 'Incolla prima il messaggio con i nomi.';
    bozza = { id: l?.id, titolo: l ? l.titolo : r.titolo, giorno: l ? l.giorno : r.giorno, ignorate: r.ignorate, righe: l ? Interprete.unisci(l.righe, r.righe).map(nuovaRiga) : r.righe.map(nuovaRiga) };
    vai('#modifica', true); sporca = true;
  },
  gruppo(b) {
    const r = trova(location.hash.split('/')[1]).righe[b.dataset.i], apri = !aperti.has(r.id);
    aperti[apri ? 'add' : 'delete'](r.id); b.setAttribute('aria-expanded', apri); $('#g' + b.dataset.i).hidden = !apri;
  },
  modifica(b) { const l = trova(b.dataset.id); bozza = { ...l, ignorate: [], righe: l.righe.map(r => ({ ...r })) }; vai('#modifica'); },
  togli(b) { bozza.righe.splice(+b.dataset.i, 1); sporca = true; modifica(); },
  recupera(b) { bozza.righe.push(nuovaRiga({ nome: bozza.ignorate.splice(+b.dataset.i, 1)[0] })); sporca = true; modifica(); },
  aggiungi() { bozza.righe.push(nuovaRiga()); sporca = true; modifica(); app.querySelector('.m:last-child [data-k=nome]').focus(); },
  salva() {
    const { ignorate, ...b } = bozza, l = { ...b, id: b.id || id(), titolo: b.titolo.trim(), righe: b.righe.filter(r => r.nome.trim()).map(({ stato, ...r }) => Interprete.gruppo({ ...r, nome: r.nome.trim() })) };
    if (!l.righe.length) return alert('Scrivi almeno un nome.');
    const prima = liste; liste = trova(l.id) ? liste.map(x => x.id === l.id ? l : x) : [...liste, l];
    if (!salva()) { liste = prima; return; }
    navigator.storage?.persist?.(); // chiede al telefono di non cancellare le liste per fare spazio
    sporca = false; bozza = null;
    b.id ? history.back() : vai('#lista/' + l.id, true); // una lista che c'era già è la schermata precedente
  },
  async copia(b) {
    const l = trova(b.dataset.id), cella = s => { s = String(s).replace(/[\t\n]/g, ' '); return /^[=+\-@]/.test(s) ? "'" + s : s; };
    const righe = [['Evento', [l.titolo, l.giorno?.split('-').reverse().join('/')].filter(Boolean).join(' ')], ['Nome', ...SPUNTE.map(s => s[1]), 'Note'],
      ...l.righe.flatMap(r => tutti(r).map((x, n) => [n ? `${x.nome || 'Persona ' + (n + 1)} (con ${r.nome})` : r.nome, ...SPUNTE.map(([k]) => x[k] ? 'Sì' : 'No'), n ? '' : r.nota])), [`Totale (${persone(somma(l.righe))})`, ...SPUNTE.map(([k]) => somma(l.righe, k)), '']];
    try { await navigator.clipboard.writeText(righe.map(r => r.map(cella).join('\t')).join('\n')); $('#stato').textContent = 'Copiata: in Google Sheets tocca la cella A1 e incolla.'; }
    catch { $('#stato').textContent = 'Il telefono non mi lascia copiare.'; }
  },
  elimina(b) {
    const l = trova(b.dataset.id); if (!confirm(`Eliminare la lista "${l.titolo || 'Senza titolo'}"?`)) return;
    liste = liste.filter(x => x !== l); salva(); AZIONI.indietro();
  },
};
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) AZIONI[b.dataset.a](b); });
app.addEventListener('input', e => {
  const { t, r, k, n, j } = e.target.dataset, v = e.target.value;
  if (n) { tutti(trova(location.hash.split('/')[1]).righe[n])[j].nome = v; salva(); return; }
  if (t) bozza[t] = v; else if (r) bozza.righe[r][k] = k === 'persone' ? Math.min(99, Math.max(1, Math.round(+v) || 1)) : v; else return;
  sporca = true; conto();
});
app.addEventListener('change', e => {
  const { s, i, j } = e.target.dataset;
  if (e.target.id === 'foto') { const f = e.target.files[0]; e.target.value = ''; if (f) leggiFoto(f); }
  else if (s) {
    const l = trova(location.hash.split('/')[1]), r = l.righe[i], x = tutti(r)[j]; x[s] = e.target.checked;
    if (!salva()) { x[s] = !x[s]; e.target.checked = x[s]; }
    e.target.closest('.p').classList.toggle('ok', !!x.presente); if (r.persone > 1) $('#c' + i).textContent = quantiPresenti(r); totali(l);
  }
});
app.addEventListener('paste', e => { const f = [...e.clipboardData.files].find(f => f.type.startsWith('image/')); if (f && $('#testo')) { e.preventDefault(); leggiFoto(f); } });
// aperta due volte (app e browser): si riparte sempre dai dati più recenti
addEventListener('storage', e => { if (e.key === CHIAVE) { liste = leggi(); if (['', '#lista'].includes(location.hash.split('/')[0])) mostra(); } });

let pronta = false;
function statoOffline() { const p = $('#offline'); if (p) p.textContent = pronta ? '✓ Pronta: si apre anche senza internet.' : 'serviceWorker' in navigator ? 'Preparo la pagina per l’uso senza internet…' : 'Questo browser non può aprirla senza internet: usa Chrome.'; }
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.ready.then(() => { pronta = true; statoOffline(); });
}
mostra();
