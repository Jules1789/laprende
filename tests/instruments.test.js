import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackground, findShafts, describeHand, createHands } from '../public/js/instruments.js';
import { sheetArea } from '../public/js/sheet.js';
import { W, H, CORNERS, scene, metal, black } from './scene.js';

const area = sheetArea(CORNERS, W, H);
const near = (shaft, p, max = 6) => {
  assert.ok(shaft, 'no se encontró la pinza');
  const d = Math.hypot(shaft.x - p.x, shaft.y - p.y);
  assert.ok(d <= max, `la punta quedó a ${d.toFixed(1)} px`);
};
function learned() {
  const background = createBackground(W, H);
  for (let i = 0; i < 10; i++) background.learn(scene({ seed: i + 1 }));
  return background;
}
const find = (background, options) => findShafts(background.foreground(scene(options)), W, H, area);
const LEFT = { x: 60, y: 185 }, RIGHT = { x: 250, y: 185 };

test('la caja vacía no tiene pinzas', () => {
  assert.deepEqual(find(learned(), { seed: 99 }), []);
});

test('encuentra la punta de una pinza metálica y de una negra, sin confundir su sombra', () => {
  for (const rod of [metal, black]) {
    const found = find(learned(), { rods: [rod(LEFT, { x: 150, y: 80 })] });
    assert.equal(found.length, 1);
    near(found[0], { x: 150, y: 80 });
  }
});

test('aguanta que la cámara cambie el brillo', () => {
  for (const light of [0.8, 1.15]) {
    const found = find(learned(), { rods: [black(LEFT, { x: 150, y: 80 })], light });
    assert.equal(found.length, 1, `brillo ${light}`);
    near(found[0], { x: 150, y: 80 });
  }
});

test('ignora lo que se mueve lejos de la hoja', () => {
  assert.deepEqual(find(learned(), { blob: { x: 5, y: 45 } }), []);
});

test('una pinza quieta no se borra con el tiempo', () => {
  const background = learned();
  const gray = scene({ rods: [metal(LEFT, { x: 150, y: 80 })] });
  let found;
  for (let i = 0; i < 1800; i++) {
    found = findShafts(background.foreground(gray), W, H, area);
    background.adapt(gray, found);
  }
  assert.equal(found.length, 1);
  near(found[0], { x: 150, y: 80 });
});

test('si la hoja se corre, el fondo se adapta', () => {
  const background = learned();
  const count = (mask) => mask.reduce((n, v) => n + v, 0);
  const gray = scene({ shift: 4 });
  const before = count(background.foreground(gray));
  for (let i = 0; i < 1200; i++) { background.foreground(gray); background.adapt(gray, []); }
  assert.ok(before > 50);
  assert.equal(count(background.foreground(gray)), 0);
});

const scanned = (background, rod, from, tips) =>
  describeHand(tips.flatMap((to) => find(background, { rods: [rod({ x: from.x + (to.x - 150) / 4, y: 185 }, to)] })));
function twoHands() {
  const background = learned();
  const tips = [{ x: 110, y: 60 }, { x: 150, y: 80 }, { x: 170, y: 60 }, { x: 130, y: 120 }];
  const hands = createHands({
    left: scanned(background, metal, LEFT, tips),
    right: scanned(background, black, RIGHT, tips.map((p) => ({ x: p.x + 20, y: p.y }))),
  });
  return { background, hands };
}

test('distingue izquierda y derecha, también cuando se cruzan', () => {
  const { background, hands } = twoHands();
  for (const [left, right] of [
    [{ x: 130, y: 80 }, { x: 190, y: 80 }],
    [{ x: 150, y: 80 }, { x: 162, y: 80 }],
    [{ x: 185, y: 65 }, { x: 130, y: 65 }],
  ]) {
    const got = hands.update(find(background, { rods: [black(RIGHT, right), metal(LEFT, left)] }));
    near(got.left, left);
    near(got.right, right);
  }
});

test('las distingue aunque sean idénticas', () => {
  const { background, hands } = twoHands();
  const got = hands.update(find(background, { rods: [black(LEFT, { x: 130, y: 80 }), black(RIGHT, { x: 190, y: 80 })] }));
  near(got.left, { x: 130, y: 80 });
  near(got.right, { x: 190, y: 80 });
});

test('si solo hay una pinza, no inventa la otra', () => {
  const { background, hands } = twoHands();
  const got = hands.update(find(background, { rods: [black(RIGHT, { x: 190, y: 80 })] }));
  assert.equal(got.left, null);
  near(got.right, { x: 190, y: 80 });
});

test('la punta no se prolonga hacia objetos fuera de la hoja', () => {
  const found = find(learned(), { rods: [black(LEFT, { x: 200, y: 20 })], blob: { x: 215, y: 0 } });
  assert.equal(found.length, 1);
  assert.ok(found[0].y > 13, `llegó a y=${found[0].y}`);
});

test('no toma por pinza lo que entra por otro lado que en el escaneo', () => {
  const { background, hands } = twoHands();
  const got = hands.update(find(background, { rods: [black({ x: -5, y: 60 }, { x: 95, y: 25 })] }));
  assert.deepEqual(got, { left: null, right: null });
});

test('una cruz que se corrió no parece una pinza', () => {
  for (const shift of [2, 5, 8]) assert.deepEqual(find(learned(), { shift }), [], `corrida ${shift}`);
});

test('ve una pinza negra aunque el piso de la caja sea oscuro', () => {
  const background = createBackground(W, H);
  for (let i = 0; i < 10; i++) background.learn(scene({ seed: i + 1, floor: 50 }));
  const found = find(background, { rods: [black(RIGHT, { x: 170, y: 80 })], floor: 50 });
  assert.equal(found.length, 1);
  near(found[0], { x: 170, y: 80 });
});

test('un aro conocido no cuenta como pinza ni deja huella al quitarlo', () => {
  const background = learned();
  const ring = new Uint8Array(W * H), disc = (gray) => {
    for (let y = 90; y < 104; y++) for (let x = 110; x < 124; x++) { gray[y * W + x] = 110; ring[y * W + x] = 1; }
    return gray;
  };
  const inside = (mask) => { let n = 0; for (let y = 86; y < 108; y++) for (let x = 106; x < 128; x++) n += mask[y * W + x]; return n; };
  assert.ok(inside(background.foreground(disc(scene({ seed: 3 })))) > 100, 'sin avisar, estorba');
  for (let i = 0; i < 400; i++) {
    const gray = disc(scene({ seed: i + 1 }));
    background.foreground(gray, ring);
    background.adapt(gray, []);
  }
  assert.ok(inside(background.foreground(disc(scene({ seed: 7 })), ring)) < 10);
  assert.equal(inside(background.foreground(scene({ seed: 8 }))), 0);
});

test('la punta que toca el tubo de la otra pinza no se corre por él', () => {
  const background = learned();
  const errors = [];
  for (const k of [0.45, 0.55, 0.65]) {
    for (const x of [170, 200, 230]) {
      const tip = { x, y: 80 }, touch = { x: LEFT.x + (x - LEFT.x) * k, y: LEFT.y + (80 - LEFT.y) * k };
      const right = find(background, { rods: [metal(LEFT, tip), black(RIGHT, touch)] }).find((s) => s.angle < -1.6);
      errors.push(Math.hypot(right.x - touch.x, right.y - touch.y));
    }
  }
  errors.sort((a, b) => a - b);
  assert.ok(errors[4] < 6, `error típico ${errors[4].toFixed(1)} px`);
});
