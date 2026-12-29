const key = (level) => `lap.history.${level}`;
const FIELDS = ['at', 'percent', 'stars', 'quality', 'economy', 'errors', 'pauses', 'seconds'];
const MIN_TO_COMPARE = 6; // con menos, un solo intento bueno o malo cambia el promedio
const CLEAR_CHANGE = 3;   // puntos; menos que esto puede ser azar
export const MAX_ATTEMPTS = 300;

const valid = (a) => Boolean(a) && FIELDS.every((f) => Number.isFinite(a[f]));

/** Intentos calificados, del más viejo al más nuevo. Viven solo en este teléfono. */
export function loadHistory(storage, level) {
  try {
    return JSON.parse(storage.getItem(key(level))).filter(valid);
  } catch {
    return [];
  }
}

export function addAttempt(storage, level, attempt) {
  const clean = Object.fromEntries(FIELDS.map((f) => [f, attempt[f]]));
  try {
    storage.setItem(key(level), JSON.stringify([...loadHistory(storage, level), clean].slice(-MAX_ATTEMPTS)));
    return true;
  } catch {
    return false;
  }
}

export function clearHistory(storage, level) {
  try { storage.removeItem(key(level)); } catch { /* sin almacenamiento no hay nada que borrar */ }
}

function average(attempts) {
  const mean = (f) => attempts.reduce((sum, a) => sum + a[f], 0) / attempts.length;
  const tenth = (n) => Math.round(n * 10) / 10;
  return {
    percent: Math.round(mean('percent')), quality: Math.round(mean('quality')),
    economy: Math.round(mean('economy')), seconds: Math.round(mean('seconds')),
    errors: tenth(mean('errors')), pauses: tenth(mean('pauses')),
  };
}

/** Compara los últimos intentos (hasta 5) con los inmediatamente anteriores. */
export function progress(history) {
  const count = Math.min(5, Math.floor(history.length / 2));
  if (history.length < MIN_TO_COMPARE) {
    const left = MIN_TO_COMPARE - history.length;
    return {
      count: history.length, recent: history.length ? average(history) : null, before: null,
      text: `Haz ${left} ${left === 1 ? 'intento' : 'intentos'} más para comparar tu avance.`,
    };
  }
  const recent = average(history.slice(-count)), before = average(history.slice(-2 * count, -count));
  const change = recent.percent - before.percent;
  const points = `${Math.abs(change)} puntos`;
  const text = Math.abs(change) < CLEAR_CHANGE ? 'Te mantienes igual que en los intentos anteriores.'
    : change > 0 ? `Subiste ${points} respecto a los intentos anteriores.`
      : `Bajaste ${points} respecto a los intentos anteriores.`;
  return { count, recent, before, text };
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function shortDate(at, year = false) {
  const d = new Date(at);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${year ? ` ${d.getFullYear()}` : ''}`;
}

/** Texto para enviar a quien supervisa. Solo sale del teléfono si la persona lo comparte. */
export function summaryText(history, name = 'Nivel 1') {
  const best = history.reduce((a, b) => (b.percent > a.percent ? b : a));
  const { count, recent, before } = progress(history);
  const from = shortDate(history[0].at, true), to = shortDate(history.at(-1).at, true);
  const line = (name, a) => `${name}: ${a.percent} % (calidad ${a.quality} %, economía ${a.economy} %, `
    + `errores ${a.errors}, trabas ${a.pauses}, tiempo ${a.seconds} s)`;
  return [
    `Laprende, ${name}`,
    `${history.length} ${history.length === 1 ? 'intento' : 'intentos'}, ${from === to ? `el ${from}` : `del ${from} al ${to}`}`,
    `Mejor resultado: ${best.percent} % (${best.stars} de 3 estrellas)`,
    line(before ? `Últimos ${count}` : 'Promedio', recent),
    ...(before ? [line(`${count} anteriores`, before)] : []),
  ].join('\n');
}
