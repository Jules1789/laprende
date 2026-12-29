import { createHold, HIT_RADIUS_MM } from './level1.js';
import { createClock } from './clock.js';
import { createRoute } from './route.js';

/** Meta provisional: se ajusta con tiempos reales. */
export const LEVEL4_TARGET_MS = 60000;
export const SPOT_RADIUS = 14;
const LEAVE = 3;          // margen para no marcar un temblor en la orilla
const TAKE_MS = 500, LEAVE_MS = 250;
const NAMES = { left: 'izquierda', right: 'derecha' };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const other = (hand) => (hand === 'left' ? 'right' : 'left');

/** En cada ronda una mano sostiene de su lado y la otra trabaja en varios blancos. */
export function makeRounds(random = Math.random, { rounds = 4, each = 3, spot: spotRadius = SPOT_RADIUS, radius = HIT_RADIUS_MM } = {}) {
  return Array.from({ length: rounds }, (_, i) => (i % 2 ? 'right' : 'left')).map((holder) => {
    // Se calcula como si sostuviera la izquierda y se refleja para la derecha.
    const spot = { x: 38 + 20 * random(), y: 50 + 50 * random() }, targets = [];
    while (targets.length < each) {
      const p = { x: 90 + 85 * random(), y: 25 + 100 * random() };
      if (distance(p, spot) >= 45 && (!targets.length || distance(p, targets.at(-1)) >= 35)) targets.push(p);
    }
    const place = (p) => (holder === 'left' ? p : { x: 200 - p.x, y: p.y });
    return { holder, spot: { ...place(spot), radius: spotRadius }, targets: targets.map((p) => ({ ...place(p), radius })) };
  });
}

/** Nivel 4: sostener con una pinza mientras la otra trabaja. */
export function createLevel4(rounds, { holdMs } = {}) {
  const clock = createClock(), hit = createHold(holdMs), route = createRoute();
  const all = rounds.flatMap(({ holder, targets }) => targets.map((p) => ({ ...p, hand: other(holder) })));
  const owner = rounds.flatMap((r) => r.targets.map(() => r));
  let index = 0, errors = 0, held = false, begun = -1, inMs = 0, outMs = 0;
  let expected = 0, seen = 0;
  const finished = () => index >= all.length;
  const round = () => owner[index];

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      route.add(hands, t);
      const { holder, spot } = round(), worker = other(holder), grip = hands[holder];
      expected += 2;
      seen += Boolean(hands.left) + Boolean(hands.right);
      if (!held) {
        inMs = grip && distance(grip, spot) <= spot.radius ? inMs + step : 0;
        if (inMs < TAKE_MS) return [];
        held = true;
        outMs = 0;
        hit.reset();
        if (begun < index) { route.restart(worker); begun = index; }
        return [{ type: 'held', sound: 'tick' }];
      }
      // Si no se ve no se cuenta: en la duda no se castiga.
      if (grip) outMs = distance(grip, spot) > spot.radius + LEAVE ? outMs + step : 0;
      if (outMs >= LEAVE_MS) {
        held = false;
        inMs = 0;
        errors++;
        return [{ type: 'released', sound: 'wrong', bad: true, notice: `Se soltó. Regresa la ${NAMES[holder]} a su círculo.` }];
      }
      if (!hit.update(hands[worker], all[index], t)) return [];
      hit.reset();
      route.hit(all[index], index + 1);
      const events = [{ type: 'hit', sound: 'hit' }];
      index++;
      if (owner[index] !== owner[index - 1]) { held = false; inMs = 0; }
      if (finished()) events.push({ type: 'finished' });
      return events;
    },
    pause(t) { clock.pause(t); hit.reset(); },
    resume(t) { clock.resume(t); held = false; inMs = 0; }, // retomar la pinza no es un error
    state() {
      const { lines, legs } = route.summary();
      return {
        index, total: all.length, done: index, errors, lines, legs, targets: all, target: all[index] ?? null,
        pathMm: legs.reduce((sum, l) => sum + l.lengthMm, 0), idealMm: legs.reduce((sum, l) => sum + l.straightMm, 0),
        elapsedMs: clock.elapsed(), finished: finished(), visible: expected ? seen / expected : 1,
      };
    },
    needs: () => ['left', 'right'],
    hud: () => `Blancos ${index}/${all.length}`,
    prompt: () => (finished() || held ? '' : `Pon la pinza ${NAMES[round().holder]} en su círculo y sostenla ahí.`),
    hint() {
      if (finished()) return {};
      const { holder, spot } = round();
      return { [holder]: spot, ...(held ? { [other(holder)]: all[index] } : {}) };
    },
    draw(pen) {
      if (finished()) return;
      const { holder, spot } = round();
      pen.circle(spot, spot.radius, { fill: held ? 'rgb(0 0 0 / .15)' : 'rgb(0 0 0 / .45)', stroke: pen.hand(holder), width: held ? 5 : 9 });
      if (!held) pen.text('Sostén', spot, 26);
      if (!held && inMs) pen.circle(spot, spot.radius + 3, { stroke: pen.mark, width: 8, fraction: Math.min(1, inMs / TAKE_MS) });
      if (held) pen.target(all[index], hit.progress());
    },
  };
}
