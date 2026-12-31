import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel10 } from '../public/js/level10.js';
import { makeFields, VESSEL_HALF } from '../public/js/tissue.js';
import { LEVELS } from '../public/js/exercises.js';
import { seeded } from '../public/js/minigames.js';
import { player, cameraShake } from './play.js';

const P = (x, y) => ({ x, y });
const block = (from, hand) => Array.from({ length: 4 * 8 }, (_, i) => ({ x: from + 4 * (i % 4), y: 60 + 4 * Math.floor(i / 4), hand }));
const field = { vessels: [[P(100, 20), P(100, 130)]], cells: [...block(76, 'left'), ...block(112, 'right')] };
function setup(tip = P(60, 74), options) {
  const game = createLevel10([field]), p = player(game, options);
  Object.assign(p.tips.left, tip);
  return { game, p, is: (name) => game.state()[name] };
}

test('Despega: pasar rápido no retira tejido; pasar despacio, sí', () => {
  const fast = setup(P(82, 50), { speed: 400 }), slow = setup(P(82, 50), { speed: 30 });
  for (const { p } of [fast, slow]) p.run(2000, { left: P(82, 98) });
  assert.equal(fast.is('cleared'), 0);
  assert.ok(slow.is('cleared') > 0.2, `${slow.is('cleared')}`);
});
test('Despega: avisa cuando se frota el tejido demasiado rápido', () => {
  const cells = Array.from({ length: 13 * 26 }, (_, i) => ({ x: 40 + 4 * (i % 13), y: 24 + 4 * Math.floor(i / 13), hand: 'left' }));
  const game = createLevel10([{ ...field, cells }]), p = player(game, { speed: 400 });
  Object.assign(p.tips.left, P(44, 20));
  // Barre toda la zona de arriba abajo, sin quedarse en ningún lugar.
  [44, 52, 60, 68, 76, 84, 72].forEach((x, i) => { p.run(60, { left: P(x, i % 2 ? 130 : 20) }); p.run(280, { left: P(x, i % 2 ? 20 : 130) }); });
  assert.equal(game.state().cleared, 0);
  assert.match(game.prompt(), /^Más despacio/);
});
test('Despega: una zona solo la trabaja su pinza', () => {
  const { p, is } = setup();
  p.run(6000, { right: P(82, 74) });
  assert.equal(is('cleared'), 0);
});
test('Despega: entrar al vaso sangra una sola vez, y sostener encima lo detiene', () => {
  const { p, is } = setup();
  p.run(700, { left: P(100, 74) });
  assert.equal(is('errors'), 1);
  assert.equal(is('bleed').hand, 'left');
  p.run(4000, { left: P(100, 74) });
  assert.deepEqual([is('errors'), is('bleed')], [1, null], 'sin salir del vaso no cuenta otra vez');
  p.run(700, { left: P(70, 74) });
  p.run(700, { left: P(100, 74) });
  assert.equal(is('errors'), 2, 'volver a entrar sí');
});
test('Despega: mientras sangra no se retira tejido, y la otra pinza no lo detiene', () => {
  const { p, is } = setup();
  p.run(700, { left: P(100, 74) });
  const before = is('cleared');
  p.run(700, { left: P(60, 120), right: P(118, 74) });
  p.run(1500, { left: P(60, 120), right: P(118, 74) });
  assert.equal(is('cleared'), before);
  p.run(2000, { left: P(60, 120), right: P(100, 74) });
  assert.ok(is('bleed'));
  assert.equal(is('errors'), 1);
});
test('Despega: cruzar el vaso de paso no es error', () => {
  const { p, is } = setup(P(82, 40));
  p.run(1000, { left: P(118, 40) });
  assert.equal(is('errors'), 0);
});
test('Despega: no ver la pinza no es error, ni aunque reaparezca sobre el vaso', () => {
  const { p, is } = setup();
  p.run(100, {});
  p.hidden.left = true;
  p.run(3000, { left: P(100, 74) });
  p.hidden.left = false;
  p.run(1000, { left: P(100, 74) });
  assert.equal(is('errors'), 0);
});
test('Despega: ni la pausa ni un campo nuevo castigan si el vaso queda bajo la punta', () => {
  const { game, p, is } = setup();
  p.run(300, {});
  game.pause(p.now());
  p.skip(5000);
  Object.assign(p.tips.left, P(100, 74));
  game.resume(p.now());
  p.run(1500, {});
  assert.equal(is('errors'), 0);
  const second = createLevel10([field, { ...field, vessels: [[P(82, 20), P(82, 130)]] }]), q = player(second);
  assert.ok(q.until('field'));
  Object.assign(q.tips.left, P(82, 74));
  q.run(1500, {});
  assert.equal(second.state().errors, 0);
});
test('Despega: termina al retirar 95 %', () => {
  const { game, p } = setup();
  let last = 0;
  for (let i = 0; i < 3000 && !game.state().finished; i++) { last = Math.max(last, game.state().cleared); p.step(); }
  assert.ok(game.state().finished);
  assert.ok(last > 0.7 && last < 0.95, `${last}`);
  assert.equal(game.state().errors, 0);
});
const far = (p, line) => Math.min(...line.slice(1).map((b, i) => {
  const a = line[i], dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy);
}));
test('Despega: el tejido nunca llega al vaso, hay de los dos lados y todo cabe en la hoja', () => {
  for (const { settings: s, name } of LEVELS.filter((l) => l.exercise.id === 10)) for (let seed = 1; seed <= 40; seed++) {
    const fields = makeFields(seeded(seed), s);
    assert.equal(fields.length, s.fields);
    for (const { vessels, cells } of fields) {
      assert.equal(vessels.length, 1 + s.branches);
      for (const c of cells) assert.ok(vessels.every((v) => far(c, v) >= VESSEL_HALF + s.gap - 0.01), name);
      for (const hand of ['left', 'right']) assert.ok(cells.filter((c) => c.hand === hand).length > 60, `${name} ${hand}`);
      for (const q of [...cells, ...vessels.flat()]) assert.ok(q.x >= 20 && q.x <= 180 && q.y >= 20 && q.y <= 130, name);
    }
  }
});
test('Despega: con temblor, muchos intentos del nivel 10 se terminan sin errores', () => {
  const { settings, exercise } = LEVELS.find((l) => l.key === 'nivel10-10');
  for (let seed = 1; seed <= 6; seed++) {
    const game = exercise.create(settings, seeded(seed)), p = player(game, { speed: 60, shake: cameraShake(seeded(seed + 50)) });
    assert.ok(p.until('finished', 300000), `semilla ${seed}`);
    assert.equal(game.state().errors, 0, `semilla ${seed}`);
  }
});
test('Despega: con temblor, una punta quieta sobre el vaso no sangra tras la pausa ni al volver a verla', () => {
  for (const off of [0, 2, 3]) for (let seed = 1; seed <= 25; seed++) for (const how of ['pausa', 'perdida', 'campo nuevo']) {
    const { game, p, is } = setup(P(60, 74), { shake: cameraShake(seeded(seed)) });
    p.run(300, {});
    if (how === 'pausa') { game.pause(p.now()); p.skip(5000); }
    if (how === 'perdida') { p.hidden.left = true; p.run(1000, {}); p.hidden.left = false; }
    Object.assign(p.tips.left, P(100 + off, 74));
    if (how === 'pausa') game.resume(p.now());
    if (how === 'campo nuevo') {
      const fresh = createLevel10([field]), q = player(fresh, { shake: cameraShake(seeded(seed)) });
      Object.assign(q.tips.left, P(100 + off, 74));
      q.run(5000, {});
      assert.equal(fresh.state().errors, 0, `${how}, a ${off}, semilla ${seed}`);
      continue;
    }
    p.run(5000, {});
    assert.equal(is('errors'), 0, `${how}, a ${off}, semilla ${seed}`);
  }
});
test('Despega: con temblor, tardar en retirar la punta tras un sangrado no cuenta otro error', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const { p, is } = setup(P(80, 74), { speed: 20, shake: cameraShake(seeded(seed)) });
    for (let i = 0; i < 200 && !is('bleed'); i++) p.step({ left: P(100, 74) });
    for (let i = 0; i < 200 && is('bleed'); i++) p.step({ left: { ...p.tips.left } });
    p.run(1000, {});
    p.run(2000, { left: P(70, 74) });
    assert.equal(is('errors'), 1, `semilla ${seed}`);
  }
});
test('Despega: la descripción dice que se pueden usar las dos pinzas a la vez', () => {
  assert.match(LEVELS.find((l) => l.key === 'nivel10').text, /las dos.*a la vez/);
});
