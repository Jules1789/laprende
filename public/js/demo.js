import { computeHomography, applyHomography, invert } from './calibration.js';

const WIDTH = 1280, HEIGHT = 720;
const CORNERS = [{ x: 260, y: 90 }, { x: 1020, y: 90 }, { x: 1110, y: 650 }, { x: 170, y: 650 }];
const SHAFTS = { left: '#6d7174', right: '#26292b' }; // una metálica y una negra
const SPEED_MM_S = 90;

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

  function move(t, target, wandering) {
    const dt = lastT === null ? 0 : Math.min(100, t - lastT) / 1000;
    lastT = t;
    if (wandering) wander(t, dt);
    else if (target) approach(tips[target.hand], target, dt);
  }

  return {
    width: WIDTH,
    height: HEIGHT,
    corners: CORNERS,
    draw(ctx, t, { target, visible, wander: wandering }) {
      move(t, target, wandering);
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
      for (const [hand, originX] of [['left', 330], ['right', 950]]) {
        if (!visible[hand]) continue;
        const p = applyHomography(toPixels, tips[hand]);
        const angle = Math.atan2(HEIGHT + 60 - p.y, originX - p.x);
        const along = (d) => [p.x + Math.cos(angle) * d, p.y + Math.sin(angle) * d];
        ctx.lineCap = 'butt';
        ctx.lineWidth = 24;
        ctx.strokeStyle = SHAFTS[hand];
        ctx.beginPath(); ctx.moveTo(...along(40)); ctx.lineTo(originX, HEIGHT + 60); ctx.stroke();
        ctx.lineWidth = 12;
        ctx.strokeStyle = '#55595c';
        ctx.beginPath(); ctx.moveTo(...along(0)); ctx.lineTo(...along(42)); ctx.stroke();
      }
    },
  };
}
