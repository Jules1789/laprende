import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel8, makeTrips } from '../public/js/level8.js';
import { LEVELS } from '../public/js/exercises.js';
import { seeded } from '../public/js/minigames.js';
import { player, cameraShake } from './play.js';

const P = (x, y) => ({ x, y });
const trip = { length: 70, from: { left: P(40, 100), right: P(110, 100) }, to: { left: P(80, 60), right: P(150, 60) } };
function setup(trips = [trip]) {
  const game = createLevel8(trips, { tilt: 20, slack: 14 }), p = player(game);
  const take = () => { p.run(2500, trip.from); assert.equal(game.state().held, true); };
  return { game, p, take, errors: () => game.state().errors, held: () => game.state().held };
}

test('La camilla: hacen falta las dos puntas para tomarla', () => {
  const { p, held } = setup();
  p.run(2500, { left: P(40, 100) });
  assert.equal(held(), false);
});
test('La camilla: inclinar de más tira la carga, una sola vez', () => {
  const { p, take, errors, held } = setup();
  take();
  p.run(1500, { left: P(40, 100), right: P(105, 65) });
  assert.deepEqual([errors(), held()], [1, false]);
});
test('La camilla: juntar o separar de más suelta la barra, y se retoma donde quedó', () => {
  for (const right of [P(80, 100), P(135, 100)]) {
    const { game, p, take, errors, held } = setup();
    take();
    p.run(1500, { left: P(40, 100), right });
    assert.deepEqual([errors(), held()], [1, false]);
    const { bar } = game.state();
    assert.ok(Math.abs(bar.right.x - bar.left.x - 70) <= 14.01, 'queda con un largo válido');
    p.run(2500, bar);
    assert.deepEqual([errors(), held()], [1, true]);
    assert.ok(p.until('finished'));
  }
});
test('La camilla: inclinar menos del límite solo corre la carga hacia abajo', () => {
  const { game, p, take, errors } = setup();
  take();
  p.run(1500, { left: P(40, 100), right: P(109, 112) });
  assert.equal(errors(), 0);
  assert.ok(game.state().load > 0.3 && game.state().load < 1);
});
test('La camilla: perder de vista una pinza no es error, aunque reaparezca lejos', () => {
  const { p, take, errors, held } = setup(), far = { left: P(40, 100), right: P(170, 30) };
  take();
  p.hidden.right = true;
  p.run(1000, far);
  assert.equal(held(), true);
  p.hidden.right = false;
  p.run(1000, far);
  assert.deepEqual([errors(), held()], [0, false]);
});
test('La camilla: volver de la pausa con las manos en otro lado no es error', () => {
  const { game, p, take, errors, held } = setup();
  take();
  game.pause(p.now());
  p.skip(5000);
  Object.assign(p.tips.right, P(170, 30));
  game.resume(p.now());
  p.run(1500, { left: P(40, 100), right: P(170, 30) });
  assert.deepEqual([errors(), held()], [0, false]);
});
test('La camilla: no se toma con las puntas en una postura que la soltaría al instante', () => {
  const { p, held, errors } = setup([{ ...trip, length: 50, from: { left: P(40, 100), right: P(90, 100) } }]);
  p.run(3000, { left: P(31, 100), right: P(99, 100) });
  assert.deepEqual([held(), errors()], [false, 0]);
});
test('La camilla: los viajes caben en la hoja y conservan su largo', () => {
  for (const { settings: s, name } of LEVELS.filter((l) => l.exercise.id === 8)) for (let seed = 1; seed <= 40; seed++) {
    const trips = makeTrips(seeded(seed), s);
    assert.equal(trips.length, s.trips);
    trips.forEach(({ length, from, to }, i) => {
      for (const bar of [from, to]) {
        assert.ok(Math.abs(Math.hypot(bar.right.x - bar.left.x, bar.right.y - bar.left.y) - length) < 0.01, name);
        for (const q of [bar.left, bar.right]) assert.ok(q.x >= 20 && q.x <= 180 && q.y >= 20 && q.y <= 130, name);
      }
      if (!s.varied) assert.equal(length, 70);
      if (i) assert.ok(Math.hypot(from.left.x - trips[i - 1].to.left.x, from.left.y - trips[i - 1].to.left.y) > 10, 'no se toma sola');
    });
  }
});
test('La camilla: con temblor, muchos intentos del nivel 10 se terminan sin errores', () => {
  const { settings, exercise } = LEVELS.find((l) => l.key === 'nivel8-10');
  for (let seed = 1; seed <= 12; seed++) {
    const game = exercise.create(settings, seeded(seed)), p = player(game, { speed: 60, shake: cameraShake(seeded(seed + 50)) });
    assert.ok(p.until('finished', 300000), `semilla ${seed}`);
    assert.equal(game.state().errors, 0, `semilla ${seed}`);
  }
});
