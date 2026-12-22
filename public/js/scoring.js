/** Meta provisional: se ajusta con tiempos reales de residentes e internos. */
export const LEVEL1_TARGET_MS = 30000;
const PATH_ALLOWANCE = 150; // hasta 1.5 veces el recorrido ideal vale 100
const PENALTY = 20;

const clamp = (n) => Math.min(100, Math.max(0, n));

/** 20 % velocidad + 80 % calidad: importa más hacerlo bien que rápido. */
export function score({ finished, elapsedMs, targetMs, pathMm, idealMm, errors, pauses }) {
  const speed = clamp(100 - ((elapsedMs - targetMs) / (2 * targetMs)) * 100);
  const economy = pathMm > 0 ? clamp((PATH_ALLOWANCE * idealMm) / pathMm) : 0;
  const errorScore = clamp(100 - PENALTY * errors);
  const pauseScore = clamp(100 - PENALTY * pauses);
  const quality = 0.5 * economy + 0.3 * errorScore + 0.2 * pauseScore;
  // Hacia abajo, para que 100 % signifique perfecto; el margen absorbe decimales binarios.
  const percent = Math.floor(0.2 * speed + 0.8 * quality + 1e-9);
  return {
    percent,
    stars: finished ? starsFor(percent) : 0,
    speed: Math.round(speed),
    quality: Math.round(quality),
    parts: { economy: Math.round(economy), errors: errorScore, pauses: pauseScore },
  };
}

function starsFor(percent) {
  if (percent >= 100) return 3;
  if (percent >= 70) return 2;
  return percent >= 50 ? 1 : 0;
}
