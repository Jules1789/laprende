import { shortDate } from './history.js';

const PAD = { left: 10, right: 122, top: 14, bottom: 26 };
const GOALS = [[50, '1 estrella: 50 %'], [70, '2 estrellas: 70 %'], [100, '3 estrellas: 100 %']];
const n = (v) => Math.round(v * 10) / 10;

/** Porcentaje de cada intento, de izquierda a derecha, con las metas de estrellas. */
export function chartSvg(attempts, { width = 460, height = 190, selected = attempts.length - 1 } = {}) {
  const right = width - PAD.right, bottom = height - PAD.bottom;
  const step = attempts.length > 1 ? (right - PAD.left - 16) / (attempts.length - 1) : 0;
  const x = (i) => n(PAD.left + 8 + i * step);
  const y = (percent) => n(bottom - (percent / 100) * (bottom - PAD.top));
  const goals = GOALS.map(([p, name]) => `<path class="goal" d="M${PAD.left} ${y(p)}H${right}"/>`
    + `<text x="${right + 8}" y="${y(p) + 4}">${name}</text>`).join('');
  const line = attempts.length > 1
    ? `<path class="trend" d="M${attempts.map((a, i) => `${x(i)} ${y(a.percent)}`).join('L')}"/>` : '';
  const points = attempts.map((a, i) => `<circle class="point${i === selected ? ' on' : ''}" cx="${x(i)}" cy="${y(a.percent)}" r="${i === selected ? 7 : 4.5}"/>`).join('');
  const first = shortDate(attempts[0].at), last = shortDate(attempts.at(-1).at);
  const dates = `<text x="${PAD.left}" y="${height - 6}">${first}</text>`
    + (first === last ? '' : `<text x="${right}" y="${height - 6}" text-anchor="end">${last}</text>`);
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Porcentaje de tus últimos ${attempts.length} intentos. La tabla de abajo tiene los datos.">`
    + `<path class="base" d="M${PAD.left} ${bottom}H${right}"/>${goals}${line}${points}${dates}</svg>`;
}

/** Intento más cercano a una posición horizontal de la gráfica. */
export function nearestAttempt(px, count, width) {
  const span = width - PAD.right - PAD.left - 16;
  return count < 2 ? 0 : Math.min(count - 1, Math.max(0, Math.round(((px - PAD.left - 8) / span) * (count - 1))));
}
