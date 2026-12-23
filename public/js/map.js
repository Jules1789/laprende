import { SHEET } from './calibration.js';

const n = (v) => Math.round(v * 10) / 10;
const between = (v, min, max) => Math.min(max, Math.max(min, v));
const path = (points) => `M${points.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}`;

/** Dibuja la hoja vista desde arriba con el recorrido de ambas pinzas. */
export function mapSvg({ targets, done, lines, detour }) {
  const { width: w, height: h } = SHEET;
  const routes = ['left', 'right'].map((k) => lines[k].filter((l) => l.length > 1))
    .map((all, i) => (all.length
      ? `<path class="route ${i ? 'right' : 'left'}" pathLength="1" d="${all.map(path).join('')}"/>` : ''));
  const dots = targets.map((t, i) => `<g class="dot ${t.hand}${i < done ? '' : ' pending'}">`
    + `<circle cx="${n(t.x)}" cy="${n(t.y)}" r="6.5"/><text x="${n(t.x)}" y="${n(t.y) + 2.7}">${i + 1}</text></g>`);
  let mark = '';
  if (detour) {
    const x = between(detour.farthest.x, 22, w - 22), y = between(detour.farthest.y, 22, h - 22);
    mark = `<path class="ring" transform="translate(${n(x)} ${n(y)})" d="M-8 -17C10 -24 21 -9 19 6C17 21 -3 25 -14 15C-24 5 -19 -12 -4 -19"/>`;
  }
  const direct = detour ? `<path class="direct" d="${path([detour.from, detour.to])}"/>` : '';
  const label = `Recorrido de las dos pinzas sobre la hoja${detour ? `, con el rodeo hacia el blanco ${detour.number} encerrado` : ''}`;
  return `<svg viewBox="-3 -3 ${w + 6} ${h + 6}" role="img" aria-label="${label}">`
    + `<rect class="sheet" width="${w}" height="${h}"/>${direct}${routes.join('')}${dots.join('')}${mark}</svg>`;
}
