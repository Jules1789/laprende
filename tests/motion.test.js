import test from 'node:test';
import assert from 'node:assert/strict';
import { createMotion } from '../public/js/motion.js';

const der = (x) => ({ left: null, right: { x, y: 0 } });
const NADA = { left: null, right: null };

test('suma el recorrido', () => {
  const m = createMotion();
  [0, 10, 20].forEach((x, i) => m.add(der(x), i * 40));
  assert.equal(m.summary().pathMm.right, 20);
});
test('ignora el temblor de la detección', () => {
  const m = createMotion();
  for (let i = 0; i < 50; i++) m.add(der(i % 2), i * 40);
  assert.equal(m.summary().pathMm.right, 0);
});
test('un parpadeo breve de la detección conserva el recorrido', () => {
  const m = createMotion();
  m.add(der(0), 0); m.add(NADA, 40); m.add(der(10), 80);
  assert.equal(m.summary().pathMm.right, 10);
});
test('reaparecer lejos no suma recorrido', () => {
  const m = createMotion();
  m.add(der(0), 0);
  for (let t = 40; t <= 400; t += 40) m.add(NADA, t);
  m.add(der(150), 440);
  assert.equal(m.summary().pathMm.right, 0);
});
test('cuenta una sola pausa por cada vez que se traba', () => {
  const m = createMotion();
  for (let t = 0; t <= 5000; t += 40) m.add(der(0), t);
  assert.equal(m.summary().pauses, 1);
});
test('moverse y volver a trabarse cuenta otra pausa', () => {
  const m = createMotion();
  for (let t = 0; t <= 3000; t += 40) m.add(der(0), t);
  for (let t = 3040; t <= 6000; t += 40) m.add(der(50), t);
  assert.equal(m.summary().pauses, 2);
});
test('una pinza quieta no es pausa si la otra trabaja', () => {
  const m = createMotion();
  for (let t = 0; t <= 5000; t += 40) m.add({ left: { x: 0, y: 0 }, right: { x: t / 40, y: 0 } }, t);
  assert.equal(m.summary().pauses, 0);
});
test('no ver las pinzas no es una pausa', () => {
  const m = createMotion();
  for (let t = 0; t <= 5000; t += 40) m.add(NADA, t);
  assert.equal(m.summary().pauses, 0);
  assert.equal(m.summary().visibleRatio.right, 0);
});
