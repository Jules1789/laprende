import { createHold } from './level1.js';
import { createClock } from './clock.js';
import { createLinger } from './linger.js';
import { createRoute } from './route.js';

const GRAB = 10, LEAVE = 2;     // para tomar la orilla; margen para no marcar un temblor
const TAKE_MS = 400, OPEN_MS = 300, FAULT_MS = 200, LOST_MS = 200, HOLD_MS = 300;
const DRIFT_MS = 6000;          // lo que tarda la zona en ir y volver
const SIDEWAYS = 0.6;           // coseno: con menos que esto, no jaló ni aflojó, se fue de lado
const TARGET = 8;
const NAMES = { left: 'izquierda', right: 'derecha' };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (a, b, k) => a + (b - a) * k;
const other = (hand) => (hand === 'left' ? 'right' : 'left');
/** Las medidas son para cuando aparta la izquierda; para la derecha se reflejan. */
const mirror = (holder, p) => (holder === 'left' ? p : { ...p, x: 200 - p.x });

/** En cada ronda una mano jala el tejido hacia su lado y la otra trabaja en lo que destapa. */
export function makeFlaps(random = Math.random, { rounds = 4, each = 3 } = {}) {
  return Array.from({ length: rounds }, (_, i) => (i % 2 ? 'right' : 'left')).map((holder) => {
    const edge = { x: 90, y: 55 + 40 * random() }, pull = { x: 50, y: edge.y - 12 + 24 * random() }, targets = [];
    while (targets.length < each) {
      const p = { x: 110 + 65 * random(), y: 28 + 94 * random(), radius: TARGET };
      if (!targets.length || distance(p, targets.at(-1)) >= 25) targets.push(p);
    }
    return { holder, edge: mirror(holder, edge), pull: mirror(holder, pull), targets: targets.map((p) => mirror(holder, p)) };
  });
}

/** Aparta y trabaja: mantener la tensión del tejido con una pinza mientras la otra trabaja. */
export function createLevel9(flaps, { zone = 16, drift = 0 } = {}) {
  const clock = createClock(), route = createRoute(), hit = createHold(HOLD_MS);
  const take = createLinger(TAKE_MS), settle = createLinger(OPEN_MS), torn = createLinger(FAULT_MS), slipped = createLinger(FAULT_MS);
  const all = flaps.flatMap(({ holder, targets }) => targets.map((p) => ({ ...p, hand: other(holder) })));
  const owner = flaps.flatMap((f) => f.targets.map(() => f));
  let index = 0, phase = 'edge', errors = 0, grip = null, lastGrip = -Infinity, expected = 0, seen = 0;
  const finished = () => index >= all.length;
  const round = () => owner[Math.min(index, all.length - 1)];
  const zoneAt = () => {
    const { pull } = round();
    return { x: pull.x, y: pull.y + drift * Math.sin((2 * Math.PI * clock.elapsed()) / DRIFT_MS) };
  };
  const needs = () => (phase === 'open' ? ['left', 'right'] : [round().holder]);

  function cover() {
    phase = 'edge';
    for (const l of [take, settle, torn, slipped]) l.reset();
    hit.reset();
    route.restart(round().holder); // el vaivén de sostener no era camino a la orilla
  }
  function fail(type, notice) {
    errors++;
    cover();
    return [{ type, sound: 'wrong', bad: true, notice }];
  }
  const tear = () => fail('torn', 'Se desgarró: jalaste de más. Toma otra vez la orilla.');

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      route.add(hands, t);
      const { holder, edge, pull } = round(), worker = other(holder), needed = needs();
      expected += needed.length;
      seen += needed.filter((h) => hands[h]).length;
      grip = hands[holder] ?? null;
      if (!grip) return []; // sin verla no se castiga ni se avanza
      const blind = t - lastGrip > LOST_MS, at = zoneAt(), off = distance(grip, at), pulled = distance(grip, edge), full = distance(pull, edge);
      lastGrip = t;
      if (phase === 'edge') {
        if (!take.update(pulled <= GRAB, step)) return [];
        phase = 'pull';
        route.hit({ ...edge, hand: holder }, 0);
        return [{ type: 'held', sound: 'tick' }];
      }
      if (blind && off > zone) { cover(); return []; } // no se vio qué pasó: se retoma, sin error
      if (phase === 'pull') {
        if (torn.update(pulled > full + zone + LEAVE && off > zone + LEAVE, step)) return tear(); // la zona se mueve: dentro de ella nunca
        if (!settle.update(off <= zone, step)) return [];
        phase = 'open';
        route.hit({ ...zoneAt(), hand: holder }, 0);
        route.restart(worker);
        return [{ type: 'open', sound: 'go' }];
      }
      if (slipped.update(off > zone + LEAVE, step)) {
        // Hacia dónde se salió: de más, de menos o de lado.
        const along = ((grip.x - at.x) * (at.x - edge.x) + (grip.y - at.y) * (at.y - edge.y)) / (distance(at, edge) * off);
        if (along > SIDEWAYS) return tear();
        if (along < -SIDEWAYS) return fail('loose', 'Se aflojó y se volvió a cubrir. Toma otra vez la orilla.');
        return fail('strayed', `Te saliste de la zona${drift ? ', que se mueve' : ''}. Toma otra vez la orilla.`);
      }
      if (!hit.update(hands[worker], all[index], t)) return [];
      hit.reset();
      route.hit(all[index], index + 1);
      const events = [{ type: 'hit', sound: 'hit' }], before = round();
      index++;
      if (finished()) return [...events, { type: 'finished' }];
      if (round() !== before) { cover(); route.restart(worker); route.restart(holder); grip = null; lastGrip = -Infinity; }
      return events;
    },
    pause(t) { clock.pause(t); hit.reset(); },
    resume(t) { clock.resume(t); if (!finished()) cover(); }, // retomar la orilla no es un error
    state() {
      const { lines, legs } = route.summary();
      return {
        index, total: all.length, done: index, errors, lines, legs, targets: all, phase, zoneAt: zoneAt(),
        pathMm: legs.reduce((sum, l) => sum + l.lengthMm, 0), idealMm: legs.reduce((sum, l) => sum + l.straightMm, 0),
        elapsedMs: clock.elapsed(), finished: finished(), visible: expected ? seen / expected : 1,
      };
    },
    needs,
    hud: () => `Blancos ${index}/${all.length}`,
    prompt() {
      if (finished() || phase === 'open') return '';
      const name = NAMES[round().holder];
      return phase === 'edge' ? `Toma la orilla del tejido con la ${name}.` : `Jala con la ${name} hasta la zona marcada y sostén.`;
    },
    hint() {
      if (finished()) return {};
      const { holder, edge } = round();
      return phase === 'edge' ? { [holder]: edge } : { [holder]: zoneAt(), ...(phase === 'open' ? { [other(holder)]: all[index] } : {}) };
    },
    draw(pen) {
      if (finished()) return;
      const { holder, edge, pull } = round(), target = zoneAt(), at = phase === 'edge' || !grip ? edge : grip;
      const open = Math.min(1, distance(at, edge) / distance(pull, edge));
      const over = phase !== 'edge' && distance(at, edge) > distance(pull, edge) + zone && distance(at, target) > zone;
      const x = (left) => (holder === 'left' ? left : 200 - left);
      const near = x(between(90, 64, open)), far = x(between(180, 97, open));
      if (phase === 'open') pen.target(all[index], hit.progress());
      pen.area([{ x: near, y: 24 }, at, { x: near, y: 126 }, { x: far, y: 126 }, { x: far, y: 24 }],
        { fill: over ? 'rgb(190 50 45 / .9)' : 'rgb(214 120 120 / .85)', stroke: '#7d3636', width: 4 });
      for (const y of [36, 55, 75, 95, 114]) pen.line([at, { x: far, y }], { width: 0.4 + 1.2 * open, color: 'rgb(125 54 54 / .6)' });
      if (phase === 'edge') {
        pen.circle(edge, GRAB, { fill: 'rgb(0 0 0 / .45)', stroke: pen.hand(holder), width: 9 });
        if (take.progress()) pen.circle(edge, GRAB + 3, { stroke: pen.mark, width: 8, fraction: take.progress() });
        pen.text(holder === 'left' ? 'I' : 'D', edge, 40);
        return;
      }
      pen.circle(target, zone, { fill: 'rgb(0 0 0 / .2)', stroke: pen.hand(holder), width: phase === 'open' ? 5 : 9 });
      if (phase === 'pull') pen.text('Aquí', target, 26);
    },
  };
}
