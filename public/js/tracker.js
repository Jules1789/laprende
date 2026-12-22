import { rgbToHsv, hueDistance, isColorful } from './color.js';

const HUE_TOLERANCE = 18;

/** Centro de la mancha más grande del color buscado, o null si no aparece. */
export function findMarker(image, profile, minPixels = 12) {
  const { data, width, height } = image;
  const total = width * height;
  const pending = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    const c = rgbToHsv(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    if (isColorful(c) && hueDistance(c.h, profile.h) <= HUE_TOLERANCE) pending[i] = 1;
  }

  let best = null;
  const stack = [];
  const visit = (i) => { if (pending[i]) { pending[i] = 0; stack.push(i); } };
  for (let start = 0; start < total; start++) {
    if (!pending[start]) continue;
    let sumX = 0, sumY = 0, pixels = 0;
    visit(start);
    while (stack.length) {
      const i = stack.pop(), x = i % width, y = (i - x) / width;
      sumX += x; sumY += y; pixels++;
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
    if (pixels >= minPixels && (!best || pixels > best.pixels)) {
      best = { x: sumX / pixels, y: sumY / pixels, pixels };
    }
  }
  return best;
}
