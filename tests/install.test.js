import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { installHelp } from '../public/js/install.js';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');

test('explica cómo instalarla según el teléfono', () => {
  assert.match(installHelp('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)'), /Compartir/);
  assert.match(installHelp('Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile'), /⋮/);
});

test('el manifiesto permite instalarla a pantalla completa', () => {
  const manifest = JSON.parse(read('app.webmanifest'));
  assert.equal(manifest.display, 'fullscreen');
  for (const size of ['192x192', '512x512']) assert.ok(manifest.icons.some((i) => i.sizes === size));
});

/** Ejecuta sw.js con una red y una memoria simuladas. */
function worker(network) {
  const stored = new Map(), listeners = {};
  const key = (r) => new URL(typeof r === 'string' ? r : r.url, 'https://x.test/app/').pathname;
  const cache = {
    addAll: async (list) => { for (const f of list) stored.set(key(f), { body: `guardado ${f}`, ok: true }); },
    put: async (r, response) => { stored.set(key(r), response); },
    match: async (r) => stored.get(key(r)),
  };
  const self = {
    location: new URL('https://x.test/app/sw.js'),
    addEventListener: (name, f) => { listeners[name] = f; },
    skipWaiting: async () => {}, clients: { claim: async () => {} },
  };
  const context = { self, caches: { open: async () => cache }, fetch: network, URL, setTimeout, clearTimeout, Promise, Request: class { constructor(url) { this.url = url; } } };
  vm.runInNewContext(read('sw.js'), context);
  const wait = async (name) => { let p; listeners[name]({ waitUntil: (x) => { p = x; } }); await p; };
  const get = async (path, mode = 'no-cors', method = 'GET') => {
    let answer, later;
    listeners.fetch({ request: { url: `https://x.test/app/${path}`, mode, method }, respondWith: (p) => { answer = p; }, waitUntil: (p) => { later = p; } });
    const response = await answer;
    await later;
    return response;
  };
  return { wait, get, stored };
}
const reply = (body) => ({ ok: true, body, clone() { return this; } });

test('guarda toda la app para usarla sin internet', async () => {
  const sw = worker(async () => { throw new TypeError('sin red'); });
  await sw.wait('install');
  const files = ['index.html', 'hoja.html', 'styles.css', 'app.webmanifest',
    ...readdirSync(new URL('../public/js/', import.meta.url)).map((f) => `js/${f}`),
    ...readdirSync(new URL('../public/marca/', import.meta.url)).map((f) => `marca/${f}`)];
  for (const f of files) assert.ok(sw.stored.has(`/app/${f}`), `falta ${f} en sw.js`);
  assert.equal((await sw.get('?demo=1', 'navigate')).body, 'guardado ./');
  assert.equal((await sw.get('js/app.js')).body, 'guardado js/app.js');
});

test('con internet siempre abre la versión nueva y la guarda', async () => {
  const sw = worker(async () => reply('nuevo'));
  await sw.wait('install');
  assert.equal((await sw.get('', 'navigate')).body, 'nuevo');
  assert.equal((await sw.get('js/app.js')).body, 'nuevo');
  assert.equal(sw.stored.get('/app/js/app.js').body, 'nuevo');
});

test('no mezcla versiones: si la página salió de lo guardado, lo demás también', async () => {
  let online = false;
  const sw = worker(async () => { if (!online) throw new TypeError('sin red'); return reply('nuevo'); });
  await sw.wait('install');
  await sw.get('', 'navigate');
  online = true;
  assert.equal((await sw.get('js/app.js')).body, 'guardado js/app.js');
});

test('la consulta de versión va directo a internet, no a lo guardado', () => {
  const listeners = {};
  vm.runInNewContext(read('sw.js'), { self: { location: new URL('https://x.test/app/sw.js'), addEventListener: (n, f) => { listeners[n] = f; } }, URL });
  let answered = false;
  listeners.fetch({ request: { url: 'https://x.test/app/js/version.js?1', mode: 'cors', method: 'GET', cache: 'no-store' }, respondWith: () => { answered = true; }, waitUntil: () => {} });
  assert.equal(answered, false);
});
