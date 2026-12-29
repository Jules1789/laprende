import { SHEET } from './calibration.js';
import { CIRCLES, CIRCLE_RADIUS } from './level2.js';

const n = (v) => Math.round(v * 10) / 10;
const between = (v, min, max) => Math.min(max, Math.max(min, v));
const path = (points) => `M${points.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}`;

/** Camino directo y círculo alrededor del punto más alejado de él. */
function detourMarks(detour) {
  if (!detour) return { direct: '', mark: '' };
  const x = between(detour.farthest.x, 22, SHEET.width - 22), y = between(detour.farthest.y, 22, SHEET.height - 22);
  return {
    direct: `<path class="direct" d="${path([detour.from, detour.to])}"/>`,
    mark: `<path class="ring" transform="translate(${n(x)} ${n(y)})" d="M-8 -17C10 -24 21 -9 19 6C17 21 -3 25 -14 15C-24 5 -19 -12 -4 -19"/>`,
  };
}

const svg = (label, content) => `<svg viewBox="-3 -3 ${SHEET.width + 6} ${SHEET.height + 6}" role="img" aria-label="${label}">`
  + `<rect class="sheet" width="${SHEET.width}" height="${SHEET.height}"/>${content}</svg>`;

/** Nivel 2: por dónde viajó cada aro, con el color de la pinza que lo tomó. */
export function transferMap({ legs, detour }) {
  const slots = [...CIRCLES.left, ...CIRCLES.right]
    .map((c) => `<circle class="slot" cx="${c.x}" cy="${c.y}" r="${CIRCLE_RADIUS}"/>`).join('');
  const routes = ['left', 'right'].map((hand) => legs.filter((l) => l.hand === hand && l.points.length > 1))
    .map((all, i) => (all.length ? `<path class="route ${i ? 'right' : 'left'}" pathLength="1" d="${all.map((l) => path(l.points)).join('')}"/>` : ''));
  const { direct, mark } = detourMarks(detour);
  return svg(`Recorrido de los aros sobre la hoja${detour ? `, con el rodeo del pase ${detour.number} encerrado` : ''}`,
    `${slots}${direct}${routes.join('')}${mark}`);
}

/** Dibuja la hoja vista desde arriba con el recorrido de ambas pinzas. */
export function mapSvg({ targets, done, lines, detour }) {
  const routes = ['left', 'right'].map((k) => lines[k].filter((l) => l.length > 1))
    .map((all, i) => (all.length
      ? `<path class="route ${i ? 'right' : 'left'}" pathLength="1" d="${all.map(path).join('')}"/>` : ''));
  const dots = targets.map((t, i) => `<g class="dot ${t.hand}${i < done ? '' : ' pending'}">`
    + `<circle cx="${n(t.x)}" cy="${n(t.y)}" r="6.5"/><text x="${n(t.x)}" y="${n(t.y) + 2.7}">${i + 1}</text></g>`);
  const { direct, mark } = detourMarks(detour);
  const label = `Recorrido de las dos pinzas sobre la hoja${detour ? `, con el rodeo hacia el blanco ${detour.number} encerrado` : ''}`;
  return svg(label, `${direct}${routes.join('')}${dots.join('')}${mark}`);
}
