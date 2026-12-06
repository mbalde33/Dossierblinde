// DossierBlindé — service worker : rend l'appli installable et plus rapide.
// Ne met JAMAIS en cache les appels au serveur (/api) ni les papiers : ils restent dans le téléphone (IndexedDB).
const CACHE = 'dossierblinde-v2';
const BASE = ['/', '/tailwind.js', '/icones/manifest.webmanifest', '/icones/icon-192.png', '/legal.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(BASE.map((u) => c.add(u).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const memeSite = url.origin === self.location.origin;
  if (memeSite && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/_vercel/'))) return;

  // Pages : toujours la dernière version en ligne ; la copie sert seulement sans réseau
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok && (url.pathname === '/' || url.pathname === '/index.html')) {
            const copie = r.clone();
            caches.open(CACHE).then((c) => c.put('/', copie));
          }
          return r;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('/')))
    );
    return;
  }

  // Fichiers du site et bibliothèques (cdnjs, polices) : copie rapide, mise à jour en arrière-plan
  const autorise = memeSite || /(^|\.)cdnjs\.cloudflare\.com$|^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!autorise) return;
  e.respondWith(
    caches.open(CACHE).then((c) =>
      c.match(req).then((enCache) => {
        const reseau = fetch(req)
          .then((r) => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; })
          .catch(() => enCache);
        return enCache || reseau;
      })
    )
  );
});
