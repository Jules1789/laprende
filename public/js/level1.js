export const HIT_RADIUS_MM = 10;
const HOLD_MS = 300;
const LOST_MS = 200;
const MIN_GAP_MM = 40;
const AREA = { minX: 20, maxX: 180, minY: 20, maxY: 130 };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const other = (hand) => (hand === 'left' ? 'right' : 'left');

export function makeTargets(random = Math.random, count = 10) {
  const targets = [];
  for (let i = 0; i < count; i++) {
    const previous = targets[i - 1];
    let p;
    for (let tries = 0; tries < 50; tries++) {
      p = {
        x: AREA.minX + random() * (AREA.maxX - AREA.minX),
        y: AREA.minY + random() * (AREA.maxY - AREA.minY),
      };
      if (!previous || distance(p, previous) >= MIN_GAP_MM) break;
      p = null;
    }
    // Sin suerte al azar: la esquina opuesta siempre queda lejos.
    p ??= {
      x: previous.x < 100 ? AREA.maxX : AREA.minX,
      y: previous.y < 75 ? AREA.maxY : AREA.minY,
    };
    targets.push({ ...p, hand: i % 2 ? 'right' : 'left' });
  }
  return targets;
}

/** Mide cuánto lleva una punta sobre el blanco, tolerando parpadeos. */
export function createHold() {
  let since = null, lastSeen = 0, done = false;
  const reset = () => { since = null; done = false; };
  return {
    reset,
    progress: () => (since === null ? 0 : Math.min(1, (lastSeen - since) / HOLD_MS)),
    /** true una sola vez por entrada, al cumplirse la permanencia. */
    update(point, target, t) {
      if (!point) {
        if (!done && t - lastSeen > LOST_MS) reset();
        return false;
      }
      if (distance(point, target) > HIT_RADIUS_MM) { reset(); return false; }
      since ??= t;
      lastSeen = t;
      if (done || t - since < HOLD_MS) return false;
      done = true;
      return true;
    },
  };
}

export function createLevel1(targets) {
  let index = 0, errors = 0, idealMm = 0;
  let startedAt = null, lastT = 0, pausedAt = null, pausedMs = 0;
  const expected = { left: 0, right: 0 }, seen = { left: 0, right: 0 };
  const from = { left: null, right: null };
  const lastSeen = { left: 0, right: 0 };
  const hit = createHold(), wrong = createHold();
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
