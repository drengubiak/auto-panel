// Service worker: appka funguje bez internetu a po zmene verzie sa celá vymení naraz.
importScripts('version.js');

const PREFIX = 'auto-panel-';
const CACHE = PREFIX + self.APP_VERSION;

const FILES = [
  'index.html',
  'version.js',
  'manifest.webmanifest',
  'css/style.css',
  'js/app.js',
  'js/config.js',
  'js/tracker.js',
  'js/gps.js',
  'js/extras.js',
  'js/forces.js',
  'js/forceview.js',
  'js/compass.js',
  'js/clock.js',
  'js/demo.js',
  'js/menu.js',
  'js/motion.js',
  'js/rides.js',
  'js/speedmeter.js',
  'js/sprint.js',
  'js/sun.js',
  'js/tilt.js',
  'js/tiltview.js',
  'js/waiting.js',
  'js/wake.js',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

// Stiahne súbor zaručene z internetu, nie zo starej medzipamäte.
async function fetchFresh(file) {
  const url = new URL(file, self.registration.scope);
  url.searchParams.set('fresh', `${self.APP_VERSION}-${Date.now()}`);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${file}: ${res.status}`);
  return res;
}

async function install() {
  const responses = await Promise.all(FILES.map(fetchFresh));

  // Ak server ešte rozdáva starú verziu, inštalácia zlyhá a skúsi sa neskôr.
  const served = await responses[FILES.indexOf('version.js')].clone().text();
  if (!served.includes(`'${self.APP_VERSION}'`)) throw new Error('Nová verzia ešte nie je celá na serveri');

  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map((file, i) =>
    cache.put(new URL(file, self.registration.scope).href, responses[i])));
}

async function activate() {
  const names = await caches.keys();
  await Promise.all(names
    .filter((n) => n.startsWith(PREFIX) && n !== CACHE)
    .map((n) => caches.delete(n)));
  await self.clients.claim();
}

async function respond(request) {
  const cache = await caches.open(CACHE);
  const key = request.mode === 'navigate'
    ? new URL('index.html', self.registration.scope).href
    : request;
  const hit = await cache.match(key, { ignoreSearch: true });
  return hit || fetch(request);
}

self.addEventListener('install', (e) => e.waitUntil(install()));
self.addEventListener('activate', (e) => e.waitUntil(activate()));
// Nová verzia čaká, kým ju stránka zavolá. Nikdy sa tak nevymení uprostred načítavania.
self.addEventListener('message', (e) => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(respond(e.request));
});
