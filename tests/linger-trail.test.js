import test from 'node:test';
import assert from 'node:assert/strict';
import { createLinger } from '../public/js/linger.js';
import { createTrail } from '../public/js/trail.js';

test('un solo cuadro lento no completa la permanencia', () => {
  const l = createLinger(200);
  assert.equal(l.update(true, 200), false);
  assert.equal(l.update(false, 33), false);
  assert.equal(l.update(true, 200), false);
  assert.equal(l.update(true, 200), true);
});
test('la permanencia sigue completa mientras no se interrumpa, y muestra su avance', () => {
  const l = createLinger(200);
  l.update(true, 100);
  assert.equal(l.progress(), 0);
  l.update(true, 100);
  assert.equal(l.progress(), 0.5);
  l.update(true, 100);
  assert.equal(l.update(true, 100), true);
  assert.equal(l.progress(), 1);
  l.reset();
  assert.equal(l.progress(), 0);
});
test('el recorrido no une lo que no se vio', () => {
  const trail = createTrail();
  trail.add({ left: { x: 20, y: 20 }, right: null }, 0);
  trail.add({ left: null, right: null }, 300);
  trail.add({ left: { x: 150, y: 100 }, right: null }, 600);
  assert.equal(trail.stages()[0].traces.length, 2);
  assert.equal(trail.pathMm(), 0);
});
test('el recorrido suma las dos puntas a lo largo de las etapas', () => {
  const trail = createTrail();
  for (let i = 0; i <= 10; i++) trail.add({ left: { x: 20 + 5 * i, y: 20 }, right: { x: 150, y: 20 + 5 * i } }, 33 * i);
  trail.next();
  for (let i = 11; i <= 20; i++) trail.add({ left: { x: 20 + 5 * i, y: 20 }, right: null }, 33 * i);
  assert.ok(Math.abs(trail.pathMm() - 150) < 1, `${trail.pathMm()}`);
  assert.deepEqual(trail.stages().map((s) => s.traces.length), [2, 1]);
});
test('el mapa muestra la etapa con más fallas', () => {
  const trail = createTrail();
  trail.fault({ x: 50, y: 50 });
  trail.next();
  trail.add({ left: { x: 20, y: 20 }, right: null }, 0);
  assert.equal(trail.featured(), 0);
  assert.deepEqual(trail.stages()[0].slips, [{ x: 50, y: 50 }]);
});
test('sin fallas, el mapa muestra la última etapa recorrida', () => {
  const trail = createTrail();
  trail.add({ left: { x: 20, y: 20 }, right: null }, 0);
  trail.next();
  trail.add({ left: { x: 30, y: 20 }, right: null }, 33);
  trail.next();
  assert.equal(trail.featured(), 1);
});
test('un recorrido sin nada se puede leer', () => {
  assert.deepEqual(createTrail().stages(), [{ traces: [], slips: [] }]);
  assert.equal(createTrail().featured(), 0);
});
