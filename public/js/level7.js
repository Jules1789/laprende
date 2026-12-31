import { createClock } from './clock.js';
import { createLinger } from './linger.js';
import { createTrail } from './trail.js';

const BALL = 5;            // radio de la pelota
const REACH = 9;           // distancia a la que la punta ya la empuja
const NEAR = 6;            // a esta distancia de un nodo ya cuenta como punto de control
const FALL_MS = 200, LOST_MS = 200;
const HANDS = ['left', 'right'];

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const toward = (a, b, d) => {
  const length = distance(a, b) || 1;
  return { x: a.x + ((b.x - a.x) * d) / length, y: a.y + ((b.y - a.y) * d) / length };
};

/** El punto de un tramo más cercano a `p`. */
function onSegment(p, [a, b]) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
  return { x: a.x + k * dx, y: a.y + k * dy };
}

const corridors = ({ path, holes }) => [
  ...path.slice(1).map((p, i) => [path[i], p]),
  ...holes.map(({ from, at }) => [from, at]),
];
function idealOf({ path }) {
  const turns = path.slice(2).filter((p, i) => p.x !== path[i].x && p.y !== path[i].y).length;
  return 120 + 35 * (path.length - 1) + 25 * turns; // acercarse, avanzar y rodearla en cada vuelta
}

/** Empuja la pelota: dos puntas la llevan por el laberinto sin que caiga en un hoyo. */
export function createLevel7(mazes, { half = 12 } = {}) {
  const clock = createClock(), trail = createTrail(), falling = createLinger(FALL_MS);
  const slack = half - BALL; // lo que el centro de la pelota puede apartarse del eje del pasillo
  const ways = mazes.map(corridors);
  const hand = () => ({ recent: [], at: null, lastSeen: -Infinity, free: false });
  const tips = { left: hand(), right: hand() };
  let index = 0, ball = { ...mazes[0].path[0] }, reached = 0, aim = 1, moved = false;
  let errors = 0, idealMm = 0, frames = 0, seen = 0;
  const finished = () => index >= mazes.length;
  /** Nadie la empuja hasta que cada punta se haya visto sin tocarla. */
  const release = () => { for (const h of HANDS) { tips[h].free = false; tips[h].at = null; } };

  function place(node) {
    ball = { ...mazes[index].path[node] };
    reached = node;
    aim = node + 1;
    falling.reset();
    release();
  }

  /** Mueve la pelota de a poco: resbala por las paredes y nunca salta a otro pasillo. */
  function push(to) {
    const { path } = mazes[index], way = ways[index];
    for (let left = distance(ball, to); left > 1e-6; left -= 1) {
      const next = toward(ball, to, Math.min(1, left));
      let best = null;
      way.forEach((segment, i) => {
        const at = onSegment(next, segment), d = distance(at, next);
        if (!best || d < best.d) best = { at, d, i };
      });
      ball = best.d <= slack ? next : toward(best.at, next, slack);
      if (best.i < path.length - 1) reached = Math.max(reached, best.i);
      if (distance(ball, path[reached + 1] ?? ball) <= NEAR) reached = Math.min(path.length - 1, reached + 1);
      if (aim < path.length - 1 && distance(ball, path[aim]) < 2.5) aim++;
      moved = true;
    }
  }

  function follow(tip, p, t) {
    if (t - tip.lastSeen > LOST_MS) { tip.recent = []; tip.at = null; tip.free = false; }
    tip.lastSeen = t;
    tip.recent = [...tip.recent, p].slice(-3);
    // La mediana ignora un brinco de un solo cuadro.
    const next = { x: median(tip.recent.map((q) => q.x)), y: median(tip.recent.map((q) => q.y)) };
    let at = tip.at ?? next;
    for (let left = distance(at, next); ; left -= 1) {
      at = left > 1 ? toward(at, next, 1) : next;
      const d = distance(at, ball);
      if (d >= REACH) tip.free = true;
      else if (tip.free && d > 0) push(toward(at, ball, REACH));
      if (left <= 1) break;
    }
    tip.at = next;
  }

  const working = () => (index % 2 ? 'right' : 'left');

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      frames++;
      if (hands.left || hands.right) seen++;
      trail.add(hands, t);
      for (const h of HANDS) if (hands[h]) follow(tips[h], hands[h], t);
      const { path, holes } = mazes[index];
      const hole = holes.find(({ at }) => distance(at, ball) <= slack + 0.5);
      if (falling.update(Boolean(hole), step)) {
        errors++;
        trail.fault(hole.at);
        place(reached);
        return [{ type: 'fell', sound: 'wrong', bad: true, notice: 'Cayó en un hoyo. Sigue desde donde reapareció.' }];
      }
      if (distance(ball, path.at(-1)) > slack + 1) return [];
      const events = [{ type: 'maze', sound: 'hit', at: path.at(-1), text: '¡Bien!' }];
      idealMm += idealOf(mazes[index]);
      index++;
      moved = false;
      if (finished()) return [...events, { type: 'finished' }];
      trail.next();
      place(0);
      return events;
    },
    pause(t) { clock.pause(t); },
    resume(t) { clock.resume(t); falling.reset(); release(); }, // en la pausa la pinza pudo quedar encima
    state() {
      const shown = trail.featured();
      return {
        index, total: mazes.length, errors, pathMm: trail.pathMm(), idealMm, ball: finished() ? null : ball,
        lanes: ways[shown].map((points) => ({ points })), ...trail.stages()[shown],
        elapsedMs: clock.elapsed(), finished: finished(), visible: frames ? seen / frames : 1,
      };
    },
    needs: () => [], // sirve cualquiera de las dos
    hud: () => `Laberintos ${index}/${mazes.length}`,
    prompt() {
      if (finished()) return '';
      if (HANDS.some((h) => tips[h].at && !tips[h].free)) return 'Aparta la punta de la pelota y vuelve a empujar.';
      return moved ? '' : 'Empuja la pelota hasta la meta.';
    },
    /** Para la demostración: rodea la pelota y la empuja desde el lado contrario a donde va. */
    hint() {
      if (finished()) return {};
      const h = working(), goal = mazes[index].path[aim], tip = tips[h].at;
      const behind = Math.atan2(ball.y - goal.y, ball.x - goal.x);
      const from = (angle, d) => ({ x: ball.x + d * Math.cos(angle), y: ball.y + d * Math.sin(angle) });
      if (!tip) return { [h]: from(behind, 14) };
      const angle = Math.atan2(tip.y - ball.y, tip.x - ball.x);
      const turn = Math.atan2(Math.sin(behind - angle), Math.cos(behind - angle)), most = (40 * Math.PI) / 180;
      if (Math.abs(turn) < 0.35 && tips[h].free) return { [h]: { x: goal.x + REACH * Math.cos(behind), y: goal.y + REACH * Math.sin(behind) } };
      return { [h]: from(angle + Math.max(-most, Math.min(most, turn)), 14) };
    },
    draw(pen) {
      if (finished()) return;
      const { path, holes } = mazes[index], end = path.at(-1);
      for (const way of ways[index]) pen.line(way, { width: 2 * half + 2, color: '#2a2438' });
      for (const way of ways[index]) pen.line(way, { width: 2 * half - 1, color: '#d9dbe4' });
      for (const { at } of holes) pen.circle(at, half - 3, { fill: '#0d0a16' });
      pen.circle(end, half - 1.5, { stroke: pen.mark, width: 6 });
      pen.text('Meta', end, 24);
      pen.circle(ball, BALL, { fill: '#fff', stroke: '#1c1730', width: 5 });
    },
  };
}
