// Abre o app sem internet. Rede primeiro, para atualizações chegarem na hora.
const CACHE = 'assistente-v1';
const ARQUIVOS = ['./', 'index.html', 'css/estilo.css', 'manifest.webmanifest', 'icone.png',
  'js/app.js', 'js/arquivo.js', 'js/dom.js', 'js/freelas.js', 'js/gemini.js', 'js/prioridade.js', 'js/rotina.js',
  'js/store.js', 'js/sync.js', 'js/trello.js', 'js/trello-falso.js',
  'js/telas/agora.js', 'js/telas/despejar.js', 'js/telas/mais.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  // Trello e Gemini nunca passam pelo cache
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' })
    .then((r) => {
      if (r.ok) {
        const copia = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copia));
      }
      return r;
    })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
