const STEP = 2; // separación entre los puntos del camino

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Reparte puntos cada STEP unidades a lo largo de una línea quebrada. */
function lane(hand, corners) {
  const points = [corners[0]];
  let length = 0, left = STEP;
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1], b = corners[i], d = distance(a, b);
    let at = left;
    for (; at <= d; at += STEP) points.push({ x: a.x + ((b.x - a.x) * at) / d, y: a.y + ((b.y - a.y) * at) / d });
    left = at - d;
    length += d;
  }
  return { hand, points, length };
}
const curve = (n, at) => Array.from({ length: n + 1 }, (_, i) => at(i / n));
const TURN = 2 * Math.PI;

const wave = (from, to, bend, turns = 1) => curve(60 * turns, (k) => ({ x: from + (to - from) * k, y: 75 + bend * Math.sin(k * turns * TURN) }));
const zigzag = (from, to, high, low, strokes) => curve(strokes, (k) => ({ x: from + (to - from) * k, y: Math.round(k * strokes) % 2 ? low : high }));
const arc = (x, y, r, turns) => curve(72, (k) => ({ x: x + r * Math.cos(k * turns * TURN), y: y + r * Math.sin(k * turns * TURN) }));

/** Como los recorre la izquierda; para la derecha se reflejan. */
const SHAPES = {
  ola: wave(35, 145, 28),
  olaAlta: wave(30, 150, 42),
  olaDoble: wave(30, 165, 32, 2),
  zigzag: zigzag(35, 125, 40, 110, 3),
  zigzagLargo: zigzag(30, 160, 35, 115, 5),
  arco: arc(85, 75, 40, -0.875),
  ocho: curve(120, (k) => ({ x: 95 - 58 * Math.cos(k * TURN), y: 75 + 38 * Math.sin(2 * k * TURN) })),
  escalera: [{ x: 30, y: 115 }, { x: 30, y: 80 }, { x: 70, y: 80 }, { x: 70, y: 45 }, { x: 115, y: 45 }, { x: 115, y: 95 }, { x: 155, y: 95 }],
  espiral: curve(140, (k) => ({ x: 90 + (52 - 42 * k) * Math.cos(k * 2 * TURN), y: 75 + (52 - 42 * k) * Math.sin(k * 2 * TURN) })),
  estrella: curve(10, (k) => {
    const i = Math.round(k * 10), r = i % 2 ? 24 : 52, a = -Math.PI / 2 + (i * Math.PI) / 5;
    return { x: 90 + r * Math.cos(a), y: 77 + r * Math.sin(a) };
  }).slice(0, 10),
  // De un solo lado de la hoja, para mover las dos pinzas a la vez.
  media: curve(48, (k) => ({ x: 52 + 24 * Math.cos(k * TURN), y: 75 + 34 * Math.sin(k * TURN) })),
  mediaOla: curve(60, (k) => ({ x: 52 + 24 * Math.sin(k * 2 * TURN), y: 30 + 85 * k })),
};
export const SHAPE_NAMES = Object.keys(SHAPES);

export const makeLane = (name, hand) => lane(hand, hand === 'left' ? SHAPES[name] : SHAPES[name].map((p) => ({ x: 200 - p.x, y: p.y })));
/** Una lista de formas, alternando la mano. */
export const makeLanes = (names) => names.map((name, i) => makeLane(name, i % 2 ? 'right' : 'left'));

/** Curva, curva al revés, zigzag y círculo: de lo más suave a lo más difícil. */
export const LANES = makeLanes(['ola', 'ola', 'zigzag', 'arco']);

/** Punto del camino a una distancia de su inicio. */
export function along({ points }, reach) {
  const at = Math.max(0, Math.min(points.length - 1, reach / STEP)), i = Math.min(points.length - 2, Math.floor(at)), k = at - i;
  const a = points[i], b = points[i + 1];
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
