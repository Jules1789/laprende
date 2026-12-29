export const HIT_RADIUS_MM = 10;
const HOLD_MS = 300;
const SHAKE_MS = 100; // salirse menos que esto es temblor de la imagen
const LOST_MS = 200;
const MIN_GAP_MM = 40;
const CLEAR_MM = 25;
const AREA = { minX: 20, maxX: 180, minY: 20, maxY: 130 };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const other = (hand) => (hand === 'left' ? 'right' : 'left');

/** Con `shuffled` la mano ya no se alterna, pero nunca toca más de dos veces seguidas. */
export function makeTargets(random = Math.random, { count = 10, radius = HIT_RADIUS_MM, shuffled = false } = {}) {
  const targets = [], last = { left: null, right: null };
  for (let i = 0; i < count; i++) {
    let hand = i % 2 ? 'right' : 'left';
    if (shuffled) {
      hand = random() < 0.5 ? 'left' : 'right';
      if (i > 1 && targets[i - 1].hand === hand && targets[i - 2].hand === hand) hand = other(hand);
    }
    const previous = targets[i - 1], resting = last[other(hand)];
    // Lejos del anterior, y nunca debajo de la otra pinza, que se quedó en su último blanco.
    const fits = (q) => (!previous || distance(q, previous) >= MIN_GAP_MM) && (!resting || distance(q, resting) >= CLEAR_MM);
    let p;
    for (let tries = 0; tries < 50; tries++) {
      p = {
        x: AREA.minX + random() * (AREA.maxX - AREA.minX),
        y: AREA.minY + random() * (AREA.maxY - AREA.minY),
      };
      if (fits(p)) break;
      p = null;
    }
    // Sin suerte al azar: alguna esquina siempre queda lejos de las dos.
    p ??= [AREA.minX, AREA.maxX].flatMap((x) => [AREA.minY, AREA.maxY].map((y) => ({ x, y }))).find(fits);
    targets.push(last[hand] = { ...p, hand, radius });
  }
  return targets;
}

/** Mide cuánto lleva una punta sobre el blanco, tolerando parpadeos. */
export function createHold(holdMs = HOLD_MS) {
  let since = null, lastSeen = 0, outSince = null, done = false;
  const reset = () => { since = outSince = null; done = false; };
  return {
    reset,
    progress: () => (since === null ? 0 : Math.min(1, (lastSeen - since) / holdMs)),
    /** true una sola vez por entrada, al cumplirse la permanencia. */
    update(point, target, t) {
      if (!point) {
        if (!done && t - lastSeen > LOST_MS) reset();
        return false;
      }
      if (distance(point, target) > (target.radius ?? HIT_RADIUS_MM)) {
        outSince ??= t;
        if (t - outSince >= SHAKE_MS) reset();
        return false;
      }
      outSince = null;
      since ??= t;
      lastSeen = t;
      if (done || t - since < holdMs) return false;
      done = true;
      return true;
    },
  };
}

export function createLevel1(targets, { holdMs = HOLD_MS } = {}) {
  let index = 0, errors = 0, idealMm = 0;
  let startedAt = null, lastT = 0, pausedAt = null, pausedMs = 0;
  const expected = { left: 0, right: 0 }, seen = { left: 0, right: 0 };
  const from = { left: null, right: null };
  const lastSeen = { left: 0, right: 0 };
  const hit = createHold(holdMs), wrong = createHold(holdMs);
  const finished = () => index >= targets.length;
  const ratio = (hand) => (expected[hand] ? seen[hand] / expected[hand] : 1);

  /** Lo que no se vio no suma recorrido real, así que tampoco suma ideal. */
  function anchor(hand, point, t) {
    if (!point) return;
    if (!from[hand] || t - lastSeen[hand] > LOST_MS) from[hand] = point;
    lastSeen[hand] = t;
  }

  return {
    update(hands, t) {
      if (finished() || pausedAt !== null) return [];
      startedAt ??= t;
      lastT = t;
      anchor('left', hands.left, t);
      anchor('right', hands.right, t);

      const target = targets[index];
      expected[target.hand]++;
      if (hands[target.hand]) seen[target.hand]++;
      if (wrong.update(hands[other(target.hand)], target, t)) {
        errors++;
        return ['wrong-hand'];
      }
      if (!hit.update(hands[target.hand], target, t)) return [];
      idealMm += distance(from[target.hand], target);
      from[target.hand] = target;
      index++;
      hit.reset();
      wrong.reset();
      return finished() ? ['hit', 'finished'] : ['hit'];
    },
    pause(t) {
      if (pausedAt !== null || finished()) return;
      pausedAt = t;
      hit.reset();
      wrong.reset();
    },
    resume(t) {
      if (pausedAt === null) return;
      if (startedAt !== null) pausedMs += t - pausedAt;
      pausedAt = null;
    },
    state: () => ({
      index,
      current: targets[index] ?? null,
      errors,
      elapsedMs: startedAt === null ? 0 : Math.max(0, lastT - startedAt - pausedMs),
      idealMm,
      finished: finished(),
      hold: hit.progress(),
      /** Proporción de cuadros en que se vio la pinza a la que le tocaba. */
      activeVisible: (seen.left + seen.right) / Math.max(1, expected.left + expected.right),
      visibleBy: { left: ratio('left'), right: ratio('right') },
    }),
  };
}
