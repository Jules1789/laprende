import test from 'node:test';
import assert from 'node:assert/strict';
import { addAttempt, loadHistory, progress, summaryText, MAX_ATTEMPTS } from '../public/js/history.js';
import { chartSvg } from '../public/js/chart.js';

const memoria = () => { const d = {}; return { d, getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };
const DIA = 86400000, HOY = Date.UTC(2026, 11, 22, 18);
const intento = (percent, extra = {}) => ({
  at: HOY, percent, stars: percent === 100 ? 3 : percent >= 70 ? 2 : percent >= 50 ? 1 : 0,
  quality: percent, economy: percent, errors: 0, pauses: 0, seconds: 30, ...extra,
});

test('guarda los intentos en orden y solo los datos de la calificación', () => {
  const s = memoria();
  addAttempt(s, 'nivel1', { ...intento(70), map: 'x' });
  addAttempt(s, 'nivel1', intento(80));
  const h = loadHistory(s, 'nivel1');
  assert.deepEqual(h.map((a) => a.percent), [70, 80]);
  assert.equal('map' in h[0], false);
});
test('separa los niveles', () => {
  const s = memoria();
  addAttempt(s, 'nivel1', intento(70));
  assert.deepEqual(loadHistory(s, 'nivel1-demo'), []);
});
test('al llenarse descarta los más viejos', () => {
  const s = memoria();
  s.setItem('lap.history.nivel1', JSON.stringify(Array(MAX_ATTEMPTS).fill(intento(50))));
  addAttempt(s, 'nivel1', intento(90));
  const h = loadHistory(s, 'nivel1');
  assert.equal(h.length, MAX_ATTEMPTS); assert.equal(h.at(-1).percent, 90);
});
test('tolera datos dañados y almacenamiento bloqueado', () => {
  const s = memoria();
  for (const roto of ['{roto', 'null', '5', '{}']) {
    s.d['lap.history.nivel1'] = roto;
    assert.deepEqual(loadHistory(s, 'nivel1'), []);
  }
  s.d['lap.history.nivel1'] = JSON.stringify([null, { percent: 'x' }, intento(80)]);
  assert.equal(loadHistory(s, 'nivel1').length, 1);
  const falla = () => { throw new Error('bloqueado'); };
  assert.equal(addAttempt({ getItem: falla, setItem: falla }, 'nivel1', intento(80)), false);
  assert.equal(addAttempt(null, 'nivel1', intento(80)), false);
});
test('con menos de seis intentos todavía no compara', () => {
  const p = progress([60, 90, 60, 90, 60].map((v) => intento(v)));
  assert.equal(p.before, null);
  assert.match(p.text, /1 intento más/);
});
test('compara los últimos con los anteriores, sin traslaparlos', () => {
  const p = progress([60, 60, 60, 80, 80, 80].map((v) => intento(v)));
  assert.equal(p.count, 3); assert.equal(p.recent.percent, 80); assert.equal(p.before.percent, 60);
  assert.match(p.text, /Subiste 20 puntos/);
  const doce = progress([0, 0, 50, 50, 50, 50, 50, 70, 70, 70, 70, 70].map((v) => intento(v)));
  assert.equal(doce.count, 5); assert.equal(doce.before.percent, 50);
});
test('un cambio pequeño no se presenta como avance', () => {
  const p = progress([80, 80, 80, 82, 82, 82].map((v) => intento(v)));
  assert.match(p.text, /Te mantienes/);
});
test('dice cuando baja', () =>
  assert.match(progress([90, 90, 90, 70, 70, 70].map((v) => intento(v))).text, /Bajaste 20 puntos/));
test('el resumen trae fechas, mejor resultado y comparación', () => {
  const h = [60, 60, 60, 80, 80, 92].map((v, i) => intento(v, { at: HOY - (5 - i) * DIA, errors: i < 3 ? 2 : 1 }));
  const t = summaryText(h);
  assert.match(t, /6 intentos, del 17 dic 2026 al 22 dic 2026/);
  assert.match(t, /Mejor resultado: 92 % \(2 de 3 estrellas\)/);
  assert.match(t, /^Laprende, Nivel 1/);
  assert.match(t, /Últimos 3: 84 %/); assert.match(t, /3 anteriores: 60 %/);
});
test('la gráfica pone un punto por intento, con 100 arriba', () => {
  const svg = chartSvg([intento(0), intento(100)]);
  assert.equal(svg.match(/class="point/g).length, 2);
  const y = [...svg.matchAll(/class="point[^>]*cy="([\d.]+)"/g)].map((m) => +m[1]);
  assert.ok(y[1] < y[0]);
  assert.doesNotMatch(chartSvg([intento(50)]), /NaN/);
});
test('el resumen dice de qué nivel es', () =>
  assert.match(summaryText([intento(60)], 'Nivel 2'), /^Laprende, Nivel 2/));
