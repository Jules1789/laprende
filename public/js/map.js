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
export function transferMap({ legs, detour, radius = CIRCLE_RADIUS }) {
  const slots = [...CIRCLES.left, ...CIRCLES.right]
    .map((c) => `<circle class="slot" cx="${c.x}" cy="${c.y}" r="${radius}"/>`).join('');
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
    + `<circle cx="${n(t.x)}" cy="${n(t.y)}" r="6.5"/><text x="${n(t.x)}" y="${n(t.y) + 2.7}">${t.number ?? i + 1}</text></g>`);
  const { direct, mark } = detourMarks(detour);
  const label = `Recorrido de las dos pinzas sobre la hoja${detour ? `, con el rodeo${detour.number ? ` hacia el blanco ${detour.number}` : ''} encerrado` : ''}`;
  return svg(label, `${direct}${routes.join('')}${dots.join('')}${mark}`);
}

/** Los caminos (o los vasos), por dónde pasó cada punta y dónde se salió. */
export function laneMap({ lanes, traces, slips }) {
  const roads = lanes.map((l) => `<path class="lane${l.vessel ? ' vessel' : ''}" d="${path(l.points)}"/>`).join('');
  const routes = ['left', 'right'].map((hand, i) => {
    const all = traces.filter((r) => r.hand === hand && r.points.length > 1);
    return all.length ? `<path class="route ${i ? 'right' : 'left'}" pathLength="1" d="${all.map((r) => path(r.points)).join('')}"/>` : '';
  });
  const marks = slips.map((p) => `<circle class="slip" cx="${n(p.x)}" cy="${n(p.y)}" r="9"/>`).join('');
  const label = `Recorrido sobre los caminos${slips.length ? `, con ${slips.length} ${slips.length === 1 ? 'salida marcada' : 'salidas marcadas'}` : ''}`;
  return svg(label, `${roads}${routes.join('')}${marks}`);
}

/** Podio del torneo: más alto quien más puntos tiene; el primero al centro. */
export function podiumSvg(standings) {
  const top = Math.max(1, standings[0].total), width = 44;
  const order = [2, 0, 1, 3].filter((i) => i < standings.length);
  const left = 100 - (order.length * width) / 2;
  const steps = order.map((i, column) => {
    const { player, total } = standings[i], first = total === standings[0].total;
    const height = 30 + (70 * total) / top, x = left + column * width, y = 140 - height, middle = x + width / 2;
    return `<g class="step${first ? ' first' : ''}"><rect x="${x + 2}" y="${n(y)}" width="${width - 4}" height="${n(height)}" rx="4"/>`
      + `<text x="${middle}" y="${n(y) + 20}">${total}</text><text class="who" x="${middle}" y="${n(y) - 8}">J${player}</text></g>`;
  }).join('');
  return `<svg class="podium" viewBox="0 0 200 150" role="img" aria-label="Podio del torneo">${steps}</svg>`;
}
