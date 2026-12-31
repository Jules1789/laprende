import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel3 } from '../public/js/level3.js';
import { LANES } from '../public/js/lanes.js';
import { player } from './play.js';

test('los caminos caben en la hoja y alternan de mano', () => {
  assert.deepEqual(LANES.map((l) => l.hand), ['left', 'right', 'left', 'right']);
  for (const { points } of LANES) for (const p of points) assert.ok(p.x >= 20 && p.x <= 180 && p.y >= 20 && p.y <= 130, JSON.stringify(p));
});
test('recorrerlos bien da 4 caminos sin errores y recorrido directo', () => {
  const game = createLevel3(), p = player(game);
  assert.ok(p.until('finished'));
  const s = game.state();
  assert.deepEqual([s.index, s.errors, s.finished], [4, 0, true]);
  assert.ok(s.pathMm < 1.2 * s.idealMm && s.pathMm > 0.8 * s.idealMm, `${s.pathMm} / ${s.idealMm}`);
  assert.equal(s.visible, 1);
});
test('salirse cuenta una vez y hay que volver a donde se salió', () => {
  const game = createLevel3(), p = player(game);
  p.until('start');
  p.run(700);
  const away = { left: { x: p.tips.left.x, y: 135 } };
  p.run(1500, away);
  assert.equal(game.state().errors, 1);
  p.run(2000, { left: LANES[0].points.at(-1) });
  assert.equal(game.state().index, 0, 'llegar a la meta por fuera no vale');
  assert.equal(game.state().errors, 1);
  assert.ok(p.until('finished'));
  assert.equal(game.state().errors, 1);
});
test('un temblor breve fuera del camino no cuenta', () => {
  const game = createLevel3(), p = player(game);
  p.until('start');
  p.run(500);
  const back = { ...p.tips.left };
  p.tips.left.y += 25;
  p.run(100, {});
  Object.assign(p.tips.left, back);
  p.run(100, {});
  assert.equal(game.state().errors, 0);
});
test('si no se vio por dónde salió, no castiga', () => {
  const game = createLevel3(), p = player(game);
  p.until('start');
  p.run(500);
  p.hidden.left = true;
  p.run(600, {});
  p.tips.left.y = 130;
  p.hidden.left = false;
  p.run(600, {});
  assert.equal(game.state().errors, 0);
  assert.ok(game.state().visible < 1);
  assert.ok(p.until('finished'));
});
test('la pausa detiene el reloj', () => {
  const game = createLevel3(), p = player(game);
  p.run(1000);
  const before = game.state().elapsedMs;
  game.pause(p.now());
  p.skip(50000);
  assert.deepEqual(game.update({ left: null, right: null }, p.now()), []);
  game.resume(p.now());
  p.run(33);
  assert.ok(game.state().elapsedMs - before < 100);
});
test('quedarse a un par de unidades de la meta también la alcanza', () => {
  const game = createLevel3(), p = player(game), end = LANES[0].points.at(-1), before = LANES[0].points.at(-4);
  const d = Math.hypot(end.x - before.x, end.y - before.y);
  p.until('start');
  for (let i = 0; i < 400 && game.state().index === 0; i++) {
    const goal = game.hint().left;
    // Nunca llega al último punto: se queda 2 unidades antes.
    p.step({ left: goal === end ? { x: end.x - (2 * (end.x - before.x)) / d, y: end.y - (2 * (end.y - before.y)) / d } : goal });
  }
  assert.equal(game.state().index, 1);
});
