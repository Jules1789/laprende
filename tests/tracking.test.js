import test from 'node:test';
import assert from 'node:assert/strict';
import { createLossWatch, judgeTest } from '../public/js/tracking.js';

const P = { x: 0, y: 0 };
const AMBAS = { left: P, right: P }, SOLO_DER = { left: null, right: P };

test('avisa cuando una pinza lleva 500 ms sin verse', () => {
  const w = createLossWatch();
  w.update(AMBAS, 0);
  assert.deepEqual(w.update(SOLO_DER, 400), { left: false, right: false });
  assert.deepEqual(w.update(SOLO_DER, 500), { left: true, right: false });
});
test('el aviso termina en cuanto reaparece', () => {
  const w = createLossWatch();
  w.update(AMBAS, 0); w.update(SOLO_DER, 900);
  assert.equal(w.update(AMBAS, 940).left, false);
});
test('una pinza que nunca se vio también cuenta como perdida', () => {
  const w = createLossWatch();
  assert.equal(w.update(SOLO_DER, 1000).left, false);
  assert.equal(w.update(SOLO_DER, 1500).left, true);
});

const bien = { fps: 30, visibleRatio: { left: 1, right: 1 }, pathMm: { left: 300, right: 300 } };
test('aprueba con fluidez, detección y movimiento', () =>
  assert.deepEqual(judgeTest(bien), { ok: true, slow: false, lost: [], still: [] }));
test('distingue qué falló', () => {
  assert.deepEqual(judgeTest({ ...bien, fps: 24.9 }), { ok: false, slow: true, lost: [], still: [] });
  assert.deepEqual(judgeTest({ ...bien, visibleRatio: { left: 0.94, right: 1 } }),
    { ok: false, slow: false, lost: ['left'], still: [] });
});
test('no aprueba con las pinzas quietas', () =>
  assert.deepEqual(judgeTest({ ...bien, pathMm: { left: 300, right: 40 } }),
    { ok: false, slow: false, lost: [], still: ['right'] }));
test('de una pinza perdida no se dice además que estaba quieta', () =>
  assert.deepEqual(judgeTest({ ...bien, visibleRatio: { left: 1, right: 0 }, pathMm: { left: 300, right: 0 } }),
    { ok: false, slow: false, lost: ['right'], still: [] }));
