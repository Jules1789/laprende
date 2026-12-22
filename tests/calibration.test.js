import test from 'node:test';
import assert from 'node:assert/strict';
import { computeHomography, applyHomography, invert } from '../public/js/calibration.js';

const esquinas = [{ x: 60, y: 40 }, { x: 260, y: 50 }, { x: 300, y: 220 }, { x: 20, y: 210 }];
const cerca = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;

test('las esquinas corresponden a la hoja', () => {
  const H = computeHomography(esquinas);
  assert.ok(cerca(applyHomography(H, esquinas[0]), { x: 0, y: 0 }));
  assert.ok(cerca(applyHomography(H, esquinas[1]), { x: 200, y: 0 }));
  assert.ok(cerca(applyHomography(H, esquinas[2]), { x: 200, y: 150 }));
  assert.ok(cerca(applyHomography(H, esquinas[3]), { x: 0, y: 150 }));
});
test('ida y vuelta conserva el punto', () => {
  const H = computeHomography(esquinas), p = { x: 150, y: 120 };
  assert.ok(cerca(applyHomography(invert(H), applyHomography(H, p)), p));
});
test('rechaza esquinas en desorden', () =>
  assert.equal(computeHomography([esquinas[0], esquinas[2], esquinas[1], esquinas[3]]), null));
test('rechaza esquinas casi en línea', () =>
  assert.equal(computeHomography([{ x: 0, y: 0 }, { x: 100, y: 1 }, { x: 200, y: 0 }, { x: 300, y: 1 }]), null));
test('rechaza una hoja demasiado pequeña en la imagen', () =>
  assert.equal(computeHomography([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 15 }, { x: 0, y: 15 }]), null));
