import test from 'node:test';
import assert from 'node:assert/strict';
import { createOdometer } from '../public/js/odometer.js';
import { seeded } from '../public/js/minigames.js';
import { cameraShake } from './play.js';

test('en línea recta mide lo recorrido', () => {
  const o = createOdometer();
  for (let x = 0; x <= 100; x += 2) o.add({ x, y: 0 });
  assert.ok(Math.abs(o.length() - 100) < 1e-9);
});
test('quieta 10 segundos con el temblor real casi no suma', () => {
  const o = createOdometer(), shake = cameraShake(seeded(1));
  for (let i = 0; i < 300; i++) o.add(shake());
  assert.ok(o.length() < 25, `${o.length().toFixed(1)}`); // antes sumaba más de 300
});
test('un rodeo de verdad sí se mide', () => {
  const o = createOdometer(), shake = cameraShake(seeded(2));
  for (let i = 0; i <= 60; i++) { const s = shake(); o.add({ x: 50 * Math.cos(i / 9.55) + s.x, y: 50 * Math.sin(i / 9.55) + s.y }); }
  assert.ok(o.length() > 270 && o.length() < 380, `${o.length().toFixed(1)}`); // una vuelta: 314
});
test('saltar a otro lugar no suma', () => {
  const o = createOdometer();
  o.add({ x: 0, y: 0 }); o.add({ x: 10, y: 0 }); o.jump({ x: 90, y: 0 }); o.add({ x: 100, y: 0 });
  assert.equal(o.length(), 20);
});
