import { SHEET } from './calibration.js';

/** Meta provisional: 7.5 s por pase. Se ajusta con tiempos reales. */
export const LEVEL2_TARGET_MS = 90000;
export const MAX_MS = 5 * 60000;
export const CIRCLE_RADIUS = 15;
const PASSES = 12;
const TAKEN = 10;          // se movió esto desde donde descansaba: alguien lo tomó
const STILL = 4;           // menos que esto es temblor de la imagen
const REST_MS = 500;
const SURE_MS = 300;       // lo que debe verse a una sola pinza con el aro para estar seguros
const LOST_MS = 5000;
const MAX_LOST = 2;
const NEAR = 10, FAR = 20; // de la orilla del aro a la punta
const JITTER = 1.5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const other = (hand) => (hand === 'left' ? 'right' : 'left');
const HANDS = ['left', 'right'];

const side = (name, columns) => [30, 75, 120].flatMap((y) => columns.map((x) => ({ x, y, side: name })));
/** Dos columnas de tres por lado. La app los dibuja, así que cualquier hoja sirve. */
export const CIRCLES = { left: side('left', [25, 70]), right: side('right', [130, 175]) };
export const circleNear = (p, radius = CIRCLE_RADIUS) => [...CIRCLES.left, ...CIRCLES.right].find((c) => distance(c, p) <= radius) ?? null;

/**
 * Reglas del nivel 2 (docs/superpowers/specs/2026-12-22-nivel-2-transferencia-design.md).
 * Recibe la posición de los aros y de las puntas, en unidades de la hoja. Con una sola
 * cámara no se ve la altura: solo se marca un error cuando se vio con claridad.
 */
/** `trips`: cuántas veces van y regresan los aros. */
export function createLevel2({ ringRadius, radius = CIRCLE_RADIUS, trips = 1, paceMs = LEVEL2_TARGET_MS / PASSES }) {
  const circleAt = (p) => circleNear(p, radius);
  const near = ringRadius + NEAR, far = ringRadius + FAR;
  const rings = [];
  const lastHand = { left: null, right: null };
  const legs = [];
  let half = 0, errors = 0, over = null, finished = false;
  let startedAt = null, lastT = 0, pausedAt = null, pausedMs = 0;
  let frames = 0, handFrames = 0, heldFrames = 0, heldSeen = 0;

  const phase = () => (half % 2 ? 'back' : 'go');
  const giver = () => (half % 2 ? 'right' : 'left');
  const lost = () => rings.filter((r) => r.status === 'lost').length;
  const passes = () => rings.reduce((sum, r) => sum + r.count, 0);
  /** Los pases de un aro perdido ya no se harán. */
  const total = () => (rings.length ? rings.reduce((sum, r) => sum + r.count
    + (r.status === 'lost' ? 0 : (r.done ? 0 : 1) + (2 * trips - 1 - half)), 0) : PASSES * trips);
  const elapsed = () => (startedAt === null ? 0 : Math.max(0, lastT - startedAt - pausedMs));

  const newRing = (p, t) => ({
    x: p.x, y: p.y, status: 'rest', rest: { x: p.x, y: p.y }, anchor: { x: p.x, y: p.y }, since: t, missing: 0,
    done: false,        // ya pasó en esta mitad del ejercicio
    passed: false,      // pasó, pero quedó fuera de su círculo
    mustReturn: false,  // el pase no valió: hay que regresarlo a su lado
    forgiven: false,    // acaba de reaparecer
    count: 0, grab: null,
  });

  function take(r) {
    r.status = 'moving';
    r.grab = {
      fromCircle: Boolean(circleAt(r.rest)), sole: { left: 0, right: 0 }, touched: { left: false, right: false },
      last: null, lastMs: 0, points: [r.rest], length: 0,
    };
  }

  /** Quién lo trae: solo se anota cuando una está cerca y la otra claramente lejos. */
  function watch(r, dt) {
    const { grab } = r;
    const gap = (hand) => (lastHand[hand] ? distance(lastHand[hand], r) : Infinity);
    for (const hand of HANDS) if (gap(hand) <= near) grab.touched[hand] = true;
    const holder = HANDS.find((hand) => lastHand[hand]?.seen && gap(hand) <= near
      && lastHand[other(hand)]?.seen && gap(other(hand)) >= far);
    if (holder) {
      grab.sole[holder] += dt;
      grab.lastMs = grab.last === holder ? grab.lastMs + dt : dt;
      grab.last = holder;
    } else if (HANDS.some((hand) => !lastHand[hand]?.seen || (hand === other(grab.last) && gap(hand) < far))) {
      grab.last = null; // la otra se acercó o no se ve: ya no es seguro
      grab.lastMs = 0;
    }
    const last = grab.points.at(-1), moved = distance(last, r);
    if (moved >= JITTER) { grab.length += moved; grab.points.push({ x: r.x, y: r.y }); }
  }

  function fail(type, r) {
    errors++;
    return { type, ring: r, giver: giver() };
  }

  /** El aro quedó quieto y sin pinzas cerca: se decide qué pasó. */
  function settle(r) {
    const { grab } = r, from = giver(), to = other(from);
    const circle = circleAt(r), at = circle?.side ?? null;
    const forgiven = r.forgiven;
    const start = r.rest;
    r.status = 'rest';
    r.rest = { x: r.x, y: r.y };
    r.grab = null;
    r.forgiven = false;
    const closeLeg = () => {
      legs.push({ from: start, to: r.rest, points: grab.points, lengthMm: grab.length, straightMm: distance(start, r.rest), hand: from, number: passes() + 1 });
    };
    const deliver = () => {
      closeLeg();
      r.passed = false;
      r.done = true;
      r.count++;
      return { type: 'pass', ring: r };
    };

    if (r.mustReturn) {
      if (at === from) r.mustReturn = false;
      return null;
    }
    if (r.done) {
      if (at === to) return null;
      r.done = false;
      r.count--;
      if (at === from) return null;
      r.passed = true;
      return fail('misplaced', r);
    }
    if (r.passed) {
      if (at === to) return deliver();
      if (at === from) r.passed = false;
      return null;
    }
    if (at === from) return null; // agarre fallido
    const sure = (hand) => grab.last === hand && grab.lastMs >= SURE_MS;
    const skipped = sure(from) || (sure(to) && !grab.touched[from]);
    if (at === to) {
      if (!skipped || forgiven) return deliver();
      r.mustReturn = true;
      return fail('no-pass', r);
    }
    if (forgiven) return null;
    closeLeg();
    const crossed = (r.x > SHEET.width / 2) === (to === 'right');
    if (crossed && grab.touched[to] && grab.touched[from] && !skipped) {
      r.passed = true;
      return fail('misplaced', r);
    }
    return fail('dropped', r);
  }

  function follow(r, seen, t, dt) {
    const events = [];
    if (!seen) {
      if (r.status === 'moving') heldFrames++;
      // Solo se da por perdido si las dos pinzas se ven, lejos de donde estaba.
      const clear = HANDS.every((hand) => lastHand[hand]?.seen && distance(lastHand[hand], r) >= far);
      if (clear && r.status !== 'lost') r.missing += dt;
      if (r.missing < LOST_MS || r.status === 'lost') return events;
      r.status = 'lost';
      errors += 2;
      return [{ type: 'lost', ring: r }];
    }
    r.missing = 0;
    if (r.status === 'lost') {
      errors--;
      r.rest = { x: r.x, y: r.y };
      r.since = t;
      take(r);
      r.forgiven = true;
      events.push({ type: 'found', ring: r });
    }
    if (distance(r, r.anchor) > STILL) { r.anchor = { x: r.x, y: r.y }; r.since = t; }
    if (r.status === 'rest' && distance(r, r.rest) > TAKEN) take(r);
    if (r.status !== 'moving') return events;

    heldFrames++;
    heldSeen++;
    watch(r, dt);
    const { grab } = r, wrong = other(giver());
    if (grab.fromCircle && !r.done && !r.passed && !r.mustReturn && !r.forgiven
      && !grab.touched[giver()] && grab.sole[wrong] >= SURE_MS) {
      r.mustReturn = true;
      events.push(fail('wrong-hand', r));
    }
    // Se usa la última posición conocida: una pinza que salió de la imagen no detiene el juego.
    const alone = HANDS.every((hand) => !lastHand[hand] || distance(lastHand[hand], r) > near);
    if (alone && t - r.since >= REST_MS) {
      const event = settle(r);
      if (event) events.push(event);
    }
    return events;
  }

  return {
    update({ rings: observed, hands }, t) {
      if (finished || over || pausedAt !== null) return [];
      if (startedAt === null) {
        startedAt = lastT = t;
        rings.push(...observed.map((p) => newRing(p, t)));
      }
      const dt = Math.min(200, t - lastT);
      lastT = t;
      frames++;
      if (hands.left || hands.right) handFrames++;
      for (const hand of HANDS) {
        if (hands[hand]) lastHand[hand] = { x: hands[hand].x, y: hands[hand].y, seen: true };
        else if (lastHand[hand]) lastHand[hand].seen = false;
      }
      const events = rings.flatMap((r, i) => {
        const o = observed[i];
        if (o.seen) { r.x = o.x; r.y = o.y; }
        return follow(r, o.seen, t, dt);
      });
      if (lost() >= MAX_LOST) over = 'lost';
      else if (elapsed() > MAX_MS * trips) over = 'time';
      if (over) return [...events, { type: 'over' }];
      if (rings.every((r) => r.done || r.status === 'lost')) {
        if (half === 2 * trips - 1) {
          finished = true;
          events.push({ type: 'finished' });
        } else {
          half++;
          for (const r of rings) r.done = false;
          events.push({ type: 'turn' });
        }
      }
      return events;
    },
    pause(t) { if (pausedAt === null && !finished) pausedAt = t; },
    resume(t) {
      if (pausedAt === null) return;
      if (startedAt !== null) { pausedMs += t - pausedAt; lastT = t; }
      for (const r of rings) r.since = t;
      pausedAt = null;
    },
    state: () => ({
      phase: phase(), giver: giver(), errors, finished, over, passes: passes(), total: total(), legs,
      elapsedMs: elapsed(),
      targetMs: paceMs * total(),
      pathMm: legs.reduce((sum, l) => sum + l.lengthMm, 0),
      idealMm: legs.reduce((sum, l) => sum + l.straightMm, 0),
      rings: rings.map(({ x, y, status, done, mustReturn }) => ({ x, y, status, done, mustReturn })),
      /** Lo que se alcanzó a ver: alguna pinza, y el aro que se está moviendo. */
      visible: Math.min(frames ? handFrames / frames : 1, heldFrames ? heldSeen / heldFrames : 1),
    }),
  };
}
