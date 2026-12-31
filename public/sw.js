/**
 * Guarda la app en el teléfono para usarla sin internet. Con internet abre siempre la
 * versión publicada; si la red tarda o falla, usa la guardada.
 */
const CACHE = 'laprende';
const WAIT_MS = 4000;
const FILES = [
  './',
  'index.html',
  'hoja.html',
  'styles.css',
  'app.webmanifest',
  'js/app.js',
  'js/calibration.js',
  'js/camera.js',
  'js/chart.js',
  'js/clock.js',
  'js/coach.js',
  'js/color.js',
  'js/countdown.js',
  'js/demo.js',
  'js/exercises.js',
  'js/fullscreen.js',
  'js/grades.js',
  'js/history.js',
  'js/hoja.js',
  'js/install.js',
  'js/instruments.js',
  'js/lanes.js',
  'js/level1.js',
  'js/level10.js',
  'js/level2.js',
  'js/level3.js',
  'js/level4.js',
  'js/level5.js',
  'js/level6.js',
  'js/level7.js',
  'js/level8.js',
  'js/level9.js',
  'js/linger.js',
  'js/map.js',
  'js/mazes.js',
  'js/minigames.js',
  'js/motion.js',
  'js/odometer.js',
  'js/party.js',
  'js/pen.js',
  'js/print-sheet.js',
  'js/progress.js',
  'js/records.js',
  'js/rings.js',
  'js/route.js',
  'js/scan.js',
  'js/scoring.js',
  'js/sheet.js',
  'js/sound.js',
  'js/tissue.js',
  'js/tracking.js',
  'js/trail.js',
  'js/transfer.js',
  'js/update.js',
  'js/version.js',
  'marca/icono-180.png',
  'marca/icono-192.png',
  'marca/icono-512-circular.png',
  'marca/icono-512.png',
  'marca/icono.svg',
  'marca/logo.svg',
];
let useSaved = false; // la página salió de lo guardado: lo demás también, para no mezclar versiones

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.cache === 'no-store') return; // buscar o bajar una actualización: siempre de internet
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const saving = answer(request);
  event.respondWith(saving.then(({ response }) => response));
  event.waitUntil(saving.then(({ copy }) => copy && caches.open(CACHE).then((cache) => cache.put(request.url.split('?')[0], copy)), () => {}));
});

async function answer(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request.url.split('?')[0]);
  const page = request.mode === 'navigate';
  if (saved && useSaved && !page) return { response: saved };
  let timer;
  try {
    const late = new Promise((_, reject) => { timer = setTimeout(reject, WAIT_MS, new Error('red lenta')); });
    // no-cache: pregunta al servidor si hay algo nuevo en vez de confiar en la copia del navegador.
    const network = fetch(request.url, { cache: 'no-cache' });
    const response = await (saved ? Promise.race([network, late]) : network);
    if (!response.ok && saved) throw new Error('respuesta con error');
    if (page) useSaved = false;
    return { response, copy: response.ok ? response.clone() : null };
  } catch (error) {
    if (!saved) throw error;
    if (page) useSaved = true;
    return { response: saved };
  } finally {
    clearTimeout(timer);
  }
}
