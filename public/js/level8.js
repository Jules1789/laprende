import { createClock } from './clock.js';
import { createLinger } from './linger.js';
import { createTrail } from './trail.js';

const GRAB = 10, DROP = 8;                      // qué tan cerca se toma y se entrega
const TAKE_MS = 500, FAULT_MS = 200, PLACE_MS = 300, LOST_MS = 200;
const SLIDE_MS = 150;                           // lo que tarda la carga en resbalar
const HANDS = ['left', 'right'];

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const degrees = ({ left, right }) => (Math.atan2(right.y - left.y, right.x - left.x) * 180) / Math.PI;

/** Cada viaje: de dónde se toma la barra y hasta dónde se lleva. */
export function makeTrips(random = Math.random, { trips = 4, tilt = 20, varied = false } = {}) {
  const all = [], pick = (min, max) => min + (max - min) * random();
  const bar = ({ x, y }, length, angle) => {
    const dx = (length / 2) * Math.cos(angle), dy = (length / 2) * Math.sin(angle);
    return { left: { x: x - dx, y: y - dy }, right: { x: x + dx, y: y + dy } };
  };
  while (all.length < trips) {
    const length = varied ? [50, 70, 90][Math.floor(random() * 3)] : 70, last = all.at(-1);
    const center = () => ({ x: pick(20 + length / 2, 180 - length / 2), y: pick(32, 118) });
    const a = center(), b = center(), away = distance(a, b);
    if (away < 50 || away > 65) continue;
    const from = bar(a, length, 0), to = bar(b, length, (pick(-tilt, tilt) / 3) * (Math.PI / 180));
    if (last && HANDS.some((h) => distance(from[h], last.to[h]) < 2 * GRAB)) continue;
    all.push({ length, from, to });
  }
  return all;
}

/** La camilla: las dos puntas llevan una barra nivelada, sin juntarse ni separarse. */
export function createLevel8(trips, { tilt = 20, slack = 14 } = {}) {
  const clock = createClock(), trail = createTrail();
  const take = createLinger(TAKE_MS), tipped = createLinger(FAULT_MS), stretched = createLinger(FAULT_MS), placed = createLinger(PLACE_MS);
  let index = 0, bar = trips[0].from, good = bar, held = false, load = 0, lastBoth = 0, begun = {};
  let errors = 0, idealMm = 0, frames = 0, seen = 0;
  const finished = () => index >= trips.length;
  const level = (hands) => Math.abs(degrees(hands)) <= tilt;
  const gap = ({ left, right }) => distance(left, right) - trips[index].length;
  const fits = (hands) => level(hands) && Math.abs(gap(hands)) <= slack;

  /** La barra se queda en su última posición válida. */
  function release() {
    held = false;
    bar = good;
    load = 0;
    for (const l of [take, tipped, stretched, placed]) l.reset();
  }
  function fail(type, notice) {
    trail.fault(between(bar.left, bar.right, 0.5));
    errors++;
    release();
    return [{ type, sound: 'wrong', bad: true, notice }];
  }

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      frames += 2;
      seen += Boolean(hands.left) + Boolean(hands.right);
      trail.add(hands, t);
      for (const h of HANDS) begun[h] ??= hands[h];
      if (!hands.left || !hands.right) return []; // sin ver las dos, la barra espera
      const blind = t - lastBoth > LOST_MS, { from, to } = trips[index];
      const now = { left: hands.left, right: hands.right };
      lastBoth = t;
      if (!held) {
        if (!take.update(HANDS.every((h) => distance(now[h], bar[h]) <= GRAB) && fits(now), step)) return [];
        held = true;
        bar = good = now;
        return [{ type: 'held', sound: 'tick' }];
      }
      if (blind && !fits(now)) { release(); return []; } // no se vio qué pasó: se retoma, sin error
      bar = now;
      if (fits(now)) good = now;
      load += (Math.max(-1, Math.min(1, degrees(now) / tilt)) - load) * Math.min(1, step / SLIDE_MS);
      if (tipped.update(!level(now), step)) return fail('spilled', 'Se cayó la carga. Toma otra vez la barra y mantenla nivelada.');
      if (stretched.update(Math.abs(gap(now)) > slack, step)) {
        return fail('released', `Se soltó: ${gap(now) > 0 ? 'separaste' : 'juntaste'} de más las puntas. Toma otra vez la barra.`);
      }
      if (!placed.update(HANDS.every((h) => distance(now[h], to[h]) <= DROP), step)) return [];
      for (const h of HANDS) idealMm += distance(begun[h], from[h]) + distance(from[h], to[h]);
      const events = [{ type: 'trip', sound: 'hit', at: between(to.left, to.right, 0.5), text: '¡Bien!' }];
      index++;
      if (finished()) return [...events, { type: 'finished' }];
      good = trips[index].from;
      release();
      begun = {};
      trail.next();
      return events;
    },
    pause(t) { clock.pause(t); },
    resume(t) { clock.resume(t); if (held) release(); }, // retomarla no es un error
    state() {
      const shown = trail.featured(), { from, to } = trips[shown];
      return {
        index, total: trips.length, errors, pathMm: trail.pathMm(), idealMm, held, bar, load,
        lanes: [from, to].map(({ left, right }) => ({ points: [left, right] })), ...trail.stages()[shown],
        elapsedMs: clock.elapsed(), finished: finished(), visible: frames ? seen / frames : 1,
      };
    },
    needs: () => HANDS,
    hud: () => `Viajes ${index}/${trips.length}`,
    prompt: () => (finished() || held ? '' : 'Pon cada punta en su extremo de la barra.'),
    hint() {
      if (finished()) return {};
      if (!held) return bar;
      // De a poco y sobre la línea recta, para que los dos extremos lleguen parejos.
      const { to } = trips[index], left = Math.max(...HANDS.map((h) => distance(bar[h], to[h])));
      const k = Math.min(1, 10 / (left || 1));
      return { left: between(bar.left, to.left, k), right: between(bar.right, to.right, k) };
    },
    draw(pen) {
      if (finished()) return;
      const { to } = trips[index];
      pen.line([to.left, to.right], { width: 11, color: 'rgb(0 0 0 / .3)' });
      pen.line([to.left, to.right], { width: 7, color: `${pen.mark}b3` });
      for (const h of HANDS) pen.circle(to[h], DROP, { stroke: pen.mark, width: 5 });
      pen.line([bar.left, bar.right], { width: 7, color: '#1c1730' });
      pen.line([bar.left, bar.right], { width: 4.5, color: '#eceef4' });
      const middle = between(bar.left, bar.right, 0.5);
      pen.circle(between(middle, load > 0 ? bar.right : bar.left, 0.9 * Math.abs(load)), 6, { fill: '#f2b134', stroke: '#1c1730', width: 5 });
      if (held) return;
      for (const h of HANDS) {
        pen.circle(bar[h], GRAB, { fill: 'rgb(0 0 0 / .45)', stroke: pen.hand(h), width: 8 });
        if (take.progress()) pen.circle(bar[h], GRAB + 3, { stroke: pen.mark, width: 8, fraction: take.progress() });
        pen.text(h === 'left' ? 'I' : 'D', bar[h], 38);
      }
    },
  };
}
