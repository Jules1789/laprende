import test from 'node:test';
import assert from 'node:assert/strict';
import { createScan, EMPTY_MS, HAND_MS } from '../public/js/scan.js';
import { W, H, scene, metal, black } from './scene.js';

const inSheet = (x, y) => x > 40 && x < 270 && y > 15;
const STEP = 100;
function runner() {
  const scan = createScan(W, H);
  let t = 0;
  return {
    scan,
    /** Pasa cuadros iguales durante ms y devuelve el último estado. */
    show(options, ms) {
      const gray = scene(options);
      let state;
      for (const end = t + ms; t < end; t += STEP) state = scan.update(gray, t, inSheet);
      return state;
    },
  };
}
const left = { rods: [metal({ x: 60, y: 185 }, { x: 150, y: 80 })] };
const right = { rods: [black({ x: 250, y: 185 }, { x: 170, y: 80 })] };

test('pide caja vacía, izquierda, retirarla y derecha', () => {
  const { scan, show } = runner();
  assert.equal(show({}, EMPTY_MS / 2).step, 'empty');
  assert.equal(show({}, EMPTY_MS).step, 'left');
  assert.equal(show(left, HAND_MS / 2).step, 'left');
  assert.equal(show(left, HAND_MS).step, 'clear');
  assert.equal(show({}, 2000).step, 'right');
  assert.equal(show(right, HAND_MS + 500).step, 'done');
  const hands = scan.result().hands.update(scan.result().find(scene({ rods: [...left.rods, ...right.rods] }), inSheet));
  assert.ok(Math.abs(hands.left.x - 150) < 6 && Math.abs(hands.right.x - 170) < 6);
});

test('el avance solo cuenta mientras se ve la pinza', () => {
  const { show } = runner();
  show({}, EMPTY_MS + 200);
  assert.equal(show({}, 10000).progress, 0);
  const { progress } = show(left, HAND_MS / 2);
  assert.ok(progress > 0.3 && progress < 0.7, `avance ${progress}`);
});

test('avisa si la segunda pinza entra igual que la primera', () => {
  const { show } = runner();
  show({}, EMPTY_MS + 200);
  show(left, HAND_MS + 500);
  show({}, 2000);
  const state = show(left, HAND_MS + 300);
  assert.equal(state.step, 'clear');
  assert.equal(state.problem, 'same');
});
