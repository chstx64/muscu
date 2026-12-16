/* Muscu : cache hors ligne. Tout ce qui passe ici est déjà chiffré (app, données Santé). */
const CACHE = 'muscu-7b3428067c';
const ASSETS = ["./","./index.html","./app-7b3428067c.enc","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/apple-touch-icon.png","./corps.bin.gz"];

self.addEventListener('install', e => {
  // cache: 'reload' : on prend la version du serveur, pas une copie périmée du navigateur
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function fresh(req, key, ms) {
  const cache = await caches.open(CACHE);
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), ms);
    const res = await fetch(req.url, { cache: 'no-cache', signal: ctrl.signal, credentials: 'same-origin' });
    clearTimeout(to);
    if (res.ok) await cache.put(key, res.clone());
    return res;
  } catch (err) {
    return (await cache.match(key, { ignoreSearch: true })) || Response.error();
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const scope = new URL(self.registration.scope);
  const path = url.pathname.slice(scope.pathname.length);
  // Page : réseau d'abord (3 s max) pour les mises à jour, sinon la copie (salle sans réseau)
  if (req.mode === 'navigate') { e.respondWith(fresh(req, './index.html', 3000)); return; }
  // Données Santé : toujours la dernière version si le réseau répond
  if (path.startsWith('data/')) { e.respondWith(fresh(req, './' + path, 6000)); return; }
  // Le reste (app chiffrée versionnée, icônes) : cache d'abord
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
