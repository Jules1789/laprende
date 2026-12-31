import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISES, GROUPS, LEVELS } from '../public/js/exercises.js';
import { GRADES } from '../public/js/grades.js';
import { makeTargets, createLevel1 } from '../public/js/level1.js';
import { SHAPE_NAMES, makeLane } from '../public/js/lanes.js';
import { createMotion } from '../public/js/motion.js';
import { createRoute, detourExcess } from '../public/js/route.js';
import { score, PRECISION_WEIGHTS } from '../public/js/scoring.js';
import { seeded } from '../public/js/minigames.js';
import { laneMap, mapSvg } from '../public/js/map.js';
import { player, cameraShake } from './play.js';

const of = (id) => LEVELS.filter((l) => l.exercise.id === id);

test('cada nivel tiene nombre y clave propios', () => {
  assert.equal(LEVELS.length, EXERCISES.length * GRADES);
  assert.equal(new Set(LEVELS.map((l) => l.key)).size, EXERCISES.length * GRADES);
  assert.equal(new Set(LEVELS.map((l) => l.name)).size, EXERCISES.length * GRADES);
  for (const l of LEVELS) assert.doesNotMatch(l.text, /NaN|undefined|\.\d{3}/, l.text);
});
test('los ejercicios van en dos grupos y en el orden acordado', () => {
  assert.deepEqual(GROUPS.map((g) => [g.name, g.exercises.map((e) => e.title)]), [
    ['Sin material', ['Conoce tus pinzas', 'Sigue el camino', 'Sostén y trabaja', 'Dos a la vez', 'No lo pierdas',
      'Empuja la pelota', 'La camilla', 'Aparta y trabaja', 'Despega']],
    ['Con material', ['Transferencia']],
  ]);
  assert.deepEqual(GROUPS.flatMap((g) => g.exercises), EXERCISES);
  assert.equal(LEVELS.length, 100);
});
test('terminar antes de empezar o a medias deja un mapa legible', () => {
  for (const { exercise, settings, name } of LEVELS.filter((l) => l.exercise.id >= 7)) {
    const game = exercise.create(settings, seeded(3)), p = player(game);
    for (const ms of [0, 4000]) {
      p.run(ms);
      const s = game.state();
      const svg = s.lanes ? laneMap(s) : mapSvg({ targets: s.targets, done: s.done, lines: s.lines, detour: null });
      assert.doesNotMatch(svg, /NaN|undefined/, name);
      assert.equal(s.finished, false, name);
    }
  }
});
test('el nivel 1 conserva la clave y la meta de antes', () => {
  assert.deepEqual([1, 2, 3, 4].map((id) => of(id)[0].key), ['nivel1', 'nivel2', 'nivel3', 'nivel4']);
  assert.deepEqual([1, 2, 3, 4].map((id) => of(id)[0].settings.targetMs), [30000, 90000, 45000, 60000]);
  assert.deepEqual(of(1)[0].settings.radius, 10);
  assert.equal(of(3)[0].settings.half, 9);
});
test('cada nivel es más difícil que el anterior y ninguno más fino que lo que ve la cámara', () => {
  // Más piezas, más chicas, más tiempo quieto o más rápido: algo sube y nada baja.
  const HARDER = { count: 1, radius: -1, holdMs: 1, half: -1, spot: -1, rounds: 1, each: 1, speed: 1, trips: 1, paceMs: -1, mazes: 1, steps: 1, turns: 1, holes: 1, tilt: -1, slack: -1, zone: -1, drift: 1, fields: 1, depth: 1, bend: 1, branches: 1, gap: -1 };
  for (const { id, title } of EXERCISES) {
    const all = of(id).map((l) => l.settings);
    for (let i = 1; i < all.length; i++) {
      const steps = Object.entries(HARDER).filter(([k]) => k in all[i]).map(([k, sign]) => sign * (all[i][k] - all[i - 1][k]));
      assert.ok(steps.every((d) => d >= 0), `${title} ${i + 1} baja en algo`);
      assert.ok(steps.some((d) => d > 0) || String(all[i].names) !== String(all[i - 1].names), `${title} ${i + 1} es igual al anterior`);
    }
    const last = all.at(-1);
    assert.ok((last.radius ?? 7) >= 7 && (last.half ?? 6.5) >= 6.5, title);
  }
});
test('todas las formas caben en la hoja, con espacio para el camino', () => {
  for (const name of SHAPE_NAMES) for (const hand of ['left', 'right']) {
    for (const p of makeLane(name, hand).points) assert.ok(p.x >= 20 && p.x <= 180 && p.y >= 20 && p.y <= 130, `${name} ${JSON.stringify(p)}`);
  }
});

test('ningún blanco aparece debajo de la otra pinza', () => {
  for (const { settings } of of(1)) for (let s = 1; s <= 60; s++) {
    const targets = makeTargets(seeded(s), settings);
    targets.forEach((target, i) => {
      const resting = targets.slice(0, i).findLast((q) => q.hand !== target.hand);
      if (resting) assert.ok(Math.hypot(target.x - resting.x, target.y - resting.y) >= 25, `${i}`);
    });
  }
});

/** Juega un nivel entero y lo califica como la app. Con `detour`, cada punta pasea antes 4 veces el recorrido ideal. */
function play({ exercise, settings }, { detour = false, ...options } = {}) {
  if (detour) options.detour = 4 * play({ exercise, settings }, options).s.idealMm;
  const random = seeded(5), motion = createMotion(), route = createRoute();
  let game, targets;
  if (exercise.create) game = exercise.create(settings, random);
  else {
    targets = makeTargets(random, settings);
    const inner = createLevel1(targets, settings);
    game = { ...inner, update: (h, t) => {
      const { current, index } = inner.state(), events = inner.update(h, t);
      if (events.includes('hit')) route.hit(current, index + 1);
      return events.map((type) => ({ type }));
    }, hint: () => { const { current } = inner.state(); return current ? { [current.hand]: current } : {}; } };
  }
  const update = game.update;
  const p = player({ ...game, update: (h, t) => { motion.add(h, t); route.add(h, t); return update(h, t); } }, options);
  const done = p.until('finished', 400000), s = game.state(), { pathMm, pauses } = motion.summary();
  const legs = s.legs ?? (targets ? route.summary().legs : []);
  const r = score({
    finished: done, elapsedMs: s.elapsedMs, targetMs: settings.targetMs, errors: s.errors, pauses, idealMm: s.idealMm,
    pathMm: s.pathMm ?? pathMm.left + pathMm.right, detourMm: detourExcess(legs), weights: targets ? undefined : PRECISION_WEIGHTS,
  });
  return { done, s, r, pauses };
}
for (const { id, title } of EXERCISES.filter((e) => e.id !== 2)) {
  test(`${title}: jugar perfecto da 100 % en los 10 niveles`, () => {
    for (const level of of(id)) {
      const { done, s, r, pauses } = play(level);
      assert.ok(done && s.errors === 0, level.name);
      assert.equal(r.percent, 100, `${level.name}: ${JSON.stringify({ r, pauses, s: [s.elapsedMs, level.settings.targetMs, s.pathMm, s.idealMm] })}`);
    }
  });
  test(`${title}: el temblor de la cámara no marca errores ni impide terminar`, () => {
    for (const level of of(id)) {
      const { done, s, r, pauses } = play(level, { speed: 60, shake: cameraShake(seeded(9)) });
      assert.ok(done, `${level.name} no se pudo terminar`);
      if (process.env.VER) console.log(level.name, 'errores', s.errors, 'trabas', pauses, 'calif', r.percent, JSON.stringify(r.parts), 'tiempo', (s.elapsedMs / 1000).toFixed(0), 'meta', level.settings.targetMs / 1000);
      assert.equal(s.errors, 0, `${level.name}: ${s.errors} errores`);
      assert.equal(r.percent, 100, `${level.name}: el temblor baja la calificación a ${r.percent}`);
    }
  });
  if (id >= 7) test(`${title}: un rodeo claro baja la calificación`, () => {
    const { done, s, r } = play(of(id)[0], { detour: true });
    assert.ok(done && s.errors === 0);
    assert.ok(r.parts.economy < 100 && r.percent < 100, `${r.percent}`);
  });
}
