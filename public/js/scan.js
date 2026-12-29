import { createBackground, findShafts, describeHand, createHands } from './instruments.js';

export const EMPTY_MS = 1500;
export const HAND_MS = 5000;
const CLEAR_MS = 1000;
const MIN_LENGTH = 25;
const MAX_GAP_MS = 200;

/** Dos pinzas que entran por el mismo lugar y con la misma inclinación no se distinguen. */
const same = (a, b) => Math.abs(a.angle - b.angle) < 0.3 && Math.abs(a.entry - b.entry) < 60;

/**
 * Escaneo sin tocar la pantalla: caja vacía ('empty'), pinza izquierda ('left'),
 * retirarla ('clear'), pinza derecha ('right') y listo ('done').
 */
export function createScan(width, height) {
  const background = createBackground(width, height);
  let step = 'empty', since = null, lastT = null, seenMs = 0, problem = null;
  let shafts = [], left = null, right = null;

  const find = (gray, inside) => {
    const found = findShafts(background.foreground(gray), width, height, inside);
    background.adapt(gray, found);
    return found;
  };
  function go(next) { step = next; since = null; seenMs = 0; shafts = []; }

  return {
    update(gray, t, inside) {
      const elapsed = lastT === null ? 0 : Math.min(MAX_GAP_MS, t - lastT);
      lastT = t;
      since ??= t;
      if (step === 'empty') {
        background.learn(gray);
        const progress = Math.min(1, (t - since) / EMPTY_MS);
        if (progress === 1) go('left');
        return { step, progress, problem, found: [] };
      }
      const found = find(gray, inside).filter((s) => s.length >= MIN_LENGTH);
      if (step === 'clear') {
        if (found.length) since = t;
        else if (t - since >= CLEAR_MS) go('right');
      } else if (step !== 'done' && found.length === 1) {
        shafts.push(found[0]);
        seenMs += elapsed;
        problem = null;
        if (seenMs >= HAND_MS) {
          const hand = describeHand(shafts);
          if (step === 'left') { left = hand; go('clear'); }
          else if (same(left, hand)) { problem = 'same'; go('clear'); }
          else { right = hand; go('done'); }
        }
      }
      return { step, progress: seenMs / HAND_MS, problem, found };
    },
    result: () => ({ hands: createHands({ left, right }), find }),
  };
}
