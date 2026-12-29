/**
 * Medidas entre las cruces, en unidades de la hoja. Se imprime de cualquier tamaño y todo
 * lo demás es proporcional: lo que el código llama mm solo es exacto en la de 20 cm.
 */
export const SHEET = { width: 200, height: 150 };
const MIN_AREA = 1000;
const MIN_SIDE = 30;
const MIN_CORNER_SINE = 0.4; // esquinas de unos 24° o más

/**
 * Las cruces deben ir en sentido horario desde la de arriba a la izquierda, sin
 * repetirse ni quedar en línea.
 */
function isValidQuad(q) {
  const [first, second, , last] = q;
  const startsTopLeft = second.x - first.x > Math.abs(second.y - first.y) && last.y > first.y;
  if (!startsTopLeft) return false;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
    const side = Math.hypot(b.x - a.x, b.y - a.y), next = Math.hypot(c.x - b.x, c.y - b.y);
    if (side < MIN_SIDE) return false;
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < MIN_CORNER_SINE * side * next) return false;
    area += (a.x * b.y - b.x * a.y) / 2;
  }
  return area >= MIN_AREA;
}

/** Eliminación gaussiana con pivoteo; rows es la matriz aumentada. */
function solve(rows) {
  const n = rows.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[p][c])) p = r;
    if (Math.abs(rows[p][c]) < 1e-9) return null;
    [rows[c], rows[p]] = [rows[p], rows[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = rows[r][c] / rows[c][c];
      for (let k = c; k <= n; k++) rows[r][k] -= f * rows[c][k];
    }
  }
  return rows.map((row, i) => row[n] / row[i]);
}

/** Matriz de píxeles a mm, o null si las esquinas no son utilizables. */
export function computeHomography(corners) {
  if (corners.length !== 4 || !isValidQuad(corners)) return null;
  const { width: w, height: h } = SHEET;
  const targets = [[0, 0], [w, 0], [w, h], [0, h]];
  const rows = [];
  corners.forEach(({ x, y }, i) => {
    const [u, v] = targets[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  });
  const solution = solve(rows);
  return solution && [...solution, 1];
}

export function applyHomography(H, { x, y }) {
  const w = H[6] * x + H[7] * y + H[8];
  return { x: (H[0] * x + H[1] * y + H[2]) / w, y: (H[3] * x + H[4] * y + H[5]) / w };
}

/** Inversa salvo por un factor de escala, que en una homografía no importa. */
export function invert([a, b, c, d, e, f, g, h, i]) {
  return [
    e * i - f * h, c * h - b * i, b * f - c * e,
    f * g - d * i, a * i - c * g, c * d - a * f,
    d * h - e * g, b * g - a * h, a * e - b * d,
  ];
}
