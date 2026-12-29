const HALF = 7;           // medio lado del recorte alrededor de cada cruz
const REACH = 3;          // cuánto puede correrse entre una búsqueda y otra
const MAX_ERROR = 14;     // diferencia media de grises para darla por buena
const SMOOTH = 0.3;

/** Sigue las cuatro cruces, porque la hoja y el teléfono se corren un poco al practicar. */
export function createSheetTracker(gray, width, height, corners) {
  const patches = corners.map(({ x, y }) => cut(gray, Math.round(x), Math.round(y)));
  const start = corners.map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
  const moved = corners.map(() => ({ x: 0, y: 0 }));

  function cut(image, cx, cy) {
    const values = new Float32Array((2 * HALF + 1) ** 2).fill(NaN); // NaN: fuera de la imagen
    let sum = 0, n = 0;
    for (let i = 0, dy = -HALF; dy <= HALF; dy++) {
      for (let dx = -HALF; dx <= HALF; dx++, i++) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= width || y >= height) continue;
        values[i] = image[y * width + x];
        sum += values[i]; n++;
      }
    }
    return { values, mean: n ? sum / n : 0, n };
  }

  function difference(a, b) {
    let sum = 0, n = 0;
    for (let i = 0; i < a.values.length; i++) {
      const d = a.values[i] - a.mean - (b.values[i] - b.mean);
      if (d === d) { sum += Math.abs(d); n++; }
    }
    return n * 2 > a.values.length ? sum / n : Infinity;
  }

  /** Mínimo de la parábola por tres vecinos: afina a fracciones de píxel. */
  const vertex = (before, at, after) => {
    const bend = before - 2 * at + after;
    return Number.isFinite(bend) && bend > 0 ? Math.max(-0.5, Math.min(0.5, (before - after) / (2 * bend))) : 0;
  };

  return {
    update(image) {
      corners.forEach((_, i) => {
        const baseX = start[i].x + Math.round(moved[i].x), baseY = start[i].y + Math.round(moved[i].y);
        const cost = (dx, dy) => difference(patches[i], cut(image, baseX + dx, baseY + dy));
        let best = { cost: Infinity };
        for (let dy = -REACH; dy <= REACH; dy++) {
          for (let dx = -REACH; dx <= REACH; dx++) {
            const c = cost(dx, dy);
            if (c < best.cost) best = { cost: c, dx, dy };
          }
        }
        if (best.cost > MAX_ERROR) return; // tapada: se queda donde estaba
        const x = baseX + best.dx + vertex(cost(best.dx - 1, best.dy), best.cost, cost(best.dx + 1, best.dy)) - start[i].x;
        const y = baseY + best.dy + vertex(cost(best.dx, best.dy - 1), best.cost, cost(best.dx, best.dy + 1)) - start[i].y;
        moved[i].x += SMOOTH * (x - moved[i].x);
        moved[i].y += SMOOTH * (y - moved[i].y);
      });
      return corners.map(({ x, y }, i) => ({ x: x + moved[i].x, y: y + moved[i].y }));
    },
  };
}
