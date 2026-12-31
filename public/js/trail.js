import { createOdometer } from './odometer.js';

const LOST_MS = 200, JITTER = 1.5;

/** Por dónde pasaron las dos puntas y dónde fallaron, separado por etapas para el mapa. */
export function createTrail() {
  const hand = () => ({ path: createOdometer(), last: null, lastSeen: 0, open: false });
  const tracks = { left: hand(), right: hand() };
  const stages = [{ traces: [], slips: [] }];

  return {
    add(hands, t) {
      for (const k of ['left', 'right']) {
        const p = hands[k], h = tracks[k], { traces } = stages.at(-1);
        if (!p) continue;
        const blind = !h.last || t - h.lastSeen > LOST_MS;
        if (blind) h.path.jump(p);
        else h.path.add(p);
        h.lastSeen = t;
        if (blind || !h.open) {
          traces.push({ hand: k, points: [p] });
          h.open = true;
        } else if (Math.hypot(p.x - h.last.x, p.y - h.last.y) >= JITTER) traces.findLast((r) => r.hand === k).points.push(p);
        else continue;
        h.last = p;
      }
    },
    /** Empieza otra etapa. */
    next() {
      stages.push({ traces: [], slips: [] });
      tracks.left.open = tracks.right.open = false;
    },
    fault(point) { stages.at(-1).slips.push(point); },
    stages: () => stages,
    /** La etapa que conviene mostrar: la de más fallas; si empatan, la última recorrida. */
    featured: () => stages.reduce((best, s, i) => {
      const more = s.slips.length - stages[best].slips.length;
      return more > 0 || (more === 0 && s.traces.length) ? i : best;
    }, 0),
    pathMm: () => tracks.left.path.length() + tracks.right.path.length(),
  };
}
