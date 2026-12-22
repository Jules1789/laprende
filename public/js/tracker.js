import { hueDistance, MIN_SATURATION, MIN_VALUE } from './color.js';

const HUE_TOLERANCE = 18;

/**
 * Marca con 1 los píxeles del color buscado. Corre decenas de miles de veces por
 * cuadro: evita crear objetos y descarta los grises antes de calcular el tono.
 */
function mask({ data }, hue, total) {
  const pending = new Uint8Array(total);
  const minMax = MIN_VALUE * 255;
  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    if (max < minMax) continue;
    const d = max - (r < g ? (r < b ? r : b) : (g < b ? g : b));
    if (d < MIN_SATURATION * max) continue;
    let h;
    if (max === r) h = 60 * ((g - b) / d);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (hueDistance(h, hue) <= HUE_TOLERANCE) pending[i] = 1;
  }
  return pending;
}

/** Centro de la mancha más grande del color buscado, o null si no aparece. */
export function findMarker(image, profile, minPixels = 12) {
  const { width, height } = image;
  const total = width * height;
  const pending = mask(image, profile.h, total);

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
