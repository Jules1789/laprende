import { createOdometer } from './odometer.js';

const LOST_MS = 200;
const STUCK_MM = 5;
const STUCK_MS = 2000;
const HANDS = ['left', 'right'];

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Acumula recorrido, pausas y visibilidad de ambas pinzas, en mm. */
export function createMotion() {
  const track = {
    left: { path: createOdometer(), seen: 0, lastSeen: null },
    right: { path: createOdometer(), seen: 0, lastSeen: null },
  };
  let frames = 0, pauses = 0;
  let still = null; // { since, lastSeen, anchors, counted }

  function addPath(hand, point, t) {
    if (!point) return;
    const h = track[hand];
    h.seen++;
    if (h.lastSeen !== null && t - h.lastSeen > LOST_MS) h.path.jump(point);
    else h.path.add(point);
    h.lastSeen = t;
  }

  function checkStuck(hands, t) {
    if (!hands.left && !hands.right) return;
    const moved = still && HANDS.some((k) =>
      hands[k] && still.anchors[k] && distance(hands[k], still.anchors[k]) >= STUCK_MM);
    if (!still || moved || t - still.lastSeen > LOST_MS) {
      still = { since: t, anchors: {}, counted: false };
    }
    still.lastSeen = t;
    for (const k of HANDS) still.anchors[k] ??= hands[k];
    if (!still.counted && t - still.since >= STUCK_MS) { still.counted = true; pauses++; }
  }

  return {
    add(hands, t) {
      frames++;
      for (const k of HANDS) addPath(k, hands[k], t);
      checkStuck(hands, t);
    },
    summary() {
      const ratio = (k) => (frames ? track[k].seen / frames : 0);
      return {
        pathMm: { left: track.left.path.length(), right: track.right.path.length() },
        pauses,
        visibleRatio: { left: ratio('left'), right: ratio('right') },
      };
    },
  };
}
