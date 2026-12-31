import { createClock } from './clock.js';
import { createLinger } from './linger.js';
import { createTrail } from './trail.js';
import { CELL, VESSEL_HALF, distanceTo } from './tissue.js';

const BRUSH = 7, PEEL_MS = 200;        // lo que abarca la punta y lo que debe quedarse
const ENOUGH = 0.95;
const FAULT_MS = 200, STOP_MS = 500, STOP_RADIUS = 8, LOST_MS = 200, RUB_MS = 1500;
const CLEAR = 3, CLEAR_MS = 200;       // para dar por retirada la punta: separarse un poco y sostenerlo
const CLEARANCE = 6;                   // la demostración pasa así de lejos del vaso
const HANDS = ['left', 'right'];
const TISSUE = 'rgb(240 214 140 / .8)', VESSEL = '#b3372f';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Despega: retirar el tejido despacio, sin entrar al vaso. */
export function createLevel10(fields) {
  const clock = createClock(), trail = createTrail(), stop = createLinger(STOP_MS);
  // `inside`: ya estaba en el vaso cuando empezó a contar; hasta que se retire no se le marca otro error.
  const hand = () => ({ at: null, lastSeen: -Infinity, inside: true, enter: createLinger(FAULT_MS), leave: createLinger(CLEAR_MS), rubbing: 0 });
  const tips = { left: hand(), right: hand() };
  let index = 0, work = [], left = 0, bleed = null, errors = 0, idealMm = 0, frames = 0, seen = 0, ways = null;
  const finished = () => index >= fields.length;
  const forgive = () => { for (const h of HANDS) { tips[h].inside = true; tips[h].enter.reset(); tips[h].leave.reset(); tips[h].rubbing = 0; } };
  const pending = (i) => work[i] < PEEL_MS;
  const cleared = () => (finished() ? 1 : 1 - left / work.length);
  function open() {
    work = fields[index].cells.map(() => 0);
    left = work.length;
    ways = null;
    forgive();
  }
  open();

  const remains = (h) => fields[index].cells.some((c, i) => c.hand === h && pending(i));
  const needs = () => {
    if (finished()) return [];
    if (bleed) return [bleed.hand];
    const both = HANDS.filter(remains);
    return both.length === 1 ? both : [];
  };

  function peel(h, step) {
    const tip = tips[h];
    let over = false, removed = false;
    fields[index].cells.forEach((c, i) => {
      if (c.hand !== h || !pending(i) || distance(c, tip.at) > BRUSH) return;
      over = true;
      work[i] += step;
      if (!pending(i)) { removed = true; left--; }
    });
    tip.rubbing = removed ? 0 : tip.rubbing + (over ? step : 0);
  }

  /** Rutas de la demostración: puntos cada CELL que no pasan cerca de un vaso. */
  function network() {
    const open = new Set(), columns = 41, rows = 28;
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      if (fields[index].vessels.every((v) => distanceTo({ x: 20 + CELL * c, y: 20 + CELL * r }, v) >= CLEARANCE)) open.add(r * columns + c);
    }
    const cells = new Map(fields[index].cells.map((c, i) => [((c.y - 20) / CELL) * columns + (c.x - 20) / CELL, i]));
    return { open, columns, rows, cells, point: (n) => ({ x: 20 + CELL * (n % columns), y: 20 + CELL * Math.floor(n / columns) }) };
  }
  function nextFor(h) {
    ways ??= network();
    const { open, columns, rows, cells, point } = ways, { at } = tips[h];
    const wanted = (n) => cells.has(n) && pending(cells.get(n)) && fields[index].cells[cells.get(n)].hand === h;
    const nearest = (list) => list.reduce((a, b) => (distance(point(b), at) < distance(point(a), at) ? b : a));
    const under = Math.round((at.y - 20) / CELL) * columns + Math.round((at.x - 20) / CELL);
    const start = open.has(under) ? under : nearest([...open]), before = new Map([[start, null]]), queue = [start];
    for (const n of queue) {
      if (wanted(n)) {
        const path = [n];
        while (before.get(path[0]) !== null) path.unshift(before.get(path[0]));
        return point(path[Math.min(path.length - 1, 2)]);
      }
      const c = n % columns, r = Math.floor(n / columns);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const next = (r + dy) * columns + c + dx;
        if (c + dx < 0 || c + dx >= columns || r + dy < 0 || r + dy >= rows || !open.has(next) || before.has(next)) continue;
        before.set(next, n);
        queue.push(next);
      }
    }
    return point(nearest([...cells.keys()].filter(wanted))); // quedó del otro lado: cruza directo
  }

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      const needed = needs();
      frames++;
      if (needed.length ? hands[needed[0]] : hands.left || hands.right) seen++;
      trail.add(hands, t);
      for (const h of HANDS) {
        const tip = tips[h];
        if (!hands[h]) continue;
        if (t - tip.lastSeen > LOST_MS) { tip.inside = true; tip.enter.reset(); tip.leave.reset(); } // no se vio cómo llegó ahí
        tip.at = hands[h];
        tip.lastSeen = t;
      }
      if (bleed) {
        const p = hands[bleed.hand];
        if (!p || !stop.update(distance(p, bleed) <= STOP_RADIUS, step)) return [];
        bleed = null;
        stop.reset();
        forgive();
        return [{ type: 'stopped', sound: 'hit', notice: 'Dejó de sangrar. Sigue con el tejido.' }];
      }
      const { vessels, cells } = fields[index];
      for (const h of HANDS) {
        if (!hands[h]) continue;
        const tip = tips[h], away = Math.min(...vessels.map((v) => distanceTo(tip.at, v))) - VESSEL_HALF;
        if (tip.leave.update(away >= CLEAR, step)) tip.inside = false; // el temblor no cuenta como salir
        if (tip.enter.update(away < 0 && !tip.inside, step)) {
          errors++;
          bleed = { x: tip.at.x, y: tip.at.y, hand: h };
          trail.fault(tip.at);
          stop.reset();
          return [{ type: 'bleed', sound: 'wrong', bad: true, notice: 'Tocaste el vaso. Sostén la misma punta sobre el sangrado.' }];
        }
        peel(h, step);
      }
      if (cleared() < ENOUGH) return [];
      idealMm += 80 + 1.6 * cells.length;
      index++;
      const events = [{ type: 'field', sound: 'hit', at: { x: 100, y: 75 }, text: '¡Limpio!' }];
      if (finished()) return [...events, { type: 'finished' }];
      trail.next();
      open();
      return events;
    },
    pause(t) { clock.pause(t); },
    resume(t) { clock.resume(t); stop.reset(); forgive(); },
    state() {
      const shown = trail.featured();
      return {
        index, total: fields.length, errors, pathMm: trail.pathMm(), idealMm, cleared: cleared(), bleed,
        lanes: fields[shown].vessels.map((points) => ({ points, vessel: true })), ...trail.stages()[shown],
        elapsedMs: clock.elapsed(), finished: finished(), visible: frames ? seen / frames : 1,
      };
    },
    needs,
    hud: () => `Campos ${index}/${fields.length} · ${Math.min(100, Math.floor((100 * cleared()) / ENOUGH))} %`,
    prompt() {
      if (finished()) return '';
      if (bleed) return 'Sostén la misma punta sobre el sangrado.';
      if (HANDS.some((h) => tips[h].rubbing >= RUB_MS)) return 'Más despacio: deja que el tejido se desprenda.';
      return index === 0 && left === work.length ? 'Pasa cada punta despacio sobre su tejido, sin tocar el vaso.' : '';
    },
    hint() {
      if (finished()) return {};
      if (bleed) return { [bleed.hand]: bleed };
      return Object.fromEntries(HANDS.filter(remains).map((h) => [h, tips[h].at ? nextFor(h) : fields[index].cells.find((c, i) => c.hand === h && pending(i))]));
    },
    draw(pen) {
      if (finished()) return;
      const { vessels, cells } = fields[index], beat = 8 + Math.sin((2 * Math.PI * clock.elapsed()) / 900);
      for (const v of vessels) pen.line(v, { width: beat + 2, color: 'rgb(60 10 10 / .55)' });
      for (const v of vessels) pen.line(v, { width: beat, color: VESSEL });
      let run = null;
      const flush = () => { if (run) pen.line([{ x: run.from - 0.6, y: run.y }, { x: run.to + 0.6, y: run.y }], { width: CELL + 0.6, color: TISSUE }); run = null; };
      cells.forEach((c, i) => {
        if (!pending(i)) return;
        if (run && run.y === c.y && run.to + CELL === c.x) run.to = c.x;
        else { flush(); run = { y: c.y, from: c.x, to: c.x }; }
      });
      flush();
      for (const h of HANDS) {
        const mine = cells.filter((c, i) => c.hand === h && pending(i));
        if (!mine.length) continue;
        const middle = { x: mine.reduce((s, c) => s + c.x, 0) / mine.length, y: mine.reduce((s, c) => s + c.y, 0) / mine.length };
        // Sobre su tejido, aunque el centro caiga en lo que ya se retiró.
        pen.text(h === 'left' ? 'I' : 'D', mine.reduce((a, b) => (distance(b, middle) < distance(a, middle) ? b : a)), 40, { color: pen.hand(h) });
      }
      if (!bleed) return;
      pen.circle(bleed, STOP_RADIUS, { fill: 'rgb(200 20 20 / .75)', stroke: pen.hand(bleed.hand), width: 7 });
      if (stop.progress()) pen.circle(bleed, STOP_RADIUS + 3, { stroke: pen.mark, width: 9, fraction: stop.progress() });
    },
  };
}
