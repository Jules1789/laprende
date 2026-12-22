import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleProfile, profilesTooClose } from '../public/js/color.js';
import { findMarker } from '../public/js/tracker.js';
import { makeImage, fillRect } from './helpers.js';

const VERDE = [20, 200, 60], ROJO = [220, 20, 20], GRIS = [120, 120, 120];

test('localiza el centro de la cinta', () => {
  const img = makeImage(320, 240, GRIS);
  fillRect(img, 100, 50, 10, 10, VERDE);
  const m = findMarker(img, sampleProfile(img, 105, 55));
  assert.ok(Math.abs(m.x - 104.5) < 1 && Math.abs(m.y - 54.5) < 1);
});
test('elige la mancha más grande, no un reflejo', () => {
  const img = makeImage(320, 240, GRIS);
  fillRect(img, 100, 50, 10, 10, VERDE);
  fillRect(img, 250, 200, 4, 4, VERDE);
  assert.ok(findMarker(img, { h: 133 }).x < 110);
});
test('sin cinta devuelve null', () =>
  assert.equal(findMarker(makeImage(320, 240, GRIS), { h: 133 }), null));
test('un gris no sirve como color', () =>
  assert.equal(sampleProfile(makeImage(20, 20, GRIS), 10, 10), null));
test('el rojo funciona aunque su tono cruce de 360 a 0', () => {
  const img = makeImage(320, 240, GRIS);
  fillRect(img, 100, 50, 10, 10, ROJO);
  assert.ok(findMarker(img, { h: 358 }));
});
test('rechaza cintas parecidas', () => {
  assert.equal(profilesTooClose({ h: 350 }, { h: 10 }), true);
  assert.equal(profilesTooClose({ h: 133 }, { h: 228 }), false);
});
test('tocar el borde de la imagen no falla', () => {
  const img = makeImage(20, 20, VERDE);
  assert.ok(Math.abs(sampleProfile(img, 0, 0).h - 133) < 2);
});
