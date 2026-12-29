import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel5, makePairs } from '../public/js/level5.js';
import { createLevel6 } from '../public/js/level6.js';
import { makeLane } from '../public/js/lanes.js';
import { seeded } from '../public/js/minigames.js';
import { player } from './play.js';

const pairs = () => createLevel5(makePairs(seeded(4)));
test('Dos a la vez: una sola pinza en su lugar no basta', () => {
  const game = pairs(), p = player(game), { left } = game.state().pair;
  p.run(3000, { left });
  assert.deepEqual([game.state().index, game.state().errors], [0, 0]);
  assert.ok(p.until('hit'));
});
test('Dos a la vez: salirse ya colocada es un error; ir de paso, no', () => {
  const game = pairs(), p = player(game), { left } = game.state().pair;
  p.run(2500, { left });
  p.run(1500, { left: { x: 100, y: 10 } });
  p.run(1500, { left: { x: 100, y: 10 } });
  assert.equal(game.state().errors, 1);
  assert.ok(p.until('finished'));
  assert.equal(game.state().errors, 1);
});
test('Dos a la vez: no ver una pinza no es error ni cuenta como sostener', () => {
  const game = pairs(), p = player(game), { pair } = game.state();
  p.run(2500, { left: pair.left });
  p.hidden.left = true;
  p.run(3000, pair);
  assert.deepEqual([game.state().index, game.state().errors], [0, 0]);
});
test('Dos a la vez: los pares caben en la hoja y las pinzas no se cruzan', () => {
  for (const mirrored of [true, false]) for (const { left, right } of makePairs(Math.random, { count: 60, mirrored })) {
    assert.ok(left.x >= 20 && left.x <= 80 && right.x >= 120 && right.x <= 180 && right.x - left.x >= 40);
  }
});

const ride = () => createLevel6([[makeLane('ola', 'left')], [makeLane('media', 'left'), makeLane('media', 'right')]]);
test('No lo pierdas: el círculo espera si se pierde, y cuenta una sola vez', () => {
  const game = ride(), p = player(game);
  p.until('start');
  p.run(1000);
  p.run(3000, { left: { x: 40, y: 140 } });
  const [spot] = game.state().spots;
  p.run(2000, { left: { x: 40, y: 140 } });
  assert.deepEqual(game.state().spots[0], spot, 'no avanza solo');
  assert.equal(game.state().errors, 1);
  assert.ok(p.until('finished'));
  assert.deepEqual([game.state().index, game.state().errors], [2, 1]);
});
test('No lo pierdas: si la pinza no se ve, el círculo espera sin castigar', () => {
  const game = ride(), p = player(game);
  p.until('start');
  p.run(1000);
  p.hidden.left = true;
  const [spot] = game.state().spots;
  p.run(3000, {});
  assert.deepEqual([game.state().spots[0], game.state().errors], [spot, 0]);
  p.hidden.left = false;
  assert.ok(p.until('finished'));
  assert.equal(game.state().errors, 0);
});
test('la pausa detiene ambos ejercicios y no castiga al volver', () => {
  for (const game of [pairs(), ride()]) {
    const p = player(game);
    p.run(2000);
    const before = game.state().elapsedMs;
    game.pause(p.now());
    p.skip(60000);
    assert.deepEqual(game.update({ left: null, right: null }, p.now()), []);
    game.resume(p.now());
    p.run(1500, { left: { x: 100, y: 10 }, right: { x: 100, y: 140 } });
    assert.ok(game.state().elapsedMs - before < 1700);
    assert.equal(game.state().errors, 0);
  }
});
