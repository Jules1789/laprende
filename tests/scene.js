export const W = 320, H = 180;
export const CORNERS = [{ x: 87, y: 40 }, { x: 231, y: 40 }, { x: 258, y: 160 }, { x: 49, y: 160 }];

const toSegment = (x, y, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
};

/**
 * Caja simulada en grises, con los valores medidos en el video real: papel ~170,
 * tubo metálico ~95, tubo negro ~45 y sombra al 88 %.
 * rods: [{ from, to, tone, shadow }]; shift corre la hoja en píxeles.
 */
export function scene({ rods = [], blob = null, floor = 0, shift = 0, light = 1, seed = 1 } = {}) {
  let s = seed;
  const noise = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5) * 5;
  const gray = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let v = y > 25 + shift ? 172 - 0.1 * Math.abs(x - 160) : 110;
      if (floor && y > 170 + shift) v = floor;
      for (const c of CORNERS) {
        const dx = Math.abs(x - c.x), dy = Math.abs(y - c.y - shift);
        if ((dx <= 5 && dy < 1) || (dy <= 5 && dx < 1)) v = 40;
      }
      for (const { from, to, shadow } of rods) {
        if (!shadow) continue;
        const d = toSegment(x, y, { x: from.x + 40, y: from.y }, { x: to.x + 22, y: to.y + 16 });
        v *= 1 - 0.12 * Math.max(0, Math.min(1, (10 - d) / 5));
      }
      for (const { from, to, tone } of rods) if (toSegment(x, y, from, to) < 3.5) v = tone;
      if (blob && Math.hypot(x - blob.x, y - blob.y) < 22) v = 25;
      gray[y * W + x] = v * light + noise();
    }
  }
  return gray;
}

export const metal = (from, to) => ({ from, to, tone: 95, shadow: true });
export const black = (from, to) => ({ from, to, tone: 45, shadow: true });
