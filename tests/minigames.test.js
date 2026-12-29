import test from 'node:test';
import assert from 'node:assert/strict';
import { MINIGAMES, seeded } from '../public/js/minigames.js';
import { player, cameraShake } from './play.js';
import { EVERY_GRADE } from '../public/js/grades.js';

const make = (id, seed = 7) => MINIGAMES.find((g) => g.id === id).create(seeded(seed));

for (const { id, name } of MINIGAMES) {
  test(`${name}: jugar bien da puntos y termina a tiempo`, () => {
    const game = make(id), p = player(game, { speed: 140 });
    assert.ok(p.until('finished', 50000));
    assert.ok(game.state().points >= 8, `${game.state().points} puntos`);
    assert.ok(game.state().elapsedMs <= 46000);
    assert.deepEqual(game.update({ left: null, right: null }, p.now() + 100), []);
  });
  test(`${name}: sin moverse no se gana ni se queda en negativo`, () => {
    const game = make(id), p = player(game);
    p.hidden.left = p.hidden.right = true;
    assert.ok(p.until('finished', 50000));
    assert.equal(game.state().points, 0);
  });
  test(`${name}: la misma semilla repite el mismo juego`, () => {
    const run = (seed) => { const game = make(id, seed), p = player(game); p.run(12000); return JSON.stringify([game.state(), p.events]); };
    assert.equal(run(3), run(3));
    assert.notEqual(run(3), run(4));
  });
}
test('Burbujas: la otra pinza no revienta y el germen quita puntos', () => {
  const game = make('burbujas'), p = player(game);
  p.hidden.left = true;
  p.run(4000, {});
  let bubble;
  for (let i = 0; i < 900 && !bubble; i++) { p.step({}); bubble = game.state().items.find((b) => b.kind === 'left' && b.y < 120 && b.y > 40); }
  const before = game.state().points;
  Object.assign(p.tips.right, { x: bubble.x, y: bubble.y });
  p.step({});
  assert.equal(game.state().points, before);
  p.hidden.left = false;
  Object.assign(p.tips.left, { x: bubble.x, y: bubble.y });
  Object.assign(p.tips.right, { x: 190, y: 148 });
  assert.ok(p.step({}).some((e) => e.type === 'point'));
});
test('Memoria: una luz equivocada no suma y empieza otra secuencia', () => {
  const game = make('memoria'), p = player(game);
  for (let i = 0; i < 400 && game.state().phase !== 'repeat'; i++) p.step({});
  const { expected, pads } = game.state();
  const wrong = pads.find((q) => q.hand === expected.hand && q !== expected);
  Object.assign(p.tips[expected.hand], { x: wrong.x, y: wrong.y });
  p.run(400, {});
  assert.ok(p.events.includes('bad'));
  assert.equal(game.state().points, 0);
  assert.equal(game.state().phase, 'show');
});
test('los 10 niveles de cada minijuego se pueden superar, aun con temblor', () => {
  for (const { id, goals, create } of MINIGAMES) {
    assert.equal(goals.length, EVERY_GRADE.length);
    for (const grade of EVERY_GRADE) {
      const points = [1, 2, 3, 4, 5].map((s) => {
        const game = create(seeded(s * 31), grade), p = player(game, { speed: 70, shake: cameraShake(seeded(s)) });
        p.until('finished', 50000);
        return game.state().points;
      }).sort((a, b) => a - b);
      assert.ok(points[2] >= goals[grade - 1], `${id} ${grade}: ${points} de ${goals[grade - 1]}`);
    }
  }
});
