import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetArea } from '../public/js/sheet.js';
import { applyHomography } from '../public/js/calibration.js';
import { CIRCLES } from '../public/js/level2.js';
import { createTransfer } from '../public/js/transfer.js';
import { transferMap } from '../public/js/map.js';
import { photo } from './photo.js';
import { W, H, CORNERS } from './scene.js';

const area = sheetArea(CORNERS, W, H);
const px = (p) => applyHomography(area.toPixels, p);
const six = CIRCLES.left.map(({ x, y }) => ({ x, y }));

test('sin color todavía no busca aros; al tocar uno, los cuenta en su círculo', () => {
  const transfer = createTransfer();
  assert.equal(transfer.known(), false);
  assert.equal(transfer.tap(photo(), px(six[0])), false, 'papel');
  assert.equal(transfer.tap(photo({ rings: six }), px(six[0])), true);
  assert.equal(transfer.known(), true);
  assert.equal(transfer.place(photo({ rings: six.slice(1) }), area, 0).placed, 5);
});

test('está listo cuando los seis llevan un segundo en su lugar', () => {
  const transfer = createTransfer(), image = photo({ rings: six });
  transfer.tap(image, px(six[0]));
  assert.deepEqual(transfer.place(image, area, 0), { placed: 6, ready: false });
  assert.deepEqual(transfer.place(image, area, 1100), { placed: 6, ready: true });
  transfer.place(photo({ rings: six.slice(1) }), area, 1200);
  assert.equal(transfer.place(image, area, 1300).ready, false, 'vuelve a esperar');
});

test('no empieza si un aro quedó fuera de su círculo', () => {
  const transfer = createTransfer(), image = photo({ rings: six });
  transfer.tap(image, px(six[0]));
  assert.equal(transfer.begin(photo({ rings: [...six.slice(1), { x: 100, y: 75 }] }), area), false);
  assert.equal(transfer.begin(image, area), true);
});

test('en juego entrega la posición de los aros y lo que tapan', () => {
  const transfer = createTransfer(), image = photo({ rings: six });
  transfer.tap(image, px(six[0]));
  transfer.begin(image, area);
  const cover = transfer.look(image, area);
  assert.ok(cover.some(Boolean));
  assert.deepEqual(transfer.update({ left: { x: 20, y: 148 }, right: { x: 180, y: 148 } }, 0), []);
  assert.equal(transfer.state().rings.length, 6);
  assert.equal(transfer.state().total, 12);
});

test('el mapa dibuja círculos, recorridos y rodeo', () => {
  const leg = { hand: 'left', from: six[0], to: CIRCLES.right[0], points: [six[0], { x: 100, y: 75 }, CIRCLES.right[0]], number: 1 };
  const svg = transferMap({ legs: [leg], detour: { ...leg, farthest: { x: 100, y: 75 } } });
  assert.equal(svg.match(/class="slot"/g).length, 12);
  assert.match(svg, /route left/);
  assert.match(svg, /class="ring"/);
  assert.doesNotMatch(svg, /NaN|undefined/);
});

test('una mancha chica del mismo color no impide empezar', () => {
  const transfer = createTransfer(), image = photo({ rings: six });
  const c = px({ x: 150, y: 60 });
  for (let y = -2; y < 2; y++) for (let x = -2; x < 2; x++) {
    image.data.set([225, 105, 40], ((Math.round(c.y) + y) * W + Math.round(c.x) + x) * 4);
  }
  transfer.tap(image, px(six[0]));
  assert.equal(transfer.begin(image, area), true);
});
