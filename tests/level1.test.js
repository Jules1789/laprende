import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTargets, createLevel1 } from '../public/js/level1.js';

const T = [{ x: 50, y: 50, hand: 'left' }, { x: 150, y: 50, hand: 'right' }];
const enA = { left: { x: 50, y: 50 }, right: null };
const enB = { left: null, right: { x: 150, y: 50 } };
const malA = { left: null, right: { x: 50, y: 50 } };
const NADA = { left: null, right: null };
/** Cuadros continuos con las pinzas quietas, como los de una cámara. */
const quieto = (g, hands, desde, hasta) => {
  for (let t = desde; t <= hasta; t += 50) g.update(hands, t);
};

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
  g.update({ left: { x: 80, y: 50 }, right: null }, 100);
  g.update({ left: { x: 80, y: 50 }, right: null }, 200);
  assert.deepEqual(g.update(enA, 300), []);
});
test('un brinco de un solo cuadro no reinicia la permanencia', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update({ left: { x: 65, y: 50 }, right: null }, 150); g.update(enA, 200);
  assert.deepEqual(g.update(enA, 300), ['hit']);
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
  const l = (x, y) => ({ left: { x, y }, right: enB.right });
  g.update(l(20, 50), 0);
  quieto(g, l(50, 50), 50, 350);
  quieto(g, l(50, 50), 400, 700);
  quieto(g, l(50, 100), 750, 1050);
  assert.equal(g.state().idealMm, 30 + 0 + 50);
});
test('perder la pinza de verdad reinicia la permanencia', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(NADA, 100); g.update(NADA, 250);
  assert.deepEqual(g.update(enA, 310), []);
});
test('el tramo que no se vio tampoco cuenta como recorrido ideal', () => {
  const g = createLevel1([T[0]]);
  const l = (x) => ({ left: { x, y: 50 }, right: null });
  g.update(l(150), 0);
  for (let t = 40; t <= 400; t += 40) g.update(NADA, t);
  g.update(l(70), 440);
  quieto(g, enA, 500, 800);
  assert.equal(g.state().idealMm, 20);
});
test('mide si se vio la pinza a la que le toca', () => {
  const g = createLevel1(T);
  g.update({ left: null, right: { x: 100, y: 100 } }, 0);
  g.update({ left: null, right: { x: 100, y: 100 } }, 40);
  g.update({ left: { x: 90, y: 90 }, right: null }, 80);
  g.update({ left: { x: 90, y: 90 }, right: null }, 120);
  assert.equal(g.state().activeVisible, 0.5);
});
test('distingue qué pinza se perdió de vista', () => {
  const g = createLevel1(T);
  quieto(g, NADA, 0, 450);
  quieto(g, enA, 500, 800);
  quieto(g, { left: null, right: { x: 100, y: 100 } }, 850, 1000);
  assert.ok(g.state().visibleBy.left < 0.5);
  assert.equal(g.state().visibleBy.right, 1);
});
