import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemo } from '../public/js/demo.js';
import { applyHomography, computeHomography } from '../public/js/calibration.js';

/** Dibuja un cuadro y lee dónde quedó cada punta. */
function drawTips(demo, t, goals) {
  const toSheet = computeHomography(demo.corners), tips = [];
  let from = null;
  const ctx = new Proxy({}, {
    get: (o, key) => o[key] ?? ((x, y) => {
      if (key === 'moveTo') from = { x, y };
      if (key === 'stroke' && o.lineWidth === 12) tips.push(applyHomography(toSheet, from));
    }),
    set: (o, key, value) => { o[key] = value; return true; },
  });
  demo.draw(ctx, t, { goals, visible: { left: true, right: true }, playing: true });
  return { left: tips[0], right: tips[1] };
}

test('la demostración aparta la pinza que tapa a la que trabaja', () => {
  // De punta a punta, y cruzada: la punta derecha queda debajo del tubo izquierdo.
  for (const goal of [{ x: 68, y: 75 }, { x: 58, y: 110 }]) {
    const demo = createDemo();
    let tips = null;
    for (let i = 0; i < 180; i++) tips = drawTips(demo, i * 33, { right: { x: goal.x + (i % 12 < 6 ? 9 : -9), y: goal.y } });
    assert.ok(Math.hypot(tips.left.x - 60, tips.left.y - 75) > 15, `la izquierda sigue en ${JSON.stringify(tips.left)}`);
  }
});
test('la demostración deja quieta a la que descansa si no estorba', () => {
  const demo = createDemo();
  let tips = null;
  for (let i = 0; i < 90; i++) tips = drawTips(demo, i * 33, { right: { x: 140 - i / 3, y: 75 } });
  assert.ok(Math.abs(tips.left.y - 75) < 1);
});
