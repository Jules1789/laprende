import { createRingFinder, createRingTracker, sampleRing } from './rings.js';
import { createLevel2, circleNear, CIRCLES } from './level2.js';
import { SHEET } from './calibration.js';

const READY_MS = 1000;
const RINGS = CIRCLES.left.length;

/** Un aro de 1 píxel más por lado: su orilla borrosa ya no tiene color, pero tampoco es pinza. */
function grow(mask, width, out) {
  out.fill(0);
  for (let i = width + 1; i < mask.length - width - 1; i++) {
    if (!mask[i]) continue;
    for (let row = i - width; row <= i + width; row += width) out[row - 1] = out[row] = out[row + 1] = 1;
  }
  return out;
}

/** Une la cámara con las reglas del nivel 2: color del aro, acomodo y juego. */
export function createTransfer() {
  let finder = null, tracker = null, level = null;
  let since = null, observed = [], cover = null, settings = {};

  const onSheet = (p) => p.x > 0 && p.y > 0 && p.x < SHEET.width && p.y < SHEET.height;

  /** Los seis aros si cada uno está en su círculo de la izquierda y no hay otro en la hoja. */
  function placed(image, area) {
    const seen = finder.find(image, area).filter(onSheet), used = new Map();
    const largest = Math.max(0, ...seen.map((r) => r.pixels));
    const found = seen.filter((r) => r.pixels > 0.3 * largest); // lo muy chico es un reflejo
    for (const ring of found) {
      const circle = circleNear(ring, settings.radius);
      if (circle?.side === 'left' && !used.has(circle)) used.set(circle, ring);
    }
    return { count: used.size, all: used.size === RINGS && found.length === RINGS ? [...used.values()] : null };
  }

  return {
    /** Medidas del nivel: { radius, trips, paceMs }. */
    configure(next) { settings = next; since = null; },
    known: () => Boolean(finder),
    /** Aprende el color del aro tocado. Devuelve false si ahí no hay color. */
    tap(image, point) {
      const profile = sampleRing(image, point);
      if (!profile) return false;
      finder = createRingFinder(profile);
      since = null;
      return true;
    },
    place(image, area, t) {
      const { count, all } = placed(image, area);
      if (all) since ??= t;
      else since = null;
      return { placed: count, ready: since !== null && t - since >= READY_MS };
    },
    begin(image, area) {
      since = null;
      const { all } = placed(image, area);
      if (!all) return false;
      tracker = createRingTracker(finder, all);
      level = createLevel2({ ...settings, ringRadius: tracker.radius });
      return true;
    },
    end() { tracker = level = null; },
    /** Busca los aros en el cuadro. Devuelve lo que tapan, para no confundirlo con una pinza. */
    look(image, area) {
      if (!finder) return null;
      if (cover?.length !== image.width * image.height) cover = new Uint8Array(image.width * image.height);
      if (tracker) observed = tracker.update(image, area);
      return grow(tracker ? tracker.mask() : finder.see(image), image.width, cover);
    },
    update: (hands, t) => level.update({ rings: observed, hands }, t),
    pause: (t) => level.pause(t),
    resume: (t) => level.resume(t),
    state: () => level.state(),
  };
}

const NAMES = { left: 'izquierda', right: 'derecha' };

/** Qué pasó y qué sigue, en una frase. */
export function transferNotice({ type }, giver) {
  const from = NAMES[giver], to = NAMES[giver === 'left' ? 'right' : 'left'];
  return {
    dropped: `Se cayó el aro. Recógelo con la ${from} y sigue.`,
    'no-pass': 'El aro no pasó de una pinza a la otra. Regrésalo a su círculo.',
    'wrong-hand': `Pinza equivocada: lo toma la ${from}. Regrésalo a su círculo.`,
    misplaced: `Quedó fuera del círculo. Acomódalo con la ${to}.`,
    lost: 'No veo un aro. Sigue con los demás.',
    found: 'Ya veo el aro que faltaba.',
    turn: `Ahora de regreso: toma la ${from} y recibe la ${to}.`,
  }[type] ?? '';
}
