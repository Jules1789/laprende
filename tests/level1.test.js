import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTargets, createLevel1 } from '../public/js/level1.js';

const T = [{ x: 50, y: 50, hand: 'left' }, { x: 150, y: 50, hand: 'right' }];
const enA = { left: { x: 50, y: 50 }, right: null };
const enB = { left: null, right: { x: 150, y: 50 } };
const malA = { left: null, right: { x: 50, y: 50 } };
const NADA = { left: null, right: null };

test('los blancos alternan manos, caben en la hoja y están separados', () => {
  for (const random of [Math.random, () => 0.5]) {
    const ts = makeTargets(random);
    assert.equal(ts.length, 10);
    ts.forEach((t, i) => {
      assert.equal(t.hand, i % 2 ? 'right' : 'left');
      assert.ok(t.x >= 20 && t.x <= 180 && t.y >= 20 && t.y <= 130);
      if (i) assert.ok(Math.hypot(t.x - ts[i - 1].x, t.y - ts[i - 1].y) >= 40);
    });
  }
});
test('exige mantener la punta 300 ms', () => {
  const g = createLevel1(T);
  g.update(enA, 0);
  assert.deepEqual(g.update(enA, 200), []);
  assert.deepEqual(g.update(enA, 300), ['hit']);
});
test('salir del blanco reinicia la permanencia', () => {
  const g = createLevel1(T);
  g.update(enA, 0);
  g.update({ left: { x: 80, y: 50 }, right: null }, 200);
  assert.deepEqual(g.update(enA, 300), []);
});
test('un parpadeo de la detección no reinicia la permanencia', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(NADA, 100); g.update(enA, 200);
  assert.deepEqual(g.update(enA, 300), ['hit']);
});
test('la pinza equivocada cuenta un error por entrada', () => {
  const g = createLevel1(T);
  const events = [];
  for (let t = 0; t <= 1000; t += 100) events.push(...g.update(malA, t));
  assert.deepEqual(events, ['wrong-hand']);
  assert.equal(g.state().errors, 1);
  assert.equal(g.state().index, 0);
});
test('pasar de largo con la otra pinza no es error', () => {
  const g = createLevel1(T);
  g.update(malA, 0); g.update(malA, 100);
  g.update({ left: null, right: { x: 120, y: 50 } }, 200);
  assert.equal(g.state().errors, 0);
});
test('termina tras el último blanco', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(enA, 300); g.update(enB, 400);
  assert.deepEqual(g.update(enB, 700), ['hit', 'finished']);
  assert.equal(g.state().elapsedMs, 700);
  assert.equal(g.state().finished, true);
  assert.deepEqual(g.update(enB, 900), []);
  assert.equal(g.state().elapsedMs, 700);
});
test('una interrupción no cuenta en el tiempo', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(enA, 300);
  g.pause(400); g.resume(60400);
  g.update(enB, 60500); g.update(enB, 60800);
  assert.equal(g.state().elapsedMs, 800);
});
test('una interrupción reinicia la permanencia', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.pause(100); g.resume(150);
  assert.deepEqual(g.update(enA, 310), []);
});
test('el recorrido ideal suma rectas por mano', () => {
  const g = createLevel1([...T, { x: 50, y: 100, hand: 'left' }]);
  const l = (x, y) => ({ left: { x, y }, right: null });
  g.update(l(20, 50), 0);
  g.update(enA, 100); g.update(enA, 400);
  g.update(enB, 500); g.update(enB, 800);
  g.update(l(50, 100), 900); g.update(l(50, 100), 1200);
  assert.equal(g.state().idealMm, 30 + 0 + 50);
});
test('perder la pinza de verdad reinicia la permanencia', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(NADA, 100); g.update(NADA, 250);
  assert.deepEqual(g.update(enA, 310), []);
});
