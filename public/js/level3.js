import { createHold } from './level1.js';
import { createClock } from './clock.js';

/** Meta provisional: se ajusta con tiempos reales. */
export const LEVEL3_TARGET_MS = 45000;
export const LANE_HALF = 9;
const STEP = 2;            // separación entre los puntos del camino
const AHEAD = 8, BEHIND = 6; // puntos: hasta dónde puede saltar la punta entre cuadros
const OUT_MS = 200;
const LOST_MS = 200;
const JITTER = 1.5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Reparte puntos cada STEP unidades a lo largo de una línea quebrada. */
function lane(hand, corners) {
  const points = [corners[0]];
  let length = 0, left = STEP;
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1], b = corners[i], d = distance(a, b);
    let at = left;
    for (; at <= d; at += STEP) points.push({ x: a.x + ((b.x - a.x) * at) / d, y: a.y + ((b.y - a.y) * at) / d });
    left = at - d;
    length += d;
  }
  return { hand, points, length };
}
const curve = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const wave = (from, to, bend) => curve(60, (k) => ({ x: from + (to - from) * k, y: 75 + bend * Math.sin(k * 2 * Math.PI) }));

/** Curva, curva al revés, zigzag y círculo: de lo más suave a lo más difícil. */
export const LANES = [
  lane('left', wave(35, 145, 28)),
  lane('right', wave(165, 55, 28)),
  lane('left', [{ x: 35, y: 40 }, { x: 65, y: 110 }, { x: 95, y: 40 }, { x: 125, y: 110 }]),
  lane('right', curve(72, (k) => ({ x: 115 + 40 * Math.cos(k * 1.75 * Math.PI), y: 75 + 40 * Math.sin(k * 1.75 * Math.PI) }))),
];

/** Nivel 3: recorrer cada camino con la punta, sin salirse. */
export function createLevel3(lanes = LANES) {
  const clock = createClock(), start = createHold();
  const traces = [], slips = [];
  let index = 0, at = -1;    // punto del camino al que se llegó; -1: falta empezar
  let inside = false, outSince = null, lastSeen = 0, last = null;
  let errors = 0, pathMm = 0, idealMm = 0, frames = 0, seen = 0;
  const finished = () => index >= lanes.length;

  /** Punto del camino más cercano, sin permitir atajos. */
  function nearest(points, p) {
    let best = { d: Infinity };
    for (let i = Math.max(0, at - BEHIND); i <= Math.min(points.length - 1, at + AHEAD); i++) {
      const d = distance(points[i], p);
      if (d < best.d) best = { d, i };
    }
    return best;
  }

  return {
    update(hands, t) {
      if (finished() || clock.tick(t) === null) return [];
      const { hand, points, length } = lanes[index], p = hands[hand];
      frames++;
      if (p) seen++;
      if (at < 0) {
        if (!start.update(p, points[0], t)) return [];
        at = 0;
        inside = true;
        outSince = null;
        last = p;
        lastSeen = t;
        traces.push({ hand, points: [p] });
        return [{ type: 'start', sound: 'hit' }];
      }
      if (!p) return [];
      const blind = t - lastSeen > LOST_MS;
      lastSeen = t;
      if (distance(last, p) >= JITTER) {
        if (!blind) pathMm += distance(last, p);
        traces.at(-1).points.push(p);
        last = p;
      }
      const { d, i } = nearest(points, p);
      if (d <= LANE_HALF) {
        at = Math.max(at, i);
        inside = true;
        outSince = null;
        if (at < points.length - 1) return [];
        idealMm += length;
        index++;
        at = -1;
        start.reset();
        return [{ type: 'lane', sound: 'hit', at: points.at(-1), text: '¡Bien!' }, ...(finished() ? [{ type: 'finished' }] : [])];
      }
      if (!inside) return [];
      if (blind) { inside = false; return []; } // no se vio por dónde salió: vuelve, sin error
      outSince ??= t;
      if (t - outSince < OUT_MS) return [];
      inside = false;
      errors++;
      slips.push(points[at]);
      return [{ type: 'out', sound: 'wrong', notice: 'Te saliste del camino. Vuelve al punto que brilla.', bad: true }];
    },
    pause(t) { clock.pause(t); start.reset(); },
    resume(t) { clock.resume(t); lastSeen = 0; }, // en la pausa la pinza pudo moverse
    state: () => ({
      index, errors, pathMm, idealMm, traces, slips, lanes,
      elapsedMs: clock.elapsed(), finished: finished(), visible: frames ? seen / frames : 1,
    }),
    needs: () => (finished() ? [] : [lanes[index].hand]),
    hud: () => `Caminos ${index}/${lanes.length}`,
    prompt() {
      if (finished()) return '';
      if (at < 0) return `Pon la pinza ${lanes[index].hand === 'left' ? 'izquierda' : 'derecha'} en el inicio.`;
      return inside ? '' : 'Vuelve al punto que brilla.';
    },
    /** A dónde ir, para la demostración. */
    hint() {
      if (finished()) return {};
      const { hand, points } = lanes[index];
      return { [hand]: points[at < 0 ? 0 : Math.min(points.length - 1, inside ? at + 3 : at)] };
    },
    draw(pen) {
      if (finished()) return;
      const { hand, points } = lanes[index], reached = Math.max(0, at);
      pen.line(points, { width: 2 * LANE_HALF + 2, color: 'rgb(0 0 0 / .3)' });
      pen.line(points, { width: 2 * LANE_HALF - 2, color: 'rgb(255 255 255 / .35)' });
      if (at > 0) pen.line(points.slice(0, at + 1), { width: 2 * LANE_HALF - 2, color: pen.hand(hand, true) });
      pen.circle(points.at(-1), LANE_HALF, { stroke: pen.mark, width: 5 });
      pen.text('Meta', points.at(-1), 24);
      if (at < 0) {
        pen.circle(points[0], LANE_HALF + 1, { fill: 'rgb(0 0 0 / .45)', stroke: pen.hand(hand), width: 8 });
        if (start.progress()) pen.circle(points[0], LANE_HALF + 4, { stroke: pen.mark, width: 8, fraction: start.progress() });
        pen.text(hand === 'left' ? 'I' : 'D', points[0], 40);
      } else if (!inside) pen.circle(points[reached], LANE_HALF + 3, { stroke: pen.mark, width: 9 });
    },
  };
}
