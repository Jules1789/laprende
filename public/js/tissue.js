export const VESSEL_HALF = 4;     // medio ancho del vaso
export const CELL = 4;            // separación entre los puntos del tejido
const TOP = 20, BOTTOM = 130, BRANCH = 26;

/** Distancia de un punto a una línea quebrada. */
export function distanceTo(p, line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], dx = line[i].x - a.x, dy = line[i].y - a.y;
    const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy));
  }
  return best;
}

/** Un vaso que baja por el centro, con ramas, y el tejido por retirar a cada lado. */
export function makeField(random, { bend, depth, gap, branches }) {
  const waves = bend < 18 ? 1 : 1.5, phase = 2 * Math.PI * random();
  const centerAt = (y) => 100 + bend * Math.sin(phase + (2 * Math.PI * waves * (y - TOP)) / (BOTTOM - TOP));
  const main = [];
  for (let y = TOP; y <= BOTTOM; y += 5) main.push({ x: centerAt(y), y });
  const first = random() < 0.5 ? 1 : -1;
  const sides = Array.from({ length: branches }, (_, i) => {
    const y = TOP + 25 + ((BOTTOM - TOP - 35) * (i + 0.5)) / branches, side = i % 2 ? -first : first, angle = Math.PI / 4;
    const from = { x: centerAt(y), y };
    return [from, { x: from.x + side * BRANCH * Math.cos(angle), y: y - BRANCH * Math.sin(angle) }];
  });
  const cells = [];
  for (let y = 24; y <= 126; y += CELL) for (let x = 20; x <= 180; x += CELL) {
    const p = { x, y }, away = distanceTo(p, main) - VESSEL_HALF;
    if (away < gap || away > gap + depth || sides.some((s) => distanceTo(p, s) - VESSEL_HALF < gap)) continue;
    cells.push({ ...p, hand: x < centerAt(y) ? 'left' : 'right' });
  }
  return { vessels: [main, ...sides], cells };
}
export const makeFields = (random, settings) => Array.from({ length: settings.fields }, () => makeField(random, settings));
