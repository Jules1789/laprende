import test from 'node:test';
import assert from 'node:assert/strict';
import { createSheetTracker } from '../public/js/sheet.js';
import { W, H, CORNERS, scene, black } from './scene.js';

const follow = (options, times = 40, tracker = createSheetTracker(scene(), W, H, CORNERS)) => {
  let corners;
  for (let i = 0; i < times; i++) corners = tracker.update(scene(options));
  return corners;
};
const offset = (corners) => corners.map((c, i) => Math.hypot(c.x - CORNERS[i].x, c.y - CORNERS[i].y));

test('las cruces quietas no se mueven', () => {
  assert.ok(Math.max(...offset(follow({ seed: 5 }))) < 0.3);
});

test('sigue la hoja cuando se corre poco a poco', () => {
  const tracker = createSheetTracker(scene(), W, H, CORNERS);
  let corners;
  for (let shift = 0; shift <= 6; shift++) corners = follow({ shift }, 20, tracker);
  corners.forEach((c, i) => assert.ok(Math.abs(c.y - CORNERS[i].y - 6) < 0.6, `cruz ${i + 1}: ${c.y}`));
});

test('una pinza sobre la cruz no la arrastra', () => {
  const corners = follow({ rods: [black({ x: 60, y: 185 }, { x: 95, y: 30 })] });
  assert.ok(offset(corners)[0] < 1);
});

/** Papel blanco con ruido y una cruz chica en cada esquina, como en una hoja de 10 cm. */
function smallCrosses(points, { covered = -1, seed = 1, shift = 0 } = {}) {
  const image = new Float32Array(W * H);
  let s = seed;
  for (let i = 0; i < image.length; i++) {
    s = (s * 16807) % 2147483647;
    image[i] = 170 + (s % 7) - 3 + (i % W) * 0.05;
  }
  points.forEach(({ x, y }, i) => {
    if (i === covered) return;
    for (let d = -3; d <= 3; d++) {
      image[y * W + x + shift + d] = 80;
      image[(y + d) * W + x + shift] = 80;
    }
  });
  return image;
}

test('una cruz chica tapada no se busca en el papel vacío', () => {
  const points = [{ x: 110, y: 60 }, { x: 210, y: 60 }, { x: 220, y: 140 }, { x: 100, y: 140 }];
  const tracker = createSheetTracker(smallCrosses(points), W, H, points);
  let found;
  for (let i = 2; i < 300; i++) found = tracker.update(smallCrosses(points, { covered: 2, seed: i }));
  assert.ok(Math.hypot(found[2].x - 220, found[2].y - 140) < 0.5, JSON.stringify(found[2]));
  for (let i = 2; i < 40; i++) found = tracker.update(smallCrosses(points, { seed: i, shift: 2 }));
  for (const [i, p] of found.entries()) assert.ok(Math.abs(p.x - points[i].x - 2) < 0.5, `cruz ${i + 1}: ${p.x}`);
});
