import test from 'node:test';
import assert from 'node:assert/strict';
import { coach, nextGoal } from '../public/js/coach.js';

const r = (parts, speed = 100, percent = 80) => ({ percent, speed, parts: { economy: 100, errors: 100, pauses: 100, ...parts } });
const rodeo = { hand: 'right', number: 6 };

test('nombra la pinza y el blanco del rodeo', () => {
  const c = coach(r({ economy: 60 }), rodeo);
  assert.equal(c.weak, 'economy'); assert.equal(c.showDetour, true);
  assert.equal(c.text, 'Tu pinza derecha dio un rodeo hacia el blanco 6. La próxima vez, ve directo.');
});
test('sin un rodeo claro da el consejo general', () => {
  const c = coach(r({ economy: 60 }), null);
  assert.equal(c.weak, 'economy'); assert.equal(c.showDetour, false);
  assert.ok(c.text.length > 0);
});
test('habla de lo más débil, no siempre del rodeo', () => {
  const c = coach(r({ economy: 90, errors: 40 }), rodeo);
  assert.equal(c.weak, 'errors'); assert.equal(c.showDetour, false);
});
test('a igualdad, la calidad va antes que la velocidad', () =>
  assert.equal(coach(r({ pauses: 80 }, 80), null).weak, 'pauses'));
test('el 100 no señala nada', () => {
  const c = coach(r({}, 100, 100), rodeo);
  assert.equal(c.weak, null); assert.equal(c.showDetour, false);
  assert.match(c.text, /perfecto/i);
});
test('dice qué falta para la siguiente estrella', () => {
  assert.equal(nextGoal(0), '1 estrella desde 50 %');
  assert.equal(nextGoal(1), '2 estrellas desde 70 %');
  assert.equal(nextGoal(2), '3 estrellas con 100 %');
  assert.equal(nextGoal(3), '');
});
test('en el nivel 2 habla de aros y pases', () => {
  assert.equal(coach(r({ economy: 60 }), rodeo, 2).text, 'El aro dio un rodeo en el pase 6. La próxima vez, llévalo directo.');
  assert.match(coach(r({ errors: 40 }), null, 2).text, /aro/);
});
test('los niveles 3 y 4 tienen su propio consejo', () => {
  assert.match(coach(r({ errors: 40 }), null, 3).text, /camino/);
  assert.match(coach(r({ errors: 40 }), null, 4).text, /sostiene/);
  assert.equal(coach(r({ economy: 60 }), rodeo, 3).showDetour, false);
  assert.equal(coach(r({ economy: 60 }), rodeo, 4).showDetour, true);
});
