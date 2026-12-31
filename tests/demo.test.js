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

test('la demostración aparta la pinza que estorba, aunque la otra no se quede quieta del todo', () => {
  const demo = createDemo();
  let tips = null;
  // Tapada, la punta se ve temblar: la meta de la derecha salta y nunca la alcanza.
  for (let i = 0; i < 180; i++) tips = drawTips(demo, i * 33, { right: { x: i % 2 ? 74 : 66, y: 75 } });
  assert.ok(tips.left.y > 110, `la izquierda sigue en ${JSON.stringify(tips.left)}`);
});
test('la demostración no aparta a nadie mientras la otra avanza', () => {
  const demo = createDemo();
  let tips = null;
  for (let i = 0; i < 60; i++) tips = drawTips(demo, i * 33, { right: { x: 140 - i, y: 75 } });
  assert.ok(Math.abs(tips.left.y - 75) < 1);
});
