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
