import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel9, makeFlaps } from '../public/js/level9.js';
import { LEVELS } from '../public/js/exercises.js';
import { coach } from '../public/js/coach.js';
import { mapSvg } from '../public/js/map.js';
import { seeded } from '../public/js/minigames.js';
import { player, cameraShake } from './play.js';

const P = (x, y) => ({ x, y });
const flap = { holder: 'left', edge: P(90, 75), pull: P(50, 75), targets: [P(130, 50), P(160, 100)] };
function setup({ drift = 0 } = {}) {
  const game = createLevel9([flap], { zone: 16, drift }), notices = [], update = game.update;
  const p = player({ ...game, update: (h, t) => { const e = update(h, t); notices.push(...e.map((x) => x.notice ?? '')); return e; } });
  const open = () => { p.run(1500, { left: flap.edge }); p.run(1500, { left: flap.pull }); assert.equal(game.state().phase, 'open'); };
  const is = (field) => game.state()[field];
  return { game, p, open, is, notices };
}

test('Aparta y trabaja: cubierto, tocar un blanco no cuenta', () => {
  const { p, is } = setup();
  p.run(4000, { right: P(130, 50) });
  assert.equal(is('index'), 0);
});
test('Aparta y trabaja: hay que tomar la orilla antes de jalar', () => {
  const { p, is } = setup();
  p.run(2000, { left: P(50, 75) });
  assert.equal(is('phase'), 'edge');
});
test('Aparta y trabaja: jalar de más desgarra, también antes de destapar', () => {
  const { p, open, is, notices } = setup();
  open();
  p.run(1500, { left: P(22, 75) });
  assert.deepEqual([is('errors'), is('phase')], [1, 'edge']);
  assert.match(notices.join(), /desgarró/);
  const early = setup();
  early.p.run(1500, { left: flap.edge });
  early.p.run(1000, { left: P(10, 75) });
  assert.deepEqual([early.is('errors'), early.is('phase')], [1, 'edge']);
});
test('Aparta y trabaja: aflojar vuelve a cubrir, y lo ya tocado queda hecho', () => {
  const { p, open, is, notices } = setup();
  open();
  p.run(2500, { left: P(50, 75), right: P(130, 50) });
  p.run(1500, { left: P(80, 75) });
  assert.deepEqual([is('index'), is('errors')], [1, 1]);
  assert.match(notices.join(), /cubrir/);
  assert.ok(p.until('finished'));
  assert.deepEqual([is('index'), is('errors')], [2, 1]);
});
test('Aparta y trabaja: antes de destapar, acercarse a la orilla no castiga', () => {
  const { p, is } = setup();
  p.run(1500, { left: flap.edge });
  p.run(400, { left: P(70, 75) });
  p.run(1500, { left: P(95, 60) });
  assert.equal(is('errors'), 0);
});
test('Aparta y trabaja: perder de vista la que aparta no es error, aunque reaparezca lejos', () => {
  const { p, open, is } = setup();
  open();
  p.hidden.left = true;
  p.run(1000, { left: P(22, 120), right: P(130, 50) });
  assert.equal(is('index'), 0, 'sin verla no cuentan los blancos');
  p.hidden.left = false;
  p.run(1000, { left: P(22, 120) });
  assert.deepEqual([is('errors'), is('phase')], [0, 'edge']);
});
test('Aparta y trabaja: volver de la pausa con las manos en otro lado no es error', () => {
  const { game, p, open, is } = setup();
  open();
  game.pause(p.now());
  p.skip(5000);
  Object.assign(p.tips.left, P(22, 120));
  game.resume(p.now());
  p.run(1500, {});
  assert.deepEqual([is('errors'), is('phase')], [0, 'edge']);
});
test('Aparta y trabaja: desde el nivel 5 la zona se mueve', () => {
  for (const drift of [0, 10]) {
    const { p, open, is } = setup({ drift });
    if (drift) p.until('open'); else open();
    const seen = [];
    for (let i = 0; i < 180; i++) { p.step({}); seen.push(is('zoneAt').y); }
    const range = Math.max(...seen) - Math.min(...seen);
    assert.ok(drift ? range > 15 : range === 0, `${range}`);
  }
});
test('Aparta y trabaja: las manos se alternan y todo cabe en la hoja', () => {
  for (const { settings: s, name } of LEVELS.filter((l) => l.exercise.id === 9)) for (let seed = 1; seed <= 40; seed++) {
    const flaps = makeFlaps(seeded(seed), s);
    assert.deepEqual(flaps.map((f) => f.holder), Array.from({ length: s.rounds }, (_, i) => (i % 2 ? 'right' : 'left')), name);
    for (const { edge, pull, targets } of flaps) {
      assert.equal(targets.length, s.each);
      for (const q of [edge, pull, ...targets]) assert.ok(q.x >= 20 && q.x <= 180 && q.y >= 20 && q.y <= 130, name);
      targets.slice(1).forEach((q, i) => assert.ok(Math.hypot(q.x - targets[i].x, q.y - targets[i].y) >= 25));
    }
  }
});
test('Aparta y trabaja: un rodeo al jalar no se anuncia como «blanco 0»', () => {
  const detour = { hand: 'left', number: 0, from: P(20, 20), to: P(90, 75), farthest: P(20, 120) };
  const { text } = coach({ percent: 80, speed: 100, parts: { errors: 100, economy: 40, pauses: 100 } }, detour, 9);
  assert.match(text, /tejido/);
  assert.doesNotMatch(text + mapSvg({ targets: [], done: 0, lines: { left: [], right: [] }, detour }), /blanco 0/);
});
test('Aparta y trabaja: con temblor, muchos intentos del nivel 10 se terminan sin errores', () => {
  const { settings, exercise } = LEVELS.find((l) => l.key === 'nivel9-10');
  for (let seed = 1; seed <= 12; seed++) {
    const game = exercise.create(settings, seeded(seed)), p = player(game, { speed: 60, shake: cameraShake(seeded(seed + 50)) });
    assert.ok(p.until('finished', 300000), `semilla ${seed}`);
    assert.equal(game.state().errors, 0, `semilla ${seed}`);
  }
});
test('Aparta y trabaja: dentro de la zona dibujada nunca se desgarra', () => {
  // Con la zona corrida hacia abajo, su orilla queda más lejos que el tope de jalar.
  const game = createLevel9([{ ...flap, pull: P(50, 86) }], { zone: 10, drift: 10 }), p = player(game), tip = P(41.5, 100.2);
  p.run(1100, { left: flap.edge });
  assert.equal(game.state().phase, 'pull');
  Object.assign(p.tips.left, tip);
  for (let i = 0; i < 12; i++) {
    const { zoneAt } = game.state();
    assert.ok(Math.hypot(tip.x - zoneAt.x, tip.y - zoneAt.y) <= 10);
    p.step({ left: tip });
  }
  assert.deepEqual([game.state().errors, game.state().phase], [0, 'open']);
});
test('Aparta y trabaja: salirse de lado no se anuncia como jalar de más', () => {
  const side = setup();
  side.open();
  side.p.run(1500, { left: P(48, 100) });
  assert.equal(side.is('errors'), 1);
  assert.match(side.notices.join(), /Te saliste de la zona/);
  assert.doesNotMatch(side.notices.join(), /jalaste/);
  const still = setup({ drift: 25 });
  still.p.until('open');
  still.p.run(6000, { left: { ...still.p.tips.left } });
  assert.match(still.notices.join(), /que se mueve/);
  assert.doesNotMatch(still.notices.join(), /jalaste/);
});
