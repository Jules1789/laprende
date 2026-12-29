import test from 'node:test';
import assert from 'node:assert/strict';
import { score, LEVEL1_TARGET_MS, PRECISION_WEIGHTS } from '../public/js/scoring.js';
import { loadRecord, saveRecord } from '../public/js/records.js';

const base = {
  finished: true, elapsedMs: 30000, targetMs: LEVEL1_TARGET_MS,
  pathMm: 1500, idealMm: 1000, errors: 0, pauses: 0,
};
const memoria = () => {
  const d = {};
  return { d, getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } };
};

test('ejercicio perfecto', () => {
  const r = score(base);
  assert.equal(r.percent, 100); assert.equal(r.stars, 3);
});
test('casi perfecto no llega a tres estrellas', () => {
  const r = score({ ...base, elapsedMs: 30500 });
  assert.equal(r.percent, 99); assert.equal(r.stars, 2);
});
test('la prisa descuidada no gana estrellas', () => {
  const r = score({ ...base, elapsedMs: 10000, errors: 5, pathMm: 4500 });
  assert.equal(r.quality, 36); assert.equal(r.percent, 49); assert.equal(r.stars, 0);
});
test('lento pero limpio conserva la calidad', () => {
  const r = score({ ...base, elapsedMs: 90000 });
  assert.equal(r.speed, 0); assert.equal(r.percent, 80); assert.equal(r.stars, 2);
});
test('trabarse baja la calidad', () => {
  const r = score({ ...base, pauses: 2 });
  assert.equal(r.parts.pauses, 60); assert.equal(r.quality, 92);
});
test('sin recorrido medido no hay economía', () =>
  assert.equal(score({ ...base, pathMm: 0 }).parts.economy, 0));
test('incompleto no recibe estrellas', () =>
  assert.equal(score({ ...base, finished: false }).stars, 0));
test('solo guarda si mejora', () => {
  const s = memoria();
  assert.equal(saveRecord(s, 'nivel1', { percent: 70, stars: 2 }), true);
  assert.equal(saveRecord(s, 'nivel1', { percent: 60, stars: 1 }), false);
  assert.deepEqual(loadRecord(s, 'nivel1'), { percent: 70, stars: 2 });
});
test('tolera datos dañados', () => {
  const s = memoria();
  for (const roto of ['{roto', 'null', '5', '{"percent":"x"}']) {
    s.d['lap.record.nivel1'] = roto;
    assert.equal(loadRecord(s, 'nivel1'), null);
  }
});
test('tolera un almacenamiento bloqueado', () => {
  const falla = () => { throw new Error('bloqueado'); };
  const s = { getItem: falla, setItem: falla };
  assert.equal(loadRecord(s, 'nivel1'), null);
  assert.equal(saveRecord(s, 'nivel1', { percent: 70, stars: 2 }), false);
});
test('el desglose no muestra 100 si faltó algo', () => {
  const r = score({ ...base, elapsedMs: 30100 });
  assert.equal(r.percent, 99);
  assert.equal(r.speed, 99);
});
test('los tramos buenos no compensan un rodeo', () => {
  const r = score({ ...base, pathMm: 1200, detourMm: 300 });
  assert.equal(r.parts.economy, 83); // 1500 / (1500 + 300)
  assert.ok(r.percent < 100); assert.equal(r.stars, 2);
});
test('el rodeo no se cobra dos veces', () =>
  assert.equal(score({ ...base, pathMm: 3000, detourMm: 300 }).parts.economy, 50));

test('en el nivel 2 cada error quita 8 puntos', () => {
  const run = (errors) => score({
    finished: true, elapsedMs: 80000, targetMs: 90000, pathMm: 100, idealMm: 100, errors, pauses: 0, weights: PRECISION_WEIGHTS,
  });
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => run(n).percent), [100, 92, 84, 76, 68]);
  assert.deepEqual([run(0).stars, run(3).stars, run(4).stars], [3, 2, 1]);
});
