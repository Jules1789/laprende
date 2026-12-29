import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel2, CIRCLES, circleNear, LEVEL2_TARGET_MS, MAX_MS } from '../public/js/level2.js';

const RADIUS = 12;
const AWAY = { left: { x: 20, y: 148 }, right: { x: 180, y: 148 } };

/** Mesa simulada: las pinzas llevan los aros en línea recta a 30 cuadros por segundo. */
function table(settings = {}) {
  const level = createLevel2({ ringRadius: RADIUS, ...settings });
  const rings = CIRCLES.left.map((c) => ({ x: c.x, y: c.y, seen: true }));
  const hands = { left: { ...AWAY.left }, right: { ...AWAY.right } };
  const hidden = { left: false, right: false };
  const events = [];
  let t = 0;
  const step = () => {
    t += 33;
    const visible = { left: hidden.left ? null : { ...hands.left }, right: hidden.right ? null : { ...hands.right } };
    events.push(...level.update({ rings: rings.map((r) => ({ ...r })), hands: visible }, t).map((e) => e.type));
  };
  const wait = (ms) => { for (let i = 0; i < ms / 33; i++) step(); };
  const go = (hand, to, ring = null, ms = 500) => {
    const from = { ...hands[hand] }, n = Math.ceil(ms / 33);
    for (let i = 1; i <= n; i++) {
      hands[hand] = { x: from.x + ((to.x - from.x) * i) / n, y: from.y + ((to.y - from.y) * i) / n };
      if (ring !== null) Object.assign(rings[ring], { x: hands[hand].x, y: hands[hand].y });
      step();
    }
  };
  const retreat = (hand) => go(hand, AWAY[hand], null, 300);
  const MIDDLE = { x: 100, y: 75 };
  /** Un pase bien hecho del aro al círculo dado. */
  const pass = (ring, circle, giver = 'left') => {
    const receiver = giver === 'left' ? 'right' : 'left';
    go(giver, rings[ring]);
    go(giver, MIDDLE, ring);
    go(receiver, MIDDLE);
    retreat(giver);
    go(receiver, circle, ring);
    retreat(receiver);
    wait(600);
  };
  return { level, rings, hands, hidden, events, wait, go, retreat, pass, MIDDLE, now: () => t };
}

test('hay seis círculos por lado, separados y dentro de la hoja', () => {
  for (const side of ['left', 'right']) assert.equal(CIRCLES[side].length, 6);
  const all = [...CIRCLES.left, ...CIRCLES.right];
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 40)));
  assert.equal(circleNear({ x: CIRCLES.right[0].x + 14, y: CIRCLES.right[0].y }).side, 'right');
  assert.equal(circleNear({ x: 100, y: 75 }), null);
});

test('un pase limpio cuenta y no deja errores', () => {
  const s = table();
  s.wait(300);
  s.pass(0, CIRCLES.right[0]);
  assert.deepEqual(s.events, ['pass']);
  const { passes, total, errors, phase } = s.level.state();
  assert.deepEqual([passes, total, errors, phase], [1, 12, 0, 'go']);
});

test('ida y regreso completos: 12 pases sin errores y recorrido directo', () => {
  const s = table();
  s.wait(300);
  for (let i = 0; i < 6; i++) s.pass(i, CIRCLES.right[i]);
  assert.equal(s.level.state().phase, 'back');
  for (let i = 0; i < 6; i++) s.pass(i, CIRCLES.left[i], 'right');
  const state = s.level.state();
  assert.deepEqual(s.events.filter((e) => e !== 'pass'), ['turn', 'finished']);
  assert.deepEqual([state.passes, state.errors, state.finished, state.targetMs], [12, 0, true, LEVEL2_TARGET_MS]);
  assert.ok(state.pathMm < 1.5 * state.idealMm, `${state.pathMm} / ${state.idealMm}`);
  assert.ok(state.visible > 0.95);
});

test('se cayó: un error, y la misma pinza lo recoge y sigue', () => {
  const s = table();
  s.wait(300);
  s.go('left', s.rings[0]);
  s.go('left', { x: 95, y: 52 }, 0);
  s.retreat('left');
  s.wait(1500);
  assert.deepEqual(s.events, ['dropped']);
  s.pass(0, CIRCLES.right[0]);
  assert.deepEqual(s.events, ['dropped', 'pass']);
  assert.equal(s.level.state().errors, 1);
});

test('no hubo paso: no cuenta hasta regresarlo y repetirlo', () => {
  const s = table();
  s.wait(300);
  s.go('left', s.rings[0]);
  s.go('left', CIRCLES.right[0], 0);
  s.retreat('left');
  s.wait(700);
  assert.deepEqual(s.events, ['no-pass']);
  assert.equal(s.level.state().passes, 0);
  s.go('left', s.rings[0]);
  s.go('left', CIRCLES.left[0], 0);
  s.retreat('left');
  s.wait(700);
  s.pass(0, CIRCLES.right[0]);
  assert.deepEqual(s.events, ['no-pass', 'pass']);
});

test('acercar la otra pinza sin entregarlo tampoco es un pase', () => {
  const s = table();
  s.wait(300);
  s.go('left', s.rings[0]);
  s.go('left', s.MIDDLE, 0);
  s.go('right', s.MIDDLE);
  s.retreat('right');
  s.go('left', CIRCLES.right[0], 0, 900);
  s.retreat('left');
  s.wait(700);
  assert.deepEqual(s.events, ['no-pass']);
});

test('pinza equivocada: un solo error aunque lo lleve lejos', () => {
  const s = table();
  s.wait(300);
  s.go('right', s.rings[3]);
  s.go('right', s.MIDDLE, 3, 900);
  s.go('right', CIRCLES.left[3], 3);
  s.retreat('right');
  s.wait(700);
  assert.deepEqual(s.events, ['wrong-hand']);
  s.pass(3, CIRCLES.right[0]);
  assert.deepEqual([s.level.state().errors, s.level.state().passes], [1, 1]);
});

test('fuera de su lugar: la que recibió lo acomoda y el pase vale', () => {
  const s = table();
  s.wait(300);
  const between = { x: (CIRCLES.right[0].x + CIRCLES.right[1].x) / 2, y: 52 };
  s.pass(0, between);
  assert.deepEqual(s.events, ['misplaced']);
  s.go('right', s.rings[0]);
  s.go('right', CIRCLES.right[0], 0);
  s.retreat('right');
  s.wait(700);
  assert.deepEqual(s.events, ['misplaced', 'pass']);
  assert.equal(s.level.state().errors, 1);
});

test('soltarlo en su círculo de salida no es error', () => {
  const s = table();
  s.wait(300);
  s.go('left', s.rings[0]);
  s.go('left', { x: s.rings[0].x + 25, y: s.rings[0].y }, 0);
  s.go('left', CIRCLES.left[0], 0);
  s.retreat('left');
  s.wait(1000);
  assert.deepEqual(s.events, []);
});

test('empujar otro aro fuera de su círculo cuenta como caída', () => {
  const s = table();
  s.wait(300);
  s.go('left', { x: s.rings[1].x - 10, y: s.rings[1].y });
  Object.assign(s.rings[1], { x: s.rings[1].x + 22 });
  s.wait(100);
  s.retreat('left');
  s.wait(700);
  assert.deepEqual(s.events, ['dropped']);
});

test('en la duda no castiga: si no se vio a quien lo dejó, el pase vale', () => {
  const s = table();
  s.wait(300);
  s.go('left', s.rings[0]);
  s.go('left', s.MIDDLE, 0);
  s.hidden.right = true;
  s.go('right', s.MIDDLE);
  s.go('right', CIRCLES.right[0], 0, 700);
  s.retreat('left');
  s.retreat('right');
  s.hidden.right = false;
  s.wait(700);
  assert.deepEqual(s.events, ['pass']);
});

test('aro perdido: dos errores, y uno si reaparece', () => {
  const s = table();
  s.wait(300);
  s.rings[5].seen = false;
  s.wait(4500);
  assert.deepEqual(s.events, []);
  s.wait(700);
  assert.deepEqual(s.events, ['lost']);
  assert.deepEqual([s.level.state().errors, s.level.state().total], [2, 10]);
  assert.equal(s.level.state().targetMs, (LEVEL2_TARGET_MS * 10) / 12);
  s.rings[5].seen = true;
  s.wait(700);
  assert.deepEqual(s.events, ['lost', 'found']);
  assert.deepEqual([s.level.state().errors, s.level.state().total], [1, 12]);
});

test('tapado por una pinza no se da por perdido', () => {
  const s = table();
  s.wait(300);
  s.go('left', s.rings[5]);
  s.rings[5].seen = false;
  s.wait(7000);
  assert.deepEqual(s.events, []);
});

test('con dos aros perdidos o cinco minutos queda incompleto', () => {
  const s = table();
  s.wait(300);
  s.rings[1].seen = s.rings[3].seen = false;
  s.wait(5500);
  assert.equal(s.events.at(-1), 'over');
  assert.deepEqual([s.level.state().finished, s.level.state().over], [false, 'lost']);

  const slow = createLevel2({ ringRadius: RADIUS });
  const still = { rings: CIRCLES.left.map((c) => ({ ...c, seen: true })), hands: AWAY };
  slow.update(still, 0);
  slow.update(still, MAX_MS + 1);
  assert.equal(slow.state().over, 'time');
});

test('la pausa detiene el reloj', () => {
  const level = createLevel2({ ringRadius: RADIUS });
  const still = { rings: CIRCLES.left.map((c) => ({ ...c, seen: true })), hands: AWAY };
  level.update(still, 1000);
  level.update(still, 3000);
  level.pause(3000);
  level.resume(60000);
  level.update(still, 61000);
  assert.equal(level.state().elapsedMs, 3000);
});
test('con dos vueltas son 24 pases, sin errores y con su propia meta', () => {
  const { level, pass, events } = table({ trips: 2, radius: 11, paceMs: 5000 });
  for (let half = 0; half < 4; half++) {
    assert.equal(level.state().finished, false);
    for (let i = 0; i < 6; i++) pass(i, CIRCLES[half % 2 ? 'left' : 'right'][i], half % 2 ? 'right' : 'left');
  }
  const s = level.state();
  assert.deepEqual([s.passes, s.total, s.errors, s.finished, s.targetMs], [24, 24, 0, true, 120000]);
  assert.equal(events.filter((e) => e === 'turn').length, 3);
});
test('con círculos más chicos, quedar en la orilla ya no vale', () => {
  const { level, pass } = table({ radius: 11 }), { x, y } = CIRCLES.right[0];
  pass(0, { x: x + 13, y });
  assert.equal(level.state().errors, 1);
});
