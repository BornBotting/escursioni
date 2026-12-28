// Interprete del messaggio WhatsApp: testo → { titolo, giorno, righe:[{nome, persone, nota}], ignorate:[…] }.
// Sono regole, non un'intelligenza artificiale: funziona anche senza internet. Quello che non capisce finisce in "ignorate", mai buttato in silenzio.
(function (root) {
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const MESE = '(gen(?:naio)?|feb(?:braio)?|mar(?:zo)?|apr(?:ile)?|mag(?:gio)?|giu(?:gno)?|lug(?:lio)?|ago(?:sto)?|set(?:t(?:embre)?)?|ott(?:obre)?|nov(?:embre)?|dic(?:embre)?)';
  const GIORNO = /(?<!\p{L})(?:luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|lun|mar|mer|gio|ven|sab|dom)(?!\p{L})\.?/giu;
  const ORA = /(?<!\p{L})(?:(?:alle\s+)?(?:ore|h)\s*\d{1,2}(?:[:.]\d{2})?|alle\s+\d{1,2}(?:[:.]\d{2})?|\d{1,2}:\d{2})(?!\d)/giu;
  // "[28/12/26, 17:42] Anna: " oppure "28/12/26, 17:42 - Anna: ": WhatsApp lo aggiunge copiando più messaggi
  const MITTENTE = /^\[?\d{1,2}\/\d{1,2}(?:\/\d{2,4})?,?\s+\d{1,2}:\d{2}(?::\d{2})?\]?\s*(?:-\s*)?[^:]{1,40}:\s*/;
  const ATTESA = /^(?:in\s+)?(?:forse|(?:lista\s+(?:d['’]\s*|di\s+)?)?attesa|da confermare|riserve?)$/i;
  const CONFERMATI = /^(?:partecipanti|confermat[iaoe]|presenti|lista(?: partecipanti)?|iscritti|adesioni)$/i;
  const CHIACCHIERE = /^(?:ciao|salve|buongiorno|buonasera|ragazz[ie]|grazie(?! \p{Lu})|totale|tot\b|modificat[oa]|inoltrato|ritrovo|appuntamento|partenza|punto d['’]incontro|costo|prezzo|quota|info|nota bene|chi (?:viene|c['’]è|manca|vuole)|scriv\p{L}+|copia\p{L}* e incolla\p{L}*|aggiung\p{L}+)(?!\p{L})/iu;
  const TITOLO = /(?<!\p{L})(?:escursion[ei]|trekking|gita|uscita|lista|partecipanti|passeggiata|sunset|ciaspolata)(?!\p{L})/iu;

  const pulisci = s => s.replace(/^[^\p{L}\p{N}(+]+/u, '').replace(/[^\p{L}\p{N}).'’]+$/u, '').replace(/\s+/g, ' ').trim();
  const iso = (a, m, g) => { const d = new Date(Date.UTC(a, m, g)); return d.getUTCMonth() === m && d.getUTCDate() === g ? d.toISOString().slice(0, 10) : null; };

  // Trova la data nel titolo e la toglie. Senza mese o anno sceglie la prima data possibile da oggi in poi.
  function data(s, oggi) {
    const da = iso(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
    let m, giorno = null;
    if ((m = s.match(/(?<!\d)(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}|\d{2}))?(?!\d)/)) || (m = s.match(new RegExp(`(?<!\\d)(\\d{1,2})\\s*°?\\s+${MESE}(?!\\p{L})\\.?(?:\\s+(\\d{4}))?`, 'iu')))) {
      const mese = /\d/.test(m[2]) ? m[2] - 1 : MESI.findIndex(x => x.startsWith(m[2].toLowerCase().slice(0, 3)));
      if (m[3]) giorno = iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], mese, +m[1]);
      else for (let a = oggi.getFullYear(); a < oggi.getFullYear() + 5 && !(giorno >= da); a++) giorno = iso(a, mese, +m[1]);
    } else if ((m = s.match(/(?<![\d+])(\d{1,2})(?=\s*$)/)) || (m = s.replace(ORA, x => ' '.repeat(x.length)).match(/(?<![\d+])(\d{1,2})(?![\d:.\/]|\s*(?:km|m\b|€|euro|person|post))/i))) {
      for (let i = 0; i < 12 && !(giorno >= da); i++) giorno = iso(oggi.getFullYear() + Math.floor((oggi.getMonth() + i) / 12), (oggi.getMonth() + i) % 12, +m[1]);
    }
    return giorno ? { giorno, resto: s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length) } : { giorno: null, resto: s };
  }

  function titolo(s, oggi) {
    const d = data(s, oggi);
    let t = pulisci(d.resto.replace(ORA, ' ').replace(GIORNO, ' ')).replace(/^(?:lista\s+)?partecipanti\s+(?:a(?:ll['’]|l|lla)?\s+)?/i, '').replace(/\s+(?:del|di|il|per)$/i, '');
    if (t && t === t.toUpperCase()) t = t.toLowerCase().replace(/(?<![\p{L}])\p{L}/gu, c => c.toUpperCase());
    return { titolo: t, giorno: d.giorno };
  }

  // Una persona (o un gruppo): ricava quante sono e la nota.
  function persona(s) {
    let persone = 1; const note = [];
    const conta = n => { persone = Math.min(99, Math.max(1, n)); return ' '; };
    s = s.replace(/\(([^)]*)\)?/g, (_, t) => { t = t.trim(); const m = t.match(/^(\+|x\s*|in\s+)?\s*(\d{1,2})(?:\s*(?:persone|pax))?$/i); if (m) return conta(m[1] === '+' ? 1 + +m[2] : +m[2]); if (t) note.push(t); return ' '; });
    s = s.replace(/\+\s*(\d{1,2})(?:\s+(\p{Ll}[\p{L} ]*))?/u, (_, n, t) => { if (t) note.push('+' + n + ' ' + t.trim()); return conta(1 + +n); });
    s = s.replace(/(?:(?<!\p{L})(?:x|in|siamo in)\s*|\s)(\d{1,2})(?:\s*(?:persone|pax))?\s*$/iu, (_, n) => conta(+n));
    s = s.replace(/(?:,|:|\s[-–—])\s*(.+)$/, (_, t) => { note.push(t.trim()); return ''; });
    s = s.replace(/(?<!\p{L})(forse|da confermare)(?!\p{L})\??/iu, (_, t) => { note.push(t.toLowerCase()); return ' '; });
    if (/\?\s*$/.test(s)) note.push('forse');
    return { nome: pulisci(s), persone, nota: [...new Set(note)].join(', ') };
  }

  // "Lucia e Vera", "Marco + Anna", "Lucia, Vera, Davide" → più righe
  function dividi(s) {
    const senza = s.replace(/\([^)]*\)/g, m => m.replace(/./g, '_')), tagli = [];
    const minuscole = !/\p{Lu}/u.test(senza);
    for (const m of senza.matchAll(/\s+(?:e|ed)\s+|\s*[&\/;]\s*|\s*\+\s*(?=\p{L})|\s*,\s*/giu)) {
      const dopo = senza.slice(m.index + m[0].length);
      if (/^\p{Lu}/u.test(dopo) || (minuscole && /^\p{L}/u.test(dopo))) tagli.push([m.index, m.index + m[0].length]);
    }
    const out = []; let i = 0;
    for (const [a, b] of tagli) { out.push(s.slice(i, a)); i = b; }
    return [...out, s.slice(i)].filter(x => x.trim());
  }

  function interpreta(testo, oggi = new Date()) {
    const out = { titolo: '', giorno: null, righe: [], ignorate: [] };
    // un orario in fondo alla riga è quello del messaggio ("Capace   Modificato 17:42")
    const grezze = String(testo).replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').normalize('NFC').split(/\r?\n/)
      .map(r => r.replace(MITTENTE, '').replace(/\s*(?:modificat[oa]\s*)?\d{1,2}:\d{2}\s*[✓✔\/]*\s*$/i, m => /modificat/i.test(m) ? '' : m).trim());
    // data andata a capo negli screenshot: "domenica 3" / "gennaio"
    for (let i = grezze.length - 1; i > 0; i--) if (new RegExp(`^${MESE}(?!\\p{L})`, 'iu').test(grezze[i])) {
      let k = i - 1; while (k > 0 && !grezze[k]) k--;
      if (/\d$/.test(grezze[k])) { grezze[k] += ' ' + grezze[i]; grezze[i] = ''; }
    }
    let cerca = true, gruppo = '';
    grezze.forEach((riga, i) => {
      const numerata = /^\W*\d{1,3}\s*[.)\-–]\s*\p{L}/u.test(riga);
      let s = pulisci(riga.replace(/^[^\p{L}\p{N}]*\d{1,3}\s*[.)\-–]\s*(?=\p{L})/u, ''));
      if (!/\p{L}/u.test(s)) { if (/\d/.test(s) && !/^\d{1,3}[.)]?$/.test(s)) out.ignorate.push(riga); return; }
      const nudo = s.replace(/[:.]+$/, '').trim();
      if (ATTESA.test(nudo)) { gruppo = nudo.toLowerCase(); cerca = false; return; }
      if (CONFERMATI.test(nudo)) { gruppo = ''; return; }
      const parole = s.split(' ').length;
      if (CHIACCHIERE.test(s) || /https?:|www\./i.test(s)) { out.ignorate.push(riga); return; }
      if (cerca) {
        cerca = false;
        const resto = grezze.slice(i + 1).filter(r => /\p{L}/u.test(r)), maiuscolo = r => r === r.toUpperCase();
        const sotto = resto.length ? titolo(pulisci(resto[0]), oggi) : {}; // sotto c'è una riga con la sola data, o "Partecipanti:"
        const d = data(s, oggi), piu = /\+\s*\d/.test(s);
        if (!numerata && !piu && resto.length && (d.giorno || (sotto.giorno && !sotto.titolo) || CONFERMATI.test(pulisci(resto[0])) || TITOLO.test(s) || /:$/.test(riga) || (maiuscolo(s) && !resto.every(maiuscolo)) || (grezze[i + 1] === '' && i === grezze.findIndex(Boolean)))) {
          Object.assign(out, titolo(s, oggi)); return;
        }
      }
      // data su una riga a parte, subito sotto il titolo
      if (out.titolo && !out.giorno && !out.righe.length) {
        const d = titolo(s, oggi);
        if (d.giorno && !d.titolo) { out.giorno = d.giorno; return; }
        // la prima riga era il nome della chat, il titolo vero è questo
        if (d.giorno && !numerata && !/\+\s*\d/.test(s) && (TITOLO.test(s) || new RegExp(`\\d\\s*(?:[\\/]\\s*\\d|${MESE}(?!\\p{L}))`, 'iu').test(s))) { Object.assign(out, d); return; }
      }
      const pezzi = dividi(s);
      if (/(?:\?|!)\s*$/.test(riga) && parole > 3 || (pezzi.length === 1 && s.replace(/\([^)]*\)|[,:].*|\s[-–—]\s.*|\+.*/g, '').trim().split(' ').length > 5)) { out.ignorate.push(riga); return; }
      for (const p of pezzi) {
        const x = persona(p + (/\?\s*$/.test(riga) && pezzi.length === 1 ? '?' : ''));
        if (gruppo && !x.nota.includes(gruppo)) x.nota = [gruppo, x.nota].filter(Boolean).join(', ');
        if (/\p{L}{2}/u.test(x.nome)) out.righe.push(x); else out.ignorate.push(p.trim());
      }
    });
    return out;
  }

  // Messaggio aggiornato su una lista già iniziata: spunte e note restano, chi non c'è più resta segnato come "assente dal messaggio".
  const chiave = s => s.toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
  function unisci(vecchie, nuove) {
    const libere = [...vecchie];
    const righe = nuove.map(n => {
      const i = libere.findIndex(v => chiave(v.nome) === chiave(n.nome));
      if (i < 0) return { ...n, stato: 'nuovo' };
      const [v] = libere.splice(i, 1);
      return { ...v, persone: n.persone, nota: v.nota || n.nota, stato: '' };
    });
    return [...righe, ...libere.map(v => ({ ...v, stato: 'tolto' }))];
  }

  // "Pietro +2": Pietro ha le sue spunte, gli altri due stanno in "altri", ognuno con nome (facoltativo) e spunte.
  // Se il gruppo si riduce, escono prima quelli ancora vuoti.
  function gruppo(r) {
    const altri = (r.altri || []).map(a => ({ ...a })), quanti = r.persone - 1, vuoto = a => !a.nome && !a.confermato && !a.presente && !a.saldato;
    while (altri.length > quanti) { const i = altri.findLastIndex(vuoto); altri.splice(i < 0 ? altri.length - 1 : i, 1); }
    while (altri.length < quanti) altri.push({ nome: '' });
    return { ...r, altri };
  }
  // Liste salvate quando la spunta valeva per tutto il gruppo: ognuno eredita quella spunta, così i totali non cambiano.
  const converti = r => r.altri ? r : gruppo({ ...r, altri: Array.from({ length: r.persone - 1 }, () => ({ nome: '', confermato: !!r.confermato, presente: !!r.presente, saldato: !!r.saldato })) });

  const api = { interpreta, unisci, gruppo, converti };
  if (typeof module !== 'undefined') module.exports = api; else root.Interprete = api;
})(this);
