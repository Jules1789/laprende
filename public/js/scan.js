import { createBackground, findShafts, describeHand, createHands } from './instruments.js';

export const EMPTY_MS = 1500;
export const HAND_MS = 5000;
const CLEAR_MS = 1000;
const MIN_LENGTH = 20;
const MAX_GAP_MS = 200;

/** Con la misma inclinación es la misma pinza, o una que después se confundiría con ella. */
const same = (a, b) => Math.abs(a.angle - b.angle) < 0.2;

/** Descarta reflejos y bordes: algo mucho más corto que la pinza no es otra pinza. */
function relevant(shafts) {
  const longest = Math.max(0, ...shafts.map((s) => s.length));
  return shafts.filter((s) => s.length >= Math.max(MIN_LENGTH, longest / 2));
}

/**
 * Escaneo sin tocar la pantalla: caja vacía ('empty'), pinza izquierda ('left'),
 * retirarla ('clear'), pinza derecha ('right') y listo ('done').
 */
export function createScan(width, height) {
  const background = createBackground(width, height);
  let step = 'empty', since = null, lastT = null, seenMs = 0, problem = null;
  let shafts = [], left = null, right = null;

  const find = (gray, area, ignore = null) => {
    const found = findShafts(background.foreground(gray, ignore), width, height, area);
    background.adapt(gray, found);
    return found;
  };
  function go(next) { step = next; since = null; seenMs = 0; shafts = []; }

  return {
    update(gray, t, area) {
      const elapsed = lastT === null ? 0 : Math.min(MAX_GAP_MS, t - lastT);
      lastT = t;
      since ??= t;
      if (step === 'empty') {
        background.learn(gray);
        const progress = Math.min(1, (t - since) / EMPTY_MS);
        if (progress === 1) go('left');
        return { step, progress, problem, found: [] };
      }
      const found = relevant(find(gray, area));
      if (step === 'clear') {
        if (found.length) since = t;
        else if (t - since >= CLEAR_MS) go('right');
      } else if (step !== 'done' && found.length === 1) {
        problem = step === 'right' && same(left, found[0]) ? 'same' : null;
        if (!problem) {
          shafts.push(found[0]);
          seenMs += elapsed;
        }
        if (seenMs >= HAND_MS) {
          const hand = describeHand(shafts);
          if (step === 'left') { left = hand; go('clear'); }
          else { right = hand; go('done'); }
        }
      }
      return { step, progress: seenMs / HAND_MS, problem, found };
    },
    result: () => ({ hands: createHands({ left, right }), find }),
  };
}
