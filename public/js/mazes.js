const COLUMNS = 5, ROWS = 4, SPACE = 35;
const MOVES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

const inside = (x, y) => x >= 0 && y >= 0 && x < COLUMNS && y < ROWS;
const id = (x, y) => y * COLUMNS + x;
const point = (n) => ({ x: 30 + SPACE * (n % COLUMNS), y: 22.5 + SPACE * Math.floor(n / COLUMNS) });

function shuffle(list, random) {
  const all = [...list];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j], all[i]];
  }
  return all;
}

/** Un trazo al azar que no se cruza, con esos tramos y esas vueltas: [{ n, move }]. */
function walk(random, steps, turns) {
  const path = [], used = new Set();
  function go(x, y, move, turned) {
    if (!inside(x, y) || used.has(id(x, y)) || turned > turns) return false;
    path.push({ n: id(x, y), move });
    used.add(id(x, y));
    if (path.length > steps ? turned === turns : shuffle([0, 1, 2, 3], random)
      .some((next) => go(x + MOVES[next][0], y + MOVES[next][1], next, turned + (move !== null && next !== move)))) return true;
    used.delete(path.pop().n);
    return false;
  }
  const start = Math.floor(random() * COLUMNS * ROWS);
  return go(start % COLUMNS, Math.floor(start / COLUMNS), null, 0) ? path : null;
}

/** Hoyos en lugares libres junto al trazo: primero donde uno se pasa de largo en una vuelta. */
function dig(random, path, count) {
  const taken = new Set(path.map((p) => p.n)), ahead = [], beside = [];
  for (let i = 1; i < path.length - 1; i++) {
    const { n, move } = path[i];
    MOVES.forEach(([dx, dy], k) => {
      const x = (n % COLUMNS) + dx, y = Math.floor(n / COLUMNS) + dy;
      if (inside(x, y) && !taken.has(id(x, y))) (k === move ? ahead : beside).push({ from: i, at: id(x, y) });
    });
  }
  const holes = [];
  for (const hole of [...shuffle(ahead, random), ...shuffle(beside, random)]) {
    if (holes.length < count && !taken.has(hole.at)) { holes.push(hole); taken.add(hole.at); }
  }
  return holes.length === count ? holes : null;
}

/** Laberinto: por dónde llevar la pelota y qué desvíos terminan en un hoyo. */
export function makeMaze(random, { steps, turns, holes }) {
  for (;;) {
    const way = walk(random, steps, turns), dug = way && dig(random, way, holes);
    if (!dug) continue;
    const path = way.map((p) => point(p.n));
    return { path, holes: dug.map(({ from, at }) => ({ from: path[from], at: point(at) })) };
  }
}
export const makeMazes = (random, settings) => Array.from({ length: settings.mazes }, () => makeMaze(random, settings));
