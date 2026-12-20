// Hors ligne : toute l'appli et le texte du Coran sont gardés sur le téléphone.
// À chaque modification de l'appli, augmenter VERSION.
const VERSION = 'quran-hifz-v11', MODEL = 'listen-model-v1';
const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'data/quran-hafs.json', 'data/hafs-hudhaify.json', 'data/vocab.json', 'data/mel.bin',
  'fonts/AmiriQuran.woff2', 'fonts/Sajda.woff2', 'icons/icon-192.png', 'icons/icon-512.png',
  ...['app', 'readings', 'store', 'text', 'player', 'follow', 'listen', 'model', 'matcher', 'recognizer', 'speech', 'mic-worklet'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil((async () => {
  // Ne supprime que les anciennes versions de CETTE appli : les autres applis du même compte GitHub partagent ce stockage.
  for (const k of await caches.keys()) if (k.startsWith('quran-hifz-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // l'audio passe directement par Internet
  e.respondWith((async () => {
    const key = e.request.mode === 'navigate' ? new URL('./', location).href : e.request;
    const hit = await (await caches.open(VERSION)).match(key, { ignoreSearch: true }) || await (await caches.open(MODEL)).match(key);
    const r = hit || await fetch(e.request);
    if (r.type === 'opaqueredirect' || !r.status) return r;
    // En-têtes que GitHub Pages ne sait pas envoyer : ils autorisent le calcul sur plusieurs cœurs.
    const h = new Headers(r.headers);
    h.set('Cross-Origin-Opener-Policy', 'same-origin');
    h.set('Cross-Origin-Embedder-Policy', 'require-corp');
    h.set('Cross-Origin-Resource-Policy', 'same-origin');
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  })());
});
