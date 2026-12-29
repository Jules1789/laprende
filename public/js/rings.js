import { hueDistance, rgbToHsv, isColorful, sampleProfile, MIN_SATURATION, MIN_VALUE } from './color.js';
import { SHEET, applyHomography } from './calibration.js';

const HUE_TOLERANCE = 18;
const TOUCH = 14;           // píxeles alrededor del dedo donde se busca el color
const MIN_PIXELS = 12;
const MAX_DIAMETER = 34;    // unidades; los círculos miden 30
const OUTSIDE = 25;         // lo levantado se ve corrido y puede salirse un poco de la hoja
const STILL_FRAMES = 5;

/** Color del aro tocado, o null si ahí no hay color. Busca alrededor: el centro del aro es hueco. */
export function sampleRing(image, point) {
  let best = null;
  const cx = Math.round(point.x), cy = Math.round(point.y);
  for (let y = Math.max(0, cy - TOUCH); y <= Math.min(image.height - 1, cy + TOUCH); y++) {
    for (let x = Math.max(0, cx - TOUCH); x <= Math.min(image.width - 1, cx + TOUCH); x++) {
      const i = (y * image.width + x) * 4;
      const c = rgbToHsv(image.data[i], image.data[i + 1], image.data[i + 2]);
      if (isColorful(c) && (!best || c.s > best.s)) best = { x, y, s: c.s };
    }
  }
  return best && sampleProfile(image, best.x, best.y, 1);
}

/** Marca con 1 lo que tiene el color del aro. Descarta los grises antes de calcular el tono. */
function paint({ data }, hue, out) {
  const minMax = MIN_VALUE * 255;
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    const r = data[p], g = data[p + 1], b = data[p + 2];
    const max = r > g ? (r > b ? r : b) : (g > b ? g : b);
    const d = max - (r < g ? (r < b ? r : b) : (g < b ? g : b));
    out[i] = 0;
    if (max < minMax || d < MIN_SATURATION * max) continue;
    let h;
    if (max === r) h = 60 * ((g - b) / d);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (hueDistance(h, hue) <= HUE_TOLERANCE) out[i] = 1;
  }
}

const join = (a, b) => ({
  pixels: a.pixels + b.pixels,
  x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1),
});

/** Manchas unidas de la máscara, que se va borrando. */
function patches(mask, width, height) {
  const found = [], stack = [];
  const visit = (i) => { if (mask[i]) { mask[i] = 0; stack.push(i); } };
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start]) continue;
    const patch = { pixels: 0, x0: width, x1: 0, y0: height, y1: 0 };
    visit(start);
    while (stack.length) {
      const i = stack.pop(), x = i % width, y = (i - x) / width;
      patch.pixels++;
      if (x < patch.x0) patch.x0 = x;
      if (x > patch.x1) patch.x1 = x;
      if (y < patch.y0) patch.y0 = y;
      if (y > patch.y1) patch.y1 = y;
      if (x > 0) visit(i - 1);
      if (x < width - 1) visit(i + 1);
      if (y > 0) visit(i - width);
      if (y < height - 1) visit(i + width);
    }
    if (patch.pixels >= 3) found.push(patch);
  }
  return found;
}

/** Centro y tamaño de una mancha en unidades de la hoja. */
function measure({ pixels, x0, x1, y0, y1 }, area) {
  const at = (x, y) => applyHomography(area.toMm, { x, y });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, c = at(cx, cy);
  const wide = Math.hypot(at(x1 + 0.5, cy).x - at(x0 - 0.5, cy).x, 0);
  const tall = Math.abs(at(cx, y1 + 0.5).y - at(cx, y0 - 0.5).y);
  return { x: c.x, y: c.y, pixels, wide, tall, radius: (wide + tall) / 4 };
}

const onSheet = (p) => p.x > -OUTSIDE && p.y > -OUTSIDE && p.x < SHEET.width + OUTSIDE && p.y < SHEET.height + OUTSIDE;

/** Une los pedazos de un mismo aro: un reflejo o una pinza encima lo parten. */
function assemble(parts, area, diameter) {
  const whole = [];
  for (const part of parts.sort((a, b) => b.pixels - a.pixels)) {
    if (!onSheet(measure(part, area))) continue;
    let best = -1, size = diameter;
    whole.forEach((w, i) => {
      const m = measure(join(w, part), area), reach = Math.max(m.wide, m.tall);
      if (reach <= size) { size = reach; best = i; }
    });
    if (best < 0) whole.push(part);
    else whole[best] = join(whole[best], part);
  }
  return whole.map((w) => measure(w, area));
}

export function createRingFinder({ h: hue }) {
  let mask = null;
  const see = (image) => {
    if (mask?.length !== image.width * image.height) mask = new Uint8Array(image.width * image.height);
    paint(image, hue, mask);
    return mask;
  };
  return {
    see,
    /** Aros enteros a la vista, sin saber cuántos hay. */
    find(image, area) {
      return assemble(patches(see(image).slice(), image.width, image.height), area, MAX_DIAMETER)
        .filter((r) => r.pixels >= MIN_PIXELS && Math.max(r.wide, r.tall) <= MAX_DIAMETER);
    },
  };
}

/** Sigue a cada aro por separado. Los que descansan se apartan primero, para no confundirlos con el que se mueve. */
export function createRingTracker(finder, found) {
  const radius = found.reduce((sum, r) => sum + r.radius, 0) / found.length;
  const tracks = found.map(({ x, y, pixels }) => ({ x, y, pixels, still: STILL_FRAMES, missed: 0 }));
  let mask = null;

  /** Píxeles del aro alrededor de un lugar; con `erase`, los borra. */
  function around(rest, { width, height }, area, p, erase) {
    const c = applyHomography(area.toPixels, p), reach = radius * 1.2;
    const rx = Math.abs(applyHomography(area.toPixels, { x: p.x + reach, y: p.y }).x - c.x);
    const ry = Math.abs(applyHomography(area.toPixels, { x: p.x, y: p.y + reach }).y - c.y);
    const patch = { pixels: 0, x0: width, x1: 0, y0: height, y1: 0 };
    for (let y = Math.max(0, Math.ceil(c.y - ry)); y <= Math.min(height - 1, c.y + ry); y++) {
      for (let x = Math.max(0, Math.ceil(c.x - rx)); x <= Math.min(width - 1, c.x + rx); x++) {
        const i = y * width + x;
        if (!rest[i] || ((x - c.x) / rx) ** 2 + ((y - c.y) / ry) ** 2 > 1) continue;
        patch.pixels++;
        if (x < patch.x0) patch.x0 = x;
        if (x > patch.x1) patch.x1 = x;
        if (y < patch.y0) patch.y0 = y;
        if (y > patch.y1) patch.y1 = y;
        if (erase) rest[i] = 0;
      }
    }
    return patch;
  }

  return {
    radius,
    /** Lo que tiene color de aro en el último cuadro, para no confundirlo con una pinza. */
    mask: () => mask,
    update(image, area) {
      mask = finder.see(image);
      const rest = mask.slice(), waiting = [];
      const place = (track, p) => {
        track.still = Math.hypot(p.x - track.x, p.y - track.y) < 2 ? track.still + 1 : 0;
        track.x = p.x; track.y = p.y; track.missed = 0;
      };
      for (const track of tracks) {
        if (track.still < STILL_FRAMES || track.missed) { waiting.push(track); continue; }
        const patch = around(rest, image, area, track, false);
        if (patch.pixels < 0.6 * track.pixels) { waiting.push(track); continue; }
        around(rest, image, area, track, true);
        const m = measure(patch, area);
        // Con algo encima, el centro medido no es confiable: se queda donde estaba.
        const whole = Math.min(m.wide, m.tall) > 1.6 * radius && patch.pixels < 1.3 * track.pixels;
        place(track, whole ? m : track);
      }
      const loose = assemble(patches(rest, image.width, image.height), area, radius * 2.5);
      const pairs = waiting.flatMap((track) => loose.map((blob) => ({ track, blob, gap: Math.hypot(blob.x - track.x, blob.y - track.y) })))
        // Un pedacito solo cuenta en su lugar; lejos podría ser un reflejo.
        .filter(({ track, blob, gap }) => gap < 30 + 10 * track.missed && blob.pixels >= (gap < radius ? 0.15 : 0.3) * track.pixels)
        .sort((a, b) => a.gap - b.gap);
      const used = new Set();
      for (const { track, blob, gap } of pairs) {
        if (used.has(track) || used.has(blob)) continue;
        used.add(track).add(blob);
        const covered = blob.pixels < 0.6 * track.pixels && gap < radius && track.still >= STILL_FRAMES;
        place(track, covered ? track : blob);
      }
      for (const track of waiting) if (!used.has(track)) track.missed++;
      return tracks.map(({ x, y, missed }) => ({ x, y, seen: missed === 0 }));
    },
  };
}
