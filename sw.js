// Tiene nel telefono la pagina Partecipanti, così si apre anche senza internet.
// IMPORTANTE: se cambi uno dei file qui sotto, aumenta VERSIONE, altrimenti i telefoni continuano a usare la copia vecchia.
const VERSIONE = 'partecipanti-2';
const PAGINA = 'partecipanti.html';
const FILE = [PAGINA, 'partecipanti.css', 'partecipanti.js', 'interprete.js', 'app.css?v=8', 'partecipanti.webmanifest', 'icone/192.png'];
const url = f => new URL(f, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSIONE).then(c => c.addAll(FILE.map(f => new Request(url(f), { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // le copie salvate sono condivise con gli altri siti dello stesso indirizzo: si tolgono solo le proprie
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('partecipanti-') && n !== VERSIONE).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url), pagina = e.request.mode === 'navigate';
  if (FILE.some(f => url(f) === (pagina ? u.origin + u.pathname : u.href))) {
    e.respondWith(caches.open(VERSIONE).then(c => c.match(pagina ? url(PAGINA) : u.href)).then(r => r || fetch(e.request)));
  } else if (pagina) {
    // il resto del sito ha bisogno della rete: se manca, si va alle liste
    e.respondWith(fetch(e.request).catch(() => Response.redirect(url(PAGINA))));
  }
});
