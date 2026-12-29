/**
 * Encuentra las pinzas sin marcas: aprende la caja vacía, separa lo que no estaba
 * y busca tubos rectos que crucen los lados o la orilla de abajo de la hoja.
 * Corre en cada cuadro del video: por eso trabaja en grises y casi sin crear objetos.
 */
const DARK = 0.75;        // el papel en sombra queda cerca de 0.9; las pinzas, bajo 0.65
const MIN_DROP = 22;
const EDGE = 34;          // un borde nítido delata al metal brillante; la sombra es difusa
const MIN_EDGE_CHANGE = 14;
const PAPER = 90;
const FAST = 0.02, SLOW = 0.003; // adaptación por cuadro del fondo: libre y en duda
const SHAFT_HALF = 9;
const MAX_BACK = 60;      // cuánto se mira del tubo antes de llegar a la hoja

export function toGray({ data }, out) {
  for (let i = 0, p = 0; i < out.length; i++, p += 4) {
    out[i] = 0.3 * data[p] + 0.59 * data[p + 1] + 0.11 * data[p + 2];
  }
  return out;
}

export function createBackground(width, height) {
  const total = width * height;
  const back = new Float32Array(total), mask = new Uint8Array(total), frozen = new Uint8Array(total);
  let samples = 0, light = 1, known = null;

  /** Cambio general de brillo de la cámara, sin que lo altere lo que tapan las pinzas. */
  function measureLight(gray) {
    const ratios = [];
    for (let i = 0; i < total; i += 41) if (back[i] > PAPER) ratios.push(gray[i] / back[i]);
    ratios.sort((a, b) => a - b);
    return ratios[Math.floor(ratios.length * 0.6)] || 1;
  }

  return {
    learn(gray) {
      samples++;
      for (let i = 0; i < total; i++) back[i] += (gray[i] - back[i]) / samples;
    },
    /** 1 en cada píxel que no estaba en la caja vacía, salvo lo que tape `ignore`. El arreglo se reutiliza. */
    foreground(gray, ignore = null) {
      known = ignore;
      light = measureLight(gray);
      mask.fill(0);
      for (let y = 1; y < height - 1; y++) {
        for (let i = y * width + 1, end = i + width - 2; i < end; i++) {
          const drop = back[i] * light - gray[i];
          if (drop > MIN_DROP && gray[i] < DARK * back[i] * light) { mask[i] = 1; continue; }
          if (Math.abs(drop) < MIN_EDGE_CHANGE) continue;
          const dx = gray[i + 1] - gray[i - 1] - (back[i + 1] - back[i - 1]) * light;
          const dy = gray[i + width] - gray[i - width] - (back[i + width] - back[i - width]) * light;
          if (Math.abs(dx) + Math.abs(dy) > EDGE) mask[i] = 1;
        }
      }
      if (known) for (let i = 0; i < total; i++) if (known[i]) mask[i] = 0;
      return mask;
    },
    /** Sigue cambios lentos de luz o de la hoja, sin absorber las pinzas quietas. */
    adapt(gray, shafts) {
      if (known) frozen.set(known); // al quitar el aro debe quedar el papel, no su huella
      else frozen.fill(0);
      for (const { x, y, angle, length } of shafts) {
        const ux = Math.cos(angle), uy = Math.sin(angle);
        for (let d = -SHAFT_HALF; d < length + MAX_BACK; d++) {
          for (let o = -SHAFT_HALF; o <= SHAFT_HALF; o++) {
            const px = Math.round(x - ux * d - uy * o), py = Math.round(y - uy * d + ux * o);
            if (px >= 0 && py >= 0 && px < width && py < height) frozen[py * width + px] = 1;
          }
        }
      }
      for (let i = 0; i < total; i++) {
        if (!frozen[i]) back[i] += (mask[i] ? SLOW : FAST) * (gray[i] / light - back[i]);
      }
    },
  };
}

const MIN_PIXELS = 12;
const ANGLE_STEP = 0.025;
const MARGIN_ANGLE = 0.12; // casi horizontal no es una pinza que entra
const SAME_ROD = 0.35;
const CLOSE = 30;
const TOUCHING = 8;       // la punta toca el tubo de la otra
const MIN_LENGTH = 8;

/**
 * Tubos encontrados: { x, y } es la punta, `angle` hacia dónde apunta, `entry` el
 * lugar de la orilla de la hoja por el que entra. `area` viene de sheetArea().
 */
export function findShafts(mask, width, height, { edge, inside }) {
  const found = [];
  for (const [start, end] of entries(mask, width, edge)) {
    const rods = [];
    const step = Math.max(1, Math.floor((end - start) / 10));
    for (let entry = start; entry <= end; entry += step) {
      const { x, y } = edge[entry];
      for (let angle = MARGIN_ANGLE - Math.PI; angle < -MARGIN_ANGLE; angle += ANGLE_STEP) {
        const rod = walk(mask, width, height, x, y, angle);
        if (rod.pixels >= MIN_PIXELS && rod.pixels > rod.length * 0.8) rods.push({ entry, x, y, angle, ...rod });
      }
    }
    // Dos pinzas pueden entrar juntas: se aceptan direcciones claramente distintas.
    rods.sort((a, b) => b.pixels - a.pixels);
    const kept = [];
    for (const rod of rods) {
      if (kept.length === 2 || rod.pixels < rods[0].pixels * 0.35) break;
      if (kept.every((k) => Math.abs(k.angle - rod.angle) > SAME_ROD)) kept.push(rod);
    }
    for (const rod of kept) {
      const shaft = refine(mask, width, height, rod, inside);
      // Un reflejo puede partir el tubo en dos justo en la orilla: es la misma pinza.
      const twin = found.findIndex((o) => Math.abs(o.angle - shaft.angle) < 0.15 && Math.hypot(o.x - shaft.x, o.y - shaft.y) < 8);
      if (twin < 0) found.push(shaft);
      else if (shaft.length > found[twin].length) found[twin] = shaft;
    }
  }
  // Con las puntas juntas, cada una se mide sin contar lo que es de la otra.
  return found
    .map((shaft) => {
      const close = found.find((o) => o !== shaft
        && (Math.hypot(o.x - shaft.x, o.y - shaft.y) < CLOSE || distanceToShaft(shaft.x, shaft.y, o) < TOUCHING));
      return close ? { ...shaft, ...reach(mask, width, height, shaft.base, shaft.angle, inside, close) } : shaft;
    })
    .filter(({ entered, length }) => entered && length >= MIN_LENGTH);
}

const distanceToShaft = (x, y, s) => {
  const ux = Math.cos(s.angle), uy = Math.sin(s.angle);
  const back = Math.max(0, Math.min(s.length, (s.x - x) * ux + (s.y - y) * uy));
  return Math.hypot(x - s.x + ux * back, y - s.y + uy * back);
};

/** Tramos de la orilla ocupados por algo que no estaba. */
function entries(mask, width, edge) {
  const found = [];
  let start = -1, gap = 0;
  for (let i = 0; i <= edge.length; i++) {
    if (i < edge.length && mask[edge[i].y * width + edge[i].x]) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0 && (++gap > 2 || i === edge.length)) {
      if (i - gap - start >= 2) found.push([start, i - gap]);
      start = -1;
    }
  }
  return found;
}

function walk(mask, width, height, x0, y0, angle) {
  const ux = Math.cos(angle), uy = Math.sin(angle);
  let pixels = 0, gap = 0, length = 0;
  for (let r = 0; ; r++) {
    const x = Math.round(x0 + ux * r), y = Math.round(y0 + uy * r);
    if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) break;
    if (mask[y * width + x]) { pixels++; gap = 0; length = r; } else if (++gap > 5) break;
  }
  return { pixels, length };
}

/** Centra la recta en el tubo; si también se ve antes de la hoja, eso la hace más exacta. */
function refine(mask, width, height, { entry, x: x0, y: y0, angle, length }, inside) {
  const on = (x, y) => x > 0 && y > 0 && x < width - 1 && y < height - 1 && mask[y * width + x];
  let back = 0;
  for (let gap = 0; gap <= 3 && back < MAX_BACK; back++) {
    gap = on(Math.round(x0 - Math.cos(angle) * back), Math.round(y0 - Math.sin(angle) * back)) ? 0 : gap + 1;
  }
  for (let pass = 0; pass < 2; pass++) {
    const ux = Math.cos(angle), uy = Math.sin(angle);
    let n = 0, sx = 0, sy = 0, xx = 0, xy = 0, yy = 0;
    for (let r = -back; r <= length; r++) {
      for (let o = -7; o <= 7; o++) {
        const x = Math.round(x0 + ux * r - uy * o), y = Math.round(y0 + uy * r + ux * o);
        if (!on(x, y)) continue;
        n++; sx += x; sy += y; xx += x * x; xy += x * y; yy += y * y;
      }
    }
    if (n < 20) break;
    sx /= n; sy /= n;
    let fitted = 0.5 * Math.atan2(2 * (xy / n - sx * sy), xx / n - sx * sx - (yy / n - sy * sy));
    if (Math.sin(fitted) > 0) fitted -= Math.PI;
    if (Math.abs(fitted - angle) > 0.3) break; // otra pinza cruzada torció el ajuste
    angle = fitted;
    const along = (sx - x0) * Math.cos(angle) + (sy - y0) * Math.sin(angle);
    x0 = sx - Math.cos(angle) * along;
    y0 = sy - Math.sin(angle) * along;
  }
  const base = { x: x0, y: y0 };
  return { entry, angle, base, ...reach(mask, width, height, base, angle, inside) };
}

/** Sigue el tubo desde su base hasta la punta, mandíbulas incluidas, sin salir de la hoja una vez en ella. */
function reach(mask, width, height, base, angle, inside, other = null) {
  const ux = Math.cos(angle), uy = Math.sin(angle);
  let tip = base, length = 0, entered = false;
  for (let r = 0, gap = 0; gap <= 4 && r < width + height; r++) {
    if (inside(base.x + ux * r, base.y + uy * r)) entered = true;
    else if (entered) break;
    let n = 0, sx = 0, sy = 0;
    for (let o = -6; o <= 6; o++) {
      const x = Math.round(base.x + ux * r - uy * o), y = Math.round(base.y + uy * r + ux * o);
      if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1 || !mask[y * width + x]) continue;
      if (other && Math.abs(o) > 3 && distanceToShaft(x, y, other) < 6) continue;
      n++; sx += x; sy += y;
    }
    // Junto a la otra pinza, un píxel suelto es de su borde.
    if (n > (other ? 1 : 0)) { tip = { x: sx / n, y: sy / n }; length = r; gap = 0; } else gap++;
  }
  return { length, entered, x: tip.x, y: tip.y };
}

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Lo que distingue a una pinza: su inclinación y por dónde entra. */
export function describeHand(shafts) {
  const angle = median(shafts.map((s) => s.angle)), entry = median(shafts.map((s) => s.entry));
  return {
    angle, entry,
    angleSpread: Math.max(0.12, 1.5 * median(shafts.map((s) => Math.abs(s.angle - angle)))),
    entrySpread: Math.max(25, 1.5 * median(shafts.map((s) => Math.abs(s.entry - entry)))),
  };
}

const MAX_COST = 7;
const FORGET = 6; // cuadros sin verla antes de olvidar dónde estaba

/** Decide cuál tubo es de cada mano, comparando con el escaneo y con el cuadro anterior. */
export function createHands(known) {
  const last = { left: null, right: null }, missed = { left: 0, right: 0 };

  function cost(shaft, hand) {
    if (!shaft) return 0;
    const k = known[hand], p = last[hand];
    let c = Math.abs(shaft.angle - k.angle) / k.angleSpread + (0.5 * Math.abs(shaft.entry - k.entry)) / k.entrySpread;
    if (p) c += Math.abs(shaft.angle - p.angle) / 0.075 + Math.min(3, Math.hypot(shaft.x - p.x, shaft.y - p.y) / 25);
    return c - Math.min(1, shaft.length / 100) - MAX_COST;
  }

  return {
    update(shafts) {
      const options = [null, ...shafts];
      let best = { cost: Infinity };
      for (const left of options) {
        for (const right of options) {
          if (left && left === right) continue;
          const total = cost(left, 'left') + cost(right, 'right');
          if (total < best.cost) best = { cost: total, left, right };
        }
      }
      for (const hand of ['left', 'right']) {
        if (best[hand]) { last[hand] = best[hand]; missed[hand] = 0; }
        else if (++missed[hand] >= FORGET) last[hand] = null;
      }
      return { left: best.left, right: best.right };
    },
  };
}
