// Guarda o app no aparelho para abrir sem internet. Aqui entra só o código; os dados ficam no banco do navegador.
const V = 'planner-881e7e2d', ARQ = ['./', 'index.html', 'fontes.css', 'style.css', 'celular.js', 'core.js', 'app.js', 'cartao-180.png', 'cartao-192.png', 'lib/xlsx.full.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js', 'fontes/comfortaa-latin-700-normal.woff2', 'fontes/montserrat-latin-600-normal.woff2', 'fontes/montserrat-latin-700-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(ARQ.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('planner-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true })) || fetch(e.request)));
});
