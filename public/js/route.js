import { createOdometer } from './odometer.js';

const JITTER_MM = 1.5;
const LOST_MS = 200;
/** Margen de recorrido: hasta 1.5 veces la línea recta se considera directo. */
export const PATH_ALLOWANCE = 1.5;
const MIN_EXCESS_MM = 30;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Distancia de un punto al tramo recto entre dos puntos. */
function offLine(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
  const k = d2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / d2)) : 0;
  return distance(p, { x: a.x + k * dx, y: a.y + k * dy });
}

/** Guarda por dónde pasó cada pinza, solo mientras dura el intento. */
export function createRoute() {
  const hand = () => ({ lines: [], leg: [], length: createOdometer(), last: null, lastSeen: 0 });
  const tracks = { left: hand(), right: hand() };
  const legs = [];

  return {
    add(hands, t) {
      for (const k of ['left', 'right']) {
        const p = hands[k], h = tracks[k];
        if (!p) continue;
        if (!h.last || t - h.lastSeen > LOST_MS) {
          // Lo que no se vio no se inventa: empieza otra línea y otro tramo.
          h.lines.push([p]);
          h.leg = [p];
          h.length.restart(p);
          h.last = p;
        } else if (distance(h.last, p) >= JITTER_MM) {
          h.lines.at(-1).push(p);
          h.leg.push(p);
          h.last = p;
        }
        h.length.add(p);
        h.lastSeen = t;
      }
    },
    /** El tramo empieza donde está ahora la pinza: lo anterior no era camino al blanco. */
    restart(hand) {
      const h = tracks[hand];
      h.leg = h.last ? [h.last] : [];
      if (h.last) h.length.restart(h.last);
    },
    /** Cierra el tramo de la pinza que acertó el blanco. */
    hit(target, number) {
      const h = tracks[target.hand];
      if (!h.leg.length) return;
      const from = h.leg[0];
      legs.push({
        hand: target.hand, number, from, to: { x: target.x, y: target.y },
        points: h.leg, lengthMm: h.length.length(), straightMm: distance(from, target),
      });
      h.leg = [h.last];
      h.length.restart(h.last);
    },
    summary: () => ({ lines: { left: tracks.left.lines, right: tracks.right.lines }, legs }),
  };
}

const excess = (leg) => leg.lengthMm - leg.straightMm;
const isDetour = (leg) => excess(leg) >= MIN_EXCESS_MM && leg.lengthMm > PATH_ALLOWANCE * leg.straightMm;

/** Recorrido de los rodeos que pasa del margen, en mm. */
export const detourExcess = (legs) => legs.filter(isDetour)
  .reduce((sum, leg) => sum + leg.lengthMm - PATH_ALLOWANCE * leg.straightMm, 0);

/** El tramo con más recorrido de sobra, o null si ninguno fue un rodeo claro. */
export function findDetour(legs) {
  const worst = legs.filter(isDetour)
    .reduce((a, b) => (a && excess(a) >= excess(b) ? a : b), null);
  if (!worst) return null;
  const off = (p) => offLine(p, worst.from, worst.to);
  return { ...worst, farthest: worst.points.reduce((a, b) => (off(b) > off(a) ? b : a)) };
}
