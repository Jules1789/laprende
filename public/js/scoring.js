import { PATH_ALLOWANCE } from './route.js';

/** Meta provisional: se ajusta con tiempos reales de residentes e internos. */
export const LEVEL1_TARGET_MS = 30000;
const PENALTY = 20;
export const LEVEL1_WEIGHTS = { economy: 0.5, errors: 0.3, pauses: 0.2 };
/** Del nivel 2 en adelante lo que se entrena es no fallar: cada error quita 8 puntos. */
export const PRECISION_WEIGHTS = { economy: 0.3, errors: 0.5, pauses: 0.2 };

const clamp = (n) => Math.min(100, Math.max(0, n));
// Hacia abajo, para que 100 signifique perfecto; el margen absorbe decimales binarios.
const whole = (n) => Math.floor(n + 1e-9);

/** 20 % velocidad + 80 % calidad: importa más hacerlo bien que rápido. */
export function score({ finished, elapsedMs, targetMs, pathMm, idealMm, detourMm = 0, errors, pauses, weights = LEVEL1_WEIGHTS }) {
  const speed = clamp(100 - ((elapsedMs - targetMs) / (2 * targetMs)) * 100);
  const allowed = PATH_ALLOWANCE * idealMm;
  // El margen perdona imprecisiones; un rodeo claro cuenta aunque el resto haya sido directo.
  const economy = pathMm > 0 ? clamp((100 * allowed) / Math.max(pathMm, allowed + detourMm)) : 0;
  const errorScore = clamp(100 - PENALTY * errors);
  const pauseScore = clamp(100 - PENALTY * pauses);
  const quality = weights.economy * economy + weights.errors * errorScore + weights.pauses * pauseScore;
  const percent = whole(0.2 * speed + 0.8 * quality);
  return {
    percent,
    stars: finished ? starsFor(percent) : 0,
    speed: whole(speed),
    quality: whole(quality),
    parts: { economy: whole(economy), errors: errorScore, pauses: pauseScore },
  };
}

function starsFor(percent) {
  if (percent >= 100) return 3;
  if (percent >= 70) return 2;
  return percent >= 50 ? 1 : 0;
}
