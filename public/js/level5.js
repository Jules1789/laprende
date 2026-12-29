import { createClock } from './clock.js';
import { createRoute } from './route.js';

const LEAVE = 3;                       // margen para no marcar un temblor en la orilla
const SETTLE_MS = 300, LEAVE_MS = 250; // ya colocada; ya se fue
const HANDS = ['left', 'right'];
const NAMES = { left: 'izquierda', right: 'derecha' };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Pares de círculos, uno por lado para que las pinzas no se crucen. */
export function makePairs(random = Math.random, { count = 8, radius = 13, mirrored = true } = {}) {
  const pairs = [];
  while (pairs.length < count) {
    const last = pairs.at(-1);
    let pair;
    for (let tries = 0; tries < 200; tries++) {
      const left = { x: 25 + 55 * random(), y: 25 + 100 * random(), hand: 'left', radius };
      const right = { x: mirrored ? 200 - left.x : 120 + 55 * random(), y: mirrored ? left.y : 25 + 100 * random(), hand: 'right', radius };
      pair = { left, right };
      if (!last || HANDS.every((h) => distance(pair[h], last[h]) >= 30)) break;
    }
    pairs.push(pair);
  }
  return pairs;
}

/** Dos a la vez: las dos puntas en su círculo, al mismo tiempo. */
export function createLevel5(pairs, { holdMs = 500 } = {}) {
  const clock = createClock(), route = createRoute();
  const all = pairs.flatMap(({ left, right }, i) => [{ ...left, number: i + 1 }, { ...right, number: i + 1 }]);
  const fresh = () => ({ in: false, inMs: 0, outMs: 0 });
  let on = { left: fresh(), right: fresh() }, both = 0, index = 0, errors = 0, expected = 0, seen = 0;
  const finished = () => index >= pairs.length;
  const clear = () => { on = { left: fresh(), right: fresh() }; both = 0; };

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      route.add(hands, t);
      expected += 2;
      seen += Boolean(hands.left) + Boolean(hands.right);
      const events = [];
      for (const hand of HANDS) {
        const p = hands[hand], state = on[hand], target = pairs[index][hand];
        if (!p) continue; // si no se ve no se cuenta: en la duda no se castiga
        if (distance(p, target) <= target.radius + (state.in ? LEAVE : 0)) {
          if (!state.in && hands[hand === 'left' ? 'right' : 'left']) events.push({ type: 'in', sound: 'tick' });
          state.in = true;
          state.inMs += step;
          state.outMs = 0;
        } else if (state.in && (state.outMs += step) >= LEAVE_MS) {
          const settled = state.inMs >= SETTLE_MS;
          on[hand] = fresh();
          both = 0;
          if (!settled) continue; // solo iba de paso
          errors++;
          events.push({ type: 'released', sound: 'wrong', bad: true, notice: `Se salió la ${NAMES[hand]}. Regrésala y espera a la otra.` });
        }
      }
      if (on.left.in && on.right.in && hands.left && hands.right) both += step;
      if (both < holdMs) return events;
      for (const hand of HANDS) route.hit(pairs[index][hand], index + 1);
      index++;
      clear();
      events.push({ type: 'hit', sound: 'hit' });
      if (finished()) events.push({ type: 'finished' });
      return events;
    },
    pause(t) { clock.pause(t); },
    resume(t) { clock.resume(t); clear(); },
    state() {
      const { lines, legs } = route.summary();
      return {
        index, total: pairs.length, errors, lines, legs, targets: all, done: 2 * index, pair: pairs[index] ?? null,
        pathMm: legs.reduce((sum, l) => sum + l.lengthMm, 0), idealMm: legs.reduce((sum, l) => sum + l.straightMm, 0),
        elapsedMs: clock.elapsed(), finished: finished(), visible: expected ? seen / expected : 1,
      };
    },
    needs: () => HANDS,
    hud: () => `Pares ${index}/${pairs.length}`,
    prompt: () => (index || finished() || (on.left.in && on.right.in) ? '' : 'Pon cada pinza en su círculo, las dos a la vez.'),
    hint: () => (finished() ? {} : { left: pairs[index].left, right: pairs[index].right }),
    draw(pen) {
      if (finished()) return;
      for (const hand of HANDS) pen.target(pairs[index][hand], on[hand].in ? Math.max(0.02, both / holdMs) : 0);
    },
  };
}
