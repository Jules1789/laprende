import { sheetArea } from '../public/js/sheet.js';
import { applyHomography } from '../public/js/calibration.js';
import { W, H, CORNERS } from './scene.js';

const area = sheetArea(CORNERS, W, H);
const ORANGE = [225, 105, 40];

/** Hoja en color con aros (en unidades de la hoja) y tubos grises encima. */
export function photo({ rings = [], rods = [], radius = 12, band = 4, color = ORANGE, desk = false, seed = 1 } = {}) {
  const data = new Uint8ClampedArray(W * H * 4);
  let s = seed;
  const noise = () => { s = (s * 16807) % 2147483647; return (s % 9) - 4; };
  const centers = rings.map((r) => ({ ...r, squash: r.squash ?? 1 }));
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = applyHomography(area.toMm, { x, y });
      let c = p.x > -20 && p.x < 220 && p.y > -20 && p.y < 170 ? [172, 170, 166] : (desk ? [150, 88, 45] : [60, 60, 62]);
      for (const r of centers) {
        const d = Math.hypot(p.x - r.x, (p.y - r.y) / r.squash);
        if (d <= radius && d >= radius - band) c = color;
      }
      for (const [a, b] of rods) {
        const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
        if (Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy) < 3.5) c = [70, 72, 75];
      }
      const n = noise(), i = (y * W + x) * 4;
      data[i] = c[0] + n; data[i + 1] = c[1] + n; data[i + 2] = c[2] + n; data[i + 3] = 255;
    }
  }
  return { data, width: W, height: H };
}
