import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel4, makeRounds } from '../public/js/level4.js';
import { player } from './play.js';

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

test('cuatro rondas alternadas, con blancos lejos de la pinza que sostiene', () => {
  for (let i = 0; i < 50; i++) {
    const rounds = makeRounds();
    assert.deepEqual(rounds.map((r) => r.holder), ['left', 'right', 'left', 'right']);
    for (const { spot, targets } of rounds) {
      assert.equal(targets.length, 3);
      for (const p of targets) {
        assert.ok(far(p, spot) >= 45);
        assert.ok(p.x >= 20 && p.x <= 180 && p.y >= 20 && p.y <= 130);
      }
    }
  }
});
test('completo: 12 blancos sin errores', () => {
  const game = createLevel4(makeRounds()), p = player(game);
  assert.ok(p.until('finished'));
  const s = game.state();
  assert.deepEqual([s.index, s.errors, s.finished], [12, 0, true]);
  assert.equal(s.legs.length, 12);
  assert.ok(s.pathMm <= 1.5 * s.idealMm, `${s.pathMm} / ${s.idealMm}`);
});
test('soltar cuenta una vez y detiene los blancos hasta volver', () => {
  const game = createLevel4(makeRounds()), p = player(game);
  p.until('held');
  p.run(1200, { left: { x: 100, y: 20 } });
  assert.equal(game.state().errors, 1);
  const { index } = game.state();
  p.run(2500, { right: game.state().target, left: { x: 100, y: 20 } });
  assert.deepEqual([game.state().index, game.state().errors], [index, 1]);
  assert.ok(p.until('finished'));
  assert.equal(game.state().errors, 1);
});
test('perder de vista a la que sostiene no es error', () => {
  const game = createLevel4(makeRounds()), p = player(game);
  p.until('held');
  p.hidden.left = true;
  p.run(1500);
  assert.equal(game.state().errors, 0);
  assert.ok(game.state().visible < 1);
});
