import test from 'node:test';
import assert from 'node:assert/strict';
import { createFullscreen } from '../public/js/fullscreen.js';

function browser({ supported = true, denied = false, lock = true } = {}) {
  const calls = [];
  const document = {
    fullscreenElement: null,
    documentElement: supported ? {
      async requestFullscreen(options) {
        calls.push(['full', options]);
        if (denied) throw new TypeError('sin permiso');
        document.fullscreenElement = document.documentElement;
      },
    } : {},
    async exitFullscreen() { calls.push(['exit']); document.fullscreenElement = null; },
  };
  const orientation = lock ? { lock: async (o) => { calls.push(['lock', o]); } } : { lock: async () => { throw new Error('no se puede'); } };
  return { calls, full: createFullscreen(document, { orientation }) };
}

test('llena la pantalla y la fija en horizontal', async () => {
  const { calls, full } = browser();
  await full.enter();
  assert.deepEqual(calls, [['full', { navigationUI: 'hide' }], ['lock', 'landscape']]);
  assert.equal(full.offered(), false);
  await full.enter();
  assert.equal(calls.filter(([c]) => c === 'full').length, 1, 'no lo pide dos veces');
  await full.exit();
  assert.equal(full.offered(), true);
});

test('si el navegador se niega, la app sigue', async () => {
  await browser({ denied: true }).full.enter();
  await browser({ lock: false }).full.enter();
  const { calls, full } = browser({ supported: false });
  await full.enter();
  await full.exit();
  assert.equal(full.offered(), false, 'no ofrece lo que no existe');
  assert.deepEqual(calls, [['lock', 'landscape']]);
});
