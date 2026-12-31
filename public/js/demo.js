import { computeHomography, applyHomography, invert } from './calibration.js';
import { CIRCLES } from './level2.js';

const WIDTH = 1280, HEIGHT = 720;
const CORNERS = [{ x: 260, y: 90 }, { x: 1020, y: 90 }, { x: 1110, y: 650 }, { x: 170, y: 650 }];
const SHAFTS = { left: '#6d7174', right: '#26292b' }; // una metálica y una negra
const SPEED_MM_S = 90;
const RING = { color: '#e0662b', radius: 9, band: 4 };
const HOMES = { left: { x: 45, y: 135 }, right: { x: 155, y: 135 } };
const MIDDLE = { left: { x: 97, y: 75 }, right: { x: 103, y: 75 } };
const ORIGINS = { left: { x: 330, y: HEIGHT + 60 }, right: { x: 950, y: HEIGHT + 60 } }; // por donde entra cada tubo
const COVER = 90; // píxeles: más cerca que esto, una pinza tapa la punta de la otra
const TURN_MS = 1200; // espera a que el último aro quede quieto antes de regresar

/** Sustituye a la cámara: una hoja y dos pinzas que van solas al blanco. */
export function createDemo() {
  const toPixels = invert(computeHomography(CORNERS));
  const tips = { left: { x: 60, y: 75 }, right: { x: 140, y: 75 } };
  let lastT = null;

  /** Para el escaneo y la prueba: cada pinza da vueltas alrededor de su lugar. */
  function wander(t, dt) {
    for (const [hand, x, turn] of [['left', 60, 1], ['right', 140, -1]]) {
      const a = (turn * t) / 600;
      approach(tips[hand], { x: x + 25 * Math.cos(a), y: 75 + 25 * Math.sin(a) }, dt);
    }
  }

  function approach(tip, goal, dt) {
    const dx = goal.x - tip.x, dy = goal.y - tip.y, d = Math.hypot(dx, dy);
    const step = Math.min(d, SPEED_MM_S * dt);
    if (d > 0) { tip.x += (dx / d) * step; tip.y += (dy / d) * step; }
  }

  let rings = null, passes = null;

  /** Transferencia: una pinza por aro toma, lleva al centro, entrega y se aparta. */
  function* transfer() {
    for (let half = 0; ; half++) { // el juego decide cuántas vueltas son
      const [giver, receiver] = half % 2 ? ['right', 'left'] : ['left', 'right'];
      for (let i = 0; i < rings.length; i++) {
        yield { [giver]: rings[i], [receiver]: HOMES[receiver] };
        yield { [giver]: MIDDLE[giver], [receiver]: HOMES[receiver], holder: giver, ring: i };
        yield { [receiver]: MIDDLE[receiver], holder: giver, ring: i };
        yield { [giver]: HOMES[giver], holder: receiver, ring: i };
        yield { [receiver]: CIRCLES[receiver][i], holder: receiver, ring: i };
        yield { [receiver]: HOMES[receiver] };
      }
      yield { ...HOMES, wait: TURN_MS };
    }
  }
  let step = null, waited = 0;
  function pass(dt) {
    step ??= { ...passes.next().value };
    waited += dt * 1000;
    let arrived = waited >= (step.wait ?? 0);
    for (const hand of ['left', 'right']) {
      if (!step[hand]) continue;
      const goal = { x: step[hand].x, y: step[hand].y };
      approach(tips[hand], goal, dt);
      if (Math.hypot(goal.x - tips[hand].x, goal.y - tips[hand].y) > 0.5) arrived = false;
    }
    if (step.holder) Object.assign(rings[step.ring], tips[step.holder]);
    if (arrived) { step = null; waited = 0; }
  }

  /** Si el tubo de una pasa junto a la punta de la otra: así el seguimiento no distingue las puntas. */
  function covers(hand, other) {
    const a = applyHomography(toPixels, tips[hand]), b = ORIGINS[hand], p = applyHomography(toPixels, tips[other]);
    const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(p.x - a.x - k * dx, p.y - a.y - k * dy) < COVER;
  }

  function move(t, goals, { wander: wandering, passing, playing }) {
    const dt = lastT === null ? 0 : Math.min(100, t - lastT) / 1000;
    lastT = t;
    if (passing) pass(dt);
    else if (wandering) wander(t, dt);
    else if (playing) {
      for (const hand in goals) approach(tips[hand], goals[hand], dt);
      const [busy, ...others] = Object.keys(goals);
      if (!busy || others.length) return;
      const idle = busy === 'left' ? 'right' : 'left';
      if (covers(idle, busy) || covers(busy, idle)) approach(tips[idle], HOMES[idle], dt);
    }
  }

  return {
    width: WIDTH,
    height: HEIGHT,
    corners: CORNERS,
    /** Pone los seis aros en su lugar y devuelve dónde se toca uno. */
    placeRings() {
      rings = CIRCLES.left.map(({ x, y }) => ({ x, y }));
      passes = transfer();
      step = null;
      return applyHomography(toPixels, rings[0]);
    },
    removeRings() { rings = null; },
    draw(ctx, t, { goals, visible, ...how }) {
      move(t, goals, how);
      ctx.fillStyle = '#4a3431';
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.fillStyle = '#e9e6e0';
      ctx.beginPath();
      ctx.moveTo(210, 50); ctx.lineTo(1070, 50); ctx.lineTo(1180, 695); ctx.lineTo(100, 695);
      ctx.fill();
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 4;
      for (const { x, y } of CORNERS) {
        ctx.beginPath();
        ctx.moveTo(x - 16, y); ctx.lineTo(x + 16, y);
        ctx.moveTo(x, y - 16); ctx.lineTo(x, y + 16);
        ctx.stroke();
      }
      for (const ring of rings ?? []) {
        const edge = (radius) => {
          for (let i = 0; i <= 24; i++) {
            const a = (i / 24) * 2 * Math.PI;
            const p = applyHomography(toPixels, { x: ring.x + Math.cos(a) * radius, y: ring.y + Math.sin(a) * radius });
            if (i) ctx.lineTo(p.x, p.y);
            else ctx.moveTo(p.x, p.y);
          }
        };
        ctx.beginPath();
        edge(RING.radius);
        edge(RING.radius - RING.band);
        ctx.fillStyle = RING.color;
        ctx.fill('evenodd');
      }
      for (const hand in ORIGINS) {
        if (!visible[hand]) continue;
        const p = applyHomography(toPixels, tips[hand]);
        const origin = ORIGINS[hand], angle = Math.atan2(origin.y - p.y, origin.x - p.x);
        const along = (d) => [p.x + Math.cos(angle) * d, p.y + Math.sin(angle) * d];
        ctx.lineCap = 'butt';
        ctx.lineWidth = 24;
        ctx.strokeStyle = SHAFTS[hand];
        ctx.beginPath(); ctx.moveTo(...along(40)); ctx.lineTo(origin.x, origin.y); ctx.stroke();
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#55595c';
        ctx.beginPath(); ctx.moveTo(...along(0)); ctx.lineTo(...along(42)); ctx.stroke();
      }
    },
  };
}
