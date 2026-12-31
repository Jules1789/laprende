import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newerVersion, downloadAll, versionLabel, setupUpdate } from '../public/js/update.js';

const text = (body, status = 200) => ({ ok: status === 200, status, text: async () => body });
const published = (version) => async () => text(`export const VERSION = '${version}';`);

test('reconoce si lo publicado es otra versión', async () => {
  assert.equal(await newerVersion(published('b'), 'a'), 'b');
  assert.equal(await newerVersion(published('a'), 'a'), null);
});
test('no confunde una página de error o de acceso a wifi con una versión', async () => {
  await assert.rejects(newerVersion(async () => text('<html>Inicia sesión en la red</html>'), 'a'));
  await assert.rejects(newerVersion(async () => text('', 503), 'a'));
});
test('la fecha de la versión se lee en español', () => {
  assert.match(versionLabel('2026-12-29T13:32:00'), /^Versión del 29 dic 2026, 13:32$/);
  assert.equal(versionLabel('local'), 'Versión de prueba');
});

/** Lo guardado en el teléfono, con dos archivos. */
function saved() {
  const files = new Map([['https://x.test/js/app.js', 'viejo'], ['https://x.test/js/quitado.js', 'viejo']]);
  const cache = {
    keys: async () => [...files.keys()].map((url) => ({ url })),
    put: async (url, response) => { files.set(url, response.body); },
    delete: async (request) => files.delete(request.url),
  };
  return { files, caches: { open: async () => cache } };
}
test('descarga todo y quita lo que ya no existe', async () => {
  const { files, caches } = saved();
  await downloadAll(caches, async (url) => (url.includes('quitado') ? { ok: false, status: 404 } : { ok: true, status: 200, body: 'nuevo' }), 'b');
  assert.deepEqual([...files], [['https://x.test/js/app.js', 'nuevo']]);
});
test('si se corta a la mitad, no se mezcla lo nuevo con lo viejo', async () => {
  const { files, caches } = saved();
  await assert.rejects(downloadAll(caches, async (url) => { if (url.includes('quitado')) throw new TypeError('sin red'); return { ok: true, status: 200, body: 'nuevo' }; }, 'b'));
  assert.deepEqual([...files.values()], ['viejo', 'viejo']);
});

/** Botón, avisos y teléfono simulados. */
function screen({ version = 'b', fetch = published(version), home = true } = {}) {
  const button = { textContent: '', disabled: false, classList: { on: new Set(), toggle(c, v) { this.on[v ? 'add' : 'delete'](c); } }, addEventListener: (_, f) => { button.click = f; } };
  const note = { textContent: '' }, kept = new Map(), app = { reloads: 0, home };
  const update = setupUpdate(button, note, {
    current: 'a', atHome: () => app.home, reload: () => { app.reloads++; }, fetch: async (url) => (url.includes('version.js') ? fetch(url) : { ok: true, status: 200, body: 'x' }),
    caches: saved().caches, memory: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) },
  });
  return { button, note, app, update, kept };
}
test('el botón actualiza cuando hay versión nueva', async () => {
  const s = screen();
  await s.button.click();
  assert.equal(s.app.reloads, 1);
});
test('avisa si ya está al día, sin reiniciar la app', async () => {
  const s = screen({ version: 'a' });
  await s.button.click();
  assert.match(s.note.textContent, /más reciente/);
  assert.deepEqual([s.app.reloads, s.button.disabled], [0, false]);
});
test('sin internet lo dice y se puede volver a intentar', async () => {
  const s = screen({ fetch: async () => { throw new TypeError('sin red'); } });
  await s.button.click();
  assert.match(s.note.textContent, /internet/);
  assert.deepEqual([s.app.reloads, s.button.disabled], [0, false]);
});
test('al volver a la app solo avisa: no actualiza ni interrumpe por su cuenta', async () => {
  const s = screen();
  await s.update.check();
  assert.equal(s.app.reloads, 0);
  assert.equal(s.button.textContent, 'Actualizar ahora');
  assert.match(s.note.textContent, /versión nueva/);
});
test('sin internet, la revisión automática no molesta', async () => {
  const s = screen({ fetch: async () => { throw new TypeError('sin red'); } });
  await s.update.check();
  assert.equal(s.note.textContent, '');
});
test('si se empezó a practicar durante la descarga, no se reinicia', async () => {
  const s = screen();
  const going = s.button.click();
  s.app.home = false;
  await going;
  assert.equal(s.app.reloads, 0);
  assert.deepEqual([s.button.textContent, s.button.disabled], ['Actualizar ahora', false]);
});

test('al publicar se escribe la versión en el archivo que la app consulta', () => {
  const steps = readFileSync(new URL('../.github/workflows/publicar.yml', import.meta.url), 'utf8');
  assert.match(steps, /public\/js\/version\.js/);
  assert.ok(steps.indexOf('version.js') < steps.indexOf('upload-pages-artifact'));
});
