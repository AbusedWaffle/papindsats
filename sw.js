const CACHE = 'papindsats-v5';
const FILER = ['./', 'index.html', 'stil.css', 'manifest.webmanifest', 'ikon.svg',
  'js/app.js', 'js/opsaetning.js', 'js/beregning.js', 'skabeloner/skabeloner.bundle.js', 'js/visning.js',
  'vendor/three.module.js', 'vendor/three.core.js', 'vendor/OrbitControls.js', 'vendor/qrcode.mjs'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILER))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
