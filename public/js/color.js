export const MIN_SATURATION = 0.35;
export const MIN_VALUE = 0.2;
const MIN_HUE_GAP = 40;

export function rgbToHsv(r, g, b) {
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) {
    if (max === r) h = 60 * (((g - b) / d + 6) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h, s: max ? d / max : 0, v: max / 255 };
}

export function hueDistance(a, b) {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
}

export const isColorful = ({ s, v }) => s >= MIN_SATURATION && v >= MIN_VALUE;

/** Tono de la cinta en el punto tocado, o null si ahí no hay un color vivo. */
export function sampleProfile(image, x, y, radius = 4) {
  let sin = 0, cos = 0, s = 0, v = 0, n = 0;
  const cx = Math.round(x), cy = Math.round(y);
  for (let py = Math.max(0, cy - radius); py <= Math.min(image.height - 1, cy + radius); py++) {
    for (let px = Math.max(0, cx - radius); px <= Math.min(image.width - 1, cx + radius); px++) {
      const i = (py * image.width + px) * 4;
      const c = rgbToHsv(image.data[i], image.data[i + 1], image.data[i + 2]);
      // Los tonos se promedian como ángulos y pesan según su saturación.
      sin += c.s * Math.sin((c.h * Math.PI) / 180);
      cos += c.s * Math.cos((c.h * Math.PI) / 180);
      s += c.s; v += c.v; n++;
    }
  }
  if (!n || !isColorful({ s: s / n, v: v / n })) return null;
  return { h: ((Math.atan2(sin, cos) * 180) / Math.PI + 360) % 360 };
}

export const profilesTooClose = (a, b) => hueDistance(a.h, b.h) < MIN_HUE_GAP;
