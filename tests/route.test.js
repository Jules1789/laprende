import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoute, detourExcess, findDetour } from '../public/js/route.js';
import { mapSvg } from '../public/js/map.js';

const der = (x, y = 0) => ({ left: null, right: { x, y } });
const NADA = { left: null, right: null };
/** Recorre los puntos a un cuadro cada 40 ms. */
function recorre(route, points, t0 = 0) {
  points.forEach(([x, y], i) => route.add(der(x, y), t0 + i * 40));
}

test('mide cada tramo hasta su blanco', () => {
  const r = createRoute();
  recorre(r, [[0, 0], [30, 0], [60, 0]]);
  r.hit({ x: 60, y: 0, hand: 'right' }, 1);
  const [leg] = r.summary().legs;
  assert.equal(leg.lengthMm, 60); assert.equal(leg.straightMm, 60);
  assert.equal(leg.hand, 'right'); assert.equal(leg.number, 1);
});
test('señala el peor rodeo y su punto más alejado', () => {
  const r = createRoute();
  recorre(r, [[0, 0], [30, 0], [60, 0]]);
  r.hit({ x: 60, y: 0, hand: 'right' }, 1);
  recorre(r, [[60, 0], [90, 60], [120, 0]], 120);
  r.hit({ x: 120, y: 0, hand: 'right' }, 2);
  const d = findDetour(r.summary().legs);
  assert.equal(d.number, 2); assert.equal(d.hand, 'right');
  assert.deepEqual(d.farthest, { x: 90, y: 60 });
});
test('un camino casi directo no es rodeo', () => {
  const r = createRoute();
  recorre(r, [[0, 0], [50, 10], [100, 0]]);
  r.hit({ x: 100, y: 0, hand: 'right' }, 1);
  assert.equal(findDetour(r.summary().legs), null);
});
test('un temblor cerca del blanco no es rodeo', () => {
  const r = createRoute();
  recorre(r, [[0, 0], [5, 5], [0, 5], [5, 0]]);
  r.hit({ x: 5, y: 0, hand: 'right' }, 1);
  assert.equal(findDetour(r.summary().legs), null);
});
test('lo que no se vio no se dibuja ni se mide', () => {
  const r = createRoute();
  r.add(der(0), 0);
  for (let t = 40; t <= 400; t += 40) r.add(NADA, t);
  r.add(der(100), 440); r.add(der(120), 480);
  r.hit({ x: 120, y: 0, hand: 'right' }, 1);
  const { lines, legs } = r.summary();
  assert.equal(lines.right.length, 2);
  assert.equal(legs[0].lengthMm, 20); assert.equal(legs[0].straightMm, 20);
});
test('el mapa numera los blancos y solo encierra si hay rodeo', () => {
  const targets = [{ x: 60, y: 40, hand: 'left' }, { x: 120, y: 90, hand: 'right' }];
  const lines = { left: [[{ x: 20, y: 40 }, { x: 60, y: 40 }]], right: [] };
  const base = mapSvg({ targets, done: 1, lines, detour: null });
  assert.match(base, />1<\/text>/); assert.match(base, />2<\/text>/);
  assert.doesNotMatch(base, /class="ring"/);
  const detour = { from: { x: 0, y: 0 }, to: targets[1], farthest: { x: 199, y: 149 }, hand: 'right', number: 2 };
  assert.match(mapSvg({ targets, done: 2, lines, detour }), /class="ring"/);
});
test('suma solo lo que cada rodeo pasa del margen', () => {
  const leg = (lengthMm, straightMm) => ({ lengthMm, straightMm });
  assert.equal(detourExcess([leg(60, 40), leg(75, 36)]), 75 - 54);
  assert.equal(detourExcess([leg(60, 35), leg(100, 90)]), 0); // apenas pasado del margen: no es rodeo
});
