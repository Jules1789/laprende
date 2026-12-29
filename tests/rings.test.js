import test from 'node:test';
import assert from 'node:assert/strict';
import { sheetArea } from '../public/js/sheet.js';
import { applyHomography } from '../public/js/calibration.js';
import { CIRCLES } from '../public/js/level2.js';
import { sampleRing, createRingFinder, createRingTracker } from '../public/js/rings.js';
import { W, H, CORNERS } from './scene.js';

const area = sheetArea(CORNERS, W, H);
const px = (p) => applyHomography(area.toPixels, p);
const ORANGE = [225, 105, 40];

/** Hoja en color con aros (en unidades de la hoja) y tubos grises encima. */
function photo({ rings = [], rods = [], radius = 12, band = 4, color = ORANGE, desk = false, seed = 1 } = {}) {
  const data = new Uint8ClampedArray(W * H * 4);
  let s = seed;
  const noise = () => { s = (s * 16807) % 2147483647; return (s % 9) - 4; };
  const centers = rings.map((r) => ({ ...r, squash: r.squash ?? 1 }));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = applyHomography(area.toMm, { x, y });
      let c = p.x > -20 && p.x < 220 && p.y > -20 && p.y < 170 ? [172, 170, 166] : (desk ? [150, 88, 45] : [60, 60, 62]);
      for (const r of centers) {
        const d = Math.hypot(p.x - r.x, (p.y - r.y) / r.squash);
        if (d <= radius && d >= radius - band) c = color;
      }
      for (const [a, b] of rods) {
        const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy) < 3.5) c = [70, 72, 75];
      }
      const n = noise(), i = (y * W + x) * 4;
      data[i] = c[0] + n; data[i + 1] = c[1] + n; data[i + 2] = c[2] + n; data[i + 3] = 255;
    }
  }
  return { data, width: W, height: H };
}
const close = (a, b, max = 3) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) <= max, `${JSON.stringify(a)} lejos de ${JSON.stringify(b)}`);
const six = CIRCLES.left.map(({ x, y }) => ({ x, y }));

function setup(options = {}) {
  const image = photo({ rings: six, ...options });
  const finder = createRingFinder(sampleRing(image, px(six[0])));
  return { finder, found: finder.find(image, area) };
}

test('toma el color aunque se toque el hueco del aro', () => {
  assert.ok(sampleRing(photo({ rings: six }), px(six[2])));
  assert.equal(sampleRing(photo(), px(six[2])), null, 'papel vacío: no hay color');
});

test('encuentra los seis aros en su lugar', () => {
  const { found } = setup();
  assert.equal(found.length, 6);
  six.forEach((c) => close(found.reduce((a, b) => (Math.hypot(b.x - c.x, b.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y) ? b : a)), c));
  found.forEach((r) => assert.ok(Math.abs(r.radius - 12) < 3, `radio ${r.radius}`));
});

test('una mesa de madera anaranjada fuera de la hoja no cuenta', () => {
  assert.equal(setup({ desk: true }).found.length, 6);
});

test('una pinza que cruza un aro no lo parte en dos', () => {
  const { finder } = setup();
  const image = photo({ rings: six, rods: [[{ x: 0, y: 160 }, { x: 60, y: 10 }]] });
  assert.equal(finder.find(image, area).length, 6);
});

test('sigue a un aro mientras los demás descansan, aunque pase encima de otro', () => {
  const { finder, found } = setup();
  const tracker = createRingTracker(finder, found);
  const moving = found.reduce((best, r, i) => (Math.hypot(r.x - 25, r.y - 75) < Math.hypot(found[best].x - 25, found[best].y - 75) ? i : best), 0);
  let state;
  for (let i = 0; i <= 30; i++) {
    const at = { x: 25 + 4 * i, y: 75, squash: 1 - 0.4 * Math.sin((i / 30) * Math.PI) };
    const rings = six.map((c) => (c.x === 25 && c.y === 75 ? at : c));
    state = tracker.update(photo({ rings, seed: i + 1, rods: [[{ x: at.x - 40, y: 170 }, { x: at.x - 8, y: 80 }]] }), area);
    if (i > 5 && (i < 7 || i > 17)) close(state[moving], at, 6);
  }
  close(state[moving], { x: 145, y: 75 }, 4);
  state.forEach((r, i) => { if (i !== moving) close(r, found[i], 3); });
  assert.ok(state.every((r) => r.seen));
});

test('un aro que ya no está se reporta sin verse, y vuelve si reaparece', () => {
  const { finder, found } = setup();
  const tracker = createRingTracker(finder, found);
  let state;
  for (let i = 0; i < 5; i++) state = tracker.update(photo({ rings: six.slice(1) }), area, 100 * i);
  assert.equal(state.filter((r) => !r.seen).length, 1);
  for (let i = 5; i < 12; i++) state = tracker.update(photo({ rings: [...six.slice(1), { x: 150, y: 40 }] }), area, 100 * i);
  assert.ok(state.every((r) => r.seen));
  assert.ok(state.some((r) => Math.hypot(r.x - 150, r.y - 40) < 4));
});
