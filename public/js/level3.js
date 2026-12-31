import { createHold } from './level1.js';
import { createClock } from './clock.js';
import { LANES } from './lanes.js';
import { createOdometer } from './odometer.js';

/** Meta provisional: se ajusta con tiempos reales. */
export const LEVEL3_TARGET_MS = 45000;
export const LANE_HALF = 9;
const AHEAD = 8, BEHIND = 6; // puntos: hasta dónde puede saltar la punta entre cuadros
const ARRIVED = 3;           // a esta distancia del final ya llegó
const OUT_MS = 200;
const LOST_MS = 200;
const JITTER = 1.5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Nivel 3: recorrer cada camino con la punta, sin salirse. */
export function createLevel3(lanes = LANES, { half = LANE_HALF } = {}) {
  const clock = createClock(), start = createHold();
  const traces = [], slips = [], path = createOdometer();
  let index = 0, at = -1;    // punto del camino al que se llegó; -1: falta empezar
  let inside = false, outSince = null, lastSeen = 0, last = null;
  let errors = 0, idealMm = 0, frames = 0, seen = 0;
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
        path.jump(p);
        traces.push({ hand, points: [p] });
        return [{ type: 'start', sound: 'hit' }];
      }
      if (!p) return [];
      const blind = t - lastSeen > LOST_MS;
      lastSeen = t;
      if (blind) path.jump(p);
      else path.add(p);
      if (distance(last, p) >= JITTER) {
        traces.at(-1).points.push(p);
        last = p;
      }
      const { d, i } = nearest(points, p);
      if (d <= half) {
        at = Math.max(at, i);
        inside = true;
        outSince = null;
        const left = points.length - 1 - at;
        if (left && (left > BEHIND || distance(p, points.at(-1)) > ARRIVED)) return [];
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
      index, total: lanes.length, errors, pathMm: path.length(), idealMm, traces, slips, lanes,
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
      pen.line(points, { width: 2 * half + 2, color: 'rgb(0 0 0 / .3)' });
      pen.line(points, { width: 2 * half - 2, color: 'rgb(255 255 255 / .35)' });
      if (at > 0) pen.line(points.slice(0, at + 1), { width: 2 * half - 2, color: pen.hand(hand, true) });
      pen.circle(points.at(-1), half, { stroke: pen.mark, width: 5 });
      pen.text('Meta', points.at(-1), 24);
      if (at < 0) {
        pen.circle(points[0], half + 1, { fill: 'rgb(0 0 0 / .45)', stroke: pen.hand(hand), width: 8 });
        if (start.progress()) pen.circle(points[0], half + 4, { stroke: pen.mark, width: 8, fraction: start.progress() });
        pen.text(hand === 'left' ? 'I' : 'D', points[0], 40);
      } else if (!inside) pen.circle(points[reached], half + 3, { stroke: pen.mark, width: 9 });
    },
  };
}
