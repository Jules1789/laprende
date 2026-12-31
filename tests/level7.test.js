import test from 'node:test';
import assert from 'node:assert/strict';
import { makeMazes } from '../public/js/mazes.js';
import { createLevel7 } from '../public/js/level7.js';
import { LEVELS } from '../public/js/exercises.js';
import { seeded } from '../public/js/minigames.js';
import { player, cameraShake } from './play.js';

const P = (x, y) => ({ x, y });
const maze = { path: [P(30, 57.5), P(65, 57.5), P(100, 57.5), P(100, 92.5)], holes: [{ from: P(100, 57.5), at: P(135, 57.5) }] };
function setup(tip = P(15, 57.5), options) {
  const game = createLevel7([maze], { half: 12 }), p = player(game, options);
  Object.assign(p.tips.left, tip);
  return { game, p, ball: () => game.state().ball };
}

test('Empuja la pelota: avanza al empujarla y se queda donde se deja', () => {
  const { p, ball } = setup();
  p.run(1500, { left: P(56, 57.5) });
  assert.ok(Math.abs(ball().x - 65) < 1, `${ball().x}`);
  p.run(1000, { left: P(40, 57.5) });
  assert.ok(Math.abs(ball().x - 65) < 1);
});
test('Empuja la pelota: las paredes la frenan', () => {
  const { p, ball } = setup(P(30, 40));
  for (let i = 0; i < 45; i++) { p.step({ left: P(30, 75) }); assert.ok(ball().y <= 57.5 + 7.01, `${ball().y}`); }
});
test('Empuja la pelota: caer en un hoyo es un error y regresa al último punto de control', () => {
  const { game, p, ball } = setup();
  p.run(3000, { left: P(130, 57.5) });
  assert.equal(game.state().errors, 1);
  assert.deepEqual(ball(), P(100, 57.5));
});
test('Empuja la pelota: una punta que reaparece encima no la dispara', () => {
  const { p, ball } = setup();
  p.run(200, {});
  p.hidden.left = true;
  p.run(500, { left: P(33, 57.5) });
  p.hidden.left = false;
  p.run(500, { left: P(33, 57.5) });
  assert.deepEqual(ball(), P(30, 57.5));
});
test('Empuja la pelota: volver de la pausa sobre ella no la mueve', () => {
  const { game, p, ball } = setup();
  p.run(200, {});
  game.pause(p.now());
  p.skip(5000);
  Object.assign(p.tips.left, P(33, 57.5));
  game.resume(p.now());
  p.run(500, {});
  assert.deepEqual(ball(), P(30, 57.5));
  assert.equal(game.state().errors, 0);
});
test('Empuja la pelota: un brinco de un solo cuadro no la mueve', () => {
  const { p, ball } = setup(P(18, 57.5));
  p.run(200, {});
  p.tips.left.x = 26;
  p.step({});
  p.tips.left.x = 18;
  p.run(200, {});
  assert.deepEqual(ball(), P(30, 57.5));
});
test('Empuja la pelota: se termina con cualquiera de las dos manos', () => {
  // El jugador automático usa la izquierda en el primer laberinto y la derecha en el segundo.
  const game = createLevel7([maze, maze], { half: 12 }), p = player(game);
  assert.deepEqual(Object.keys(game.hint()), ['left']);
  assert.ok(p.until('maze'));
  assert.deepEqual(Object.keys(game.hint()), ['right']);
  assert.ok(p.until('finished'));
  assert.equal(game.state().errors, 0);
});
test('Empuja la pelota: ir pegada a la pared no impide llegar a la meta', () => {
  const { game, p } = setup(P(30, 40));
  p.run(700, { left: P(30, 56) });   // la recarga abajo
  p.run(700, { left: P(12, 40) });
  p.run(700, { left: P(12, 64) });
  p.run(1500, { left: P(91, 64) });
  assert.ok(p.until('finished'));
  assert.equal(game.state().errors, 0);
});
test('Empuja la pelota: los laberintos cumplen lo pedido', () => {
  for (const { settings: s, name } of LEVELS.filter((l) => l.exercise.id === 7)) for (let seed = 1; seed <= 40; seed++) {
    const all = makeMazes(seeded(seed), s);
    assert.equal(all.length, s.mazes);
    for (const m of all) {
      assert.equal(m.path.length, s.steps + 1, name);
      assert.equal(m.holes.length, s.holes, name);
      const spots = [...m.path, ...m.holes.map((h) => h.at)];
      assert.equal(new Set(spots.map((q) => `${q.x},${q.y}`)).size, s.steps + 1 + s.holes, name);
      assert.ok(spots.every((q) => q.x >= 20 && q.x <= 180 && q.y >= 20 && q.y <= 130));
      const turns = m.path.slice(1, -1).filter((q, i) => m.path[i].x !== m.path[i + 2].x && m.path[i].y !== m.path[i + 2].y).length;
      assert.equal(turns, s.turns, name);
      for (const { from } of m.holes) assert.ok(m.path.slice(1, -1).includes(from), 'el hoyo sale de en medio');
    }
  }
});
test('Empuja la pelota: con temblor, muchos laberintos del nivel 10 se terminan sin errores', () => {
  const { settings, exercise } = LEVELS.find((l) => l.key === 'nivel7-10');
  for (let seed = 1; seed <= 12; seed++) {
    const game = exercise.create(settings, seeded(seed)), p = player(game, { speed: 60, shake: cameraShake(seeded(seed + 50)) });
    assert.ok(p.until('finished', 300000), `semilla ${seed}`);
    assert.equal(game.state().errors, 0, `semilla ${seed}`);
  }
});
test('Empuja la pelota: el nivel 1 deja al menos la misma holgura que el 10', () => {
  const effort = (grade) => {
    const { exercise, settings } = LEVELS.find((l) => l.exercise.id === 7 && l.grade === grade), sum = { time: 0, path: 0 };
    for (let seed = 1; seed <= 20; seed++) {
      const game = exercise.create(settings, seeded(seed)), p = player(game, { speed: 60, shake: cameraShake(seeded(seed)) });
      assert.ok(p.until('finished', 300000));
      sum.time += game.state().elapsedMs / settings.targetMs / 20;
      sum.path += game.state().pathMm / game.state().idealMm / 20;
    }
    return sum;
  };
  const easy = effort(1), hard = effort(10);
  assert.ok(easy.time <= hard.time + 0.02, `tiempo ${easy.time} contra ${hard.time}`);
  assert.ok(easy.path <= 1.1, `recorrido ${easy.path} contra ${hard.path}`);
});
