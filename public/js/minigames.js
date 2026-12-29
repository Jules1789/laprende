import { createClock } from './clock.js';
import { ramp } from './grades.js';

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const HANDS = ['left', 'right'];
const LETTERS = { left: 'I', right: 'D' };
const BLOOD = 'rgb(196 32 42 / .75)', GERM = '#8a7a1f';

/** Azar repetible: en el torneo todos reciben el mismo juego. */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lo común: reloj, puntos que nunca bajan de cero y final. */
function createGame(durationMs, { play, prompt = () => '', hint, draw, extra = () => ({}), needs = () => [] }) {
  const clock = createClock();
  let points = 0, finished = false;
  const add = (n) => { points = Math.max(0, points + n); };
  return {
    update(hands, t) {
      if (finished) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      const events = play({ hands, step, elapsed: clock.elapsed(), add });
      if (clock.elapsed() >= durationMs) { finished = true; events.push({ type: 'finished', sound: 'go' }); }
      return events;
    },
    pause: clock.pause,
    resume: clock.resume,
    state: () => ({ points, finished, elapsedMs: clock.elapsed(), leftMs: Math.max(0, durationMs - clock.elapsed()), ...extra() }),
    hud: () => `Puntos ${points}`,
    prompt, hint, draw, needs,
  };
}
const gain = (at, n) => ({ type: 'point', sound: 'hit', at, text: `+${n}` });

function bubbles(random, grade) {
  const BUBBLE = ramp(9, 7, grade, 0.5), GERM_SHARE = ramp(0.18, 0.36, grade, 0.02);
  const rise = ramp(24, 38, grade), wait = ramp(1000, 650, grade);
  let items = [], next = 0;
  const near = (p, b) => p && distance(p, b) <= BUBBLE + 4;
  return createGame(30000, {
    play({ hands, step, elapsed, add }) {
      const events = [], pace = elapsed / 30000;
      if (elapsed >= next) {
        const germ = random() < GERM_SHARE, hand = random() < 0.5 ? 'left' : 'right';
        // Cada letra sale más por su lado, pero no siempre.
        const x = 25 + 105 * random() + (hand === 'right' ? 45 : 0);
        items.push({ kind: germ ? 'germ' : hand, x, base: x, y: 160, sway: 6.28 * random(), speed: rise + 20 * pace + 8 * random() });
        next = elapsed + wait * (1 - 0.4 * pace);
      }
      items = items.filter((b) => {
        b.y -= (b.speed * step) / 1000;
        b.x = b.base + 5 * Math.sin(b.sway + b.y / 14);
        if (b.kind === 'germ' ? HANDS.some((h) => near(hands[h], b)) : near(hands[b.kind], b)) {
          const at = { x: b.x, y: b.y };
          if (b.kind === 'germ') { add(-2); events.push({ type: 'bad', sound: 'wrong', at, text: '−2', bad: true }); }
          else { add(1); events.push(gain(at, 1)); }
          return false;
        }
        return b.y > -12;
      });
      return events;
    },
    extra: () => ({ items: items.map(({ kind, x, y }) => ({ kind, x, y })) }),
    hint() {
      const goals = {};
      for (const hand of HANDS) {
        const mine = items.filter((b) => b.kind === hand && b.y < 140 && b.y > 5 && items.every((g) => g.kind !== 'germ' || distance(g, b) > 25));
        const lowest = mine.sort((a, b) => a.y - b.y)[0];
        if (lowest) goals[hand] = { x: lowest.x, y: lowest.y };
      }
      return goals;
    },
    draw(pen) {
      for (const b of items) {
        if (b.kind === 'germ') {
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4, tip = (r) => ({ x: b.x + r * Math.cos(a), y: b.y + r * Math.sin(a) });
            pen.line([tip(BUBBLE - 2), tip(BUBBLE + 3)], { width: 2, color: GERM });
          }
          pen.circle(b, BUBBLE - 1, { fill: GERM, stroke: '#1c1730', width: 3 });
          pen.text('✕', b, 30);
        } else {
          pen.circle(b, BUBBLE, { fill: 'rgb(255 255 255 / .35)', stroke: pen.hand(b.kind), width: 6 });
          pen.text(LETTERS[b.kind], b, 32);
        }
      }
    },
  });
}

function bleeding(random, grade) {
  const SPOT = { from: 6, to: 17, lifeMs: ramp(5000, 3400, grade), sealMs: ramp(400, 700, grade), most: ramp(3, 5, grade) };
  const wait = ramp(1500, 1000, grade);
  let items = [], next = 0;
  const radius = (b) => SPOT.from + ((SPOT.to - SPOT.from) * b.age) / SPOT.lifeMs;
  return createGame(30000, {
    play({ hands, step, elapsed, add }) {
      const events = [];
      if (elapsed >= next && items.length < SPOT.most) {
        let p;
        do p = { x: 25 + 150 * random(), y: 25 + 100 * random() }; while (items.some((b) => distance(b, p) < 40));
        items.push({ ...p, age: 0, heat: 0 });
        next = elapsed + wait * (1 - 0.4 * (elapsed / 30000));
      }
      items = items.filter((b) => {
        b.age += step;
        const touched = HANDS.some((h) => hands[h] && distance(hands[h], b) <= Math.max(10, radius(b)));
        b.heat = touched ? b.heat + step : Math.max(0, b.heat - 2 * step);
        const at = { x: b.x, y: b.y };
        if (b.heat >= SPOT.sealMs) {
          const n = b.age < SPOT.lifeMs / 2 ? 2 : 1;
          add(n);
          events.push(gain(at, n));
          return false;
        }
        if (b.age < SPOT.lifeMs) return true;
        add(-1);
        events.push({ type: 'bad', sound: 'wrong', at, text: '−1', bad: true });
        return false;
      });
      return events;
    },
    extra: () => ({ items: items.map((b) => ({ x: b.x, y: b.y, age: b.age })) }),
    hint() {
      const goals = {}, [first, second] = [...items].sort((a, b) => b.age - a.age);
      if (first) goals[first.x < 100 ? 'left' : 'right'] = first;
      if (second) goals[goals.left ? 'right' : 'left'] = second;
      return goals;
    },
    draw(pen) {
      for (const b of items) {
        const r = radius(b);
        pen.circle(b, r, { fill: BLOOD, stroke: '#5c0b10', width: 4 });
        pen.circle({ x: b.x - r / 3, y: b.y - r / 3 }, r / 5, { fill: 'rgb(255 255 255 / .6)' });
        if (b.heat) pen.circle(b, r + 3, { stroke: '#fff', width: 8, fraction: Math.min(1, b.heat / SPOT.sealMs) });
      }
    },
  });
}

const PADS = [
  { hand: 'left', x: 35, y: 35 }, { hand: 'left', x: 75, y: 75 }, { hand: 'left', x: 35, y: 115 },
  { hand: 'right', x: 165, y: 35 }, { hand: 'right', x: 125, y: 75 }, { hand: 'right', x: 165, y: 115 },
];
const TOUCH_MS = 150, REST_MS = 400;
function memory(random, grade) {
  const PAD_RADIUS = ramp(14, 11, grade, 0.5), shortest = ramp(2, 5, grade), tempo = ramp(1, 0.65, grade, 0.01);
  let sequence = [], phase = 'show', time = -600, index = 0, flash = null;
  const inside = { left: null, right: null }; // { pad, ms, used }
  /** Cada mano cambia siempre de luz: así repetir la misma no se confunde con quedarse quieta. */
  function grow(length) {
    while (sequence.length < length) {
      const hand = random() < 0.5 ? 'left' : 'right', last = sequence.findLast((p) => p.hand === hand);
      const free = PADS.filter((p) => p.hand === hand && p !== last);
      sequence.push(free[Math.floor(random() * free.length)]);
    }
  }
  function show(length, again) {
    if (again) sequence = [];
    grow(length);
    phase = 'show';
    time = -700;
    index = 0;
  }
  show(shortest, true);
  const beat = () => Math.max(300, tempo * Math.max(420, 750 - 50 * sequence.length));
  const lit = () => {
    if (phase !== 'show' || time < 0) return null;
    return time % beat() < 0.7 * beat() ? sequence[Math.floor(time / beat())] ?? null : null;
  };
  return createGame(45000, {
    play({ hands, step, add }) {
      const events = [];
      if (flash && (flash.ms -= step) <= 0) flash = null;
      for (const hand of HANDS) {
        const pad = hands[hand] ? PADS.find((p) => p.hand === hand && distance(p, hands[hand]) <= PAD_RADIUS) ?? null : inside[hand]?.pad ?? null;
        if (!pad) inside[hand] = null;
        else if (inside[hand]?.pad !== pad) inside[hand] = { pad, ms: 0, used: false, resting: phase === 'show' };
        else inside[hand].ms += step;
      }
      if (phase === 'show') {
        const before = lit();
        time += step;
        if (lit() && lit() !== before) events.push({ type: 'light', sound: `pad${PADS.indexOf(lit())}` });
        if (time >= beat() * sequence.length) {
          phase = 'repeat';
          // Lo que ya estaba encima no cuenta como error; solo sirve si es la luz que sigue.
          for (const hand of HANDS) if (inside[hand]) Object.assign(inside[hand], { ms: 0, used: false, resting: true });
        }
        return events;
      }
      for (const hand of HANDS) {
        const on = inside[hand];
        if (!on || on.used || on.ms < (on.resting ? REST_MS : TOUCH_MS)) continue;
        const right = on.pad === sequence[index];
        if (!right && on.resting) continue;
        on.used = true;
        flash = { pad: on.pad, ms: 250, bad: !right };
        if (!right) {
          events.push({ type: 'bad', sound: 'wrong', at: on.pad, text: 'No', bad: true });
          show(Math.max(shortest, sequence.length - 1), true);
          return events;
        }
        events.push({ type: 'pad', sound: `pad${PADS.indexOf(on.pad)}` });
        if (++index < sequence.length) continue;
        add(sequence.length);
        events.push(gain(on.pad, sequence.length));
        show(sequence.length + 1, false);
        return events;
      }
      return events;
    },
    extra: () => ({ phase, pads: PADS, length: sequence.length, expected: phase === 'repeat' ? sequence[index] : null }),
    prompt: () => (phase === 'show' ? 'Mira la secuencia.' : `Repítela: ${index} de ${sequence.length}`),
    hint() {
      const next = phase === 'repeat' ? sequence[index] : null;
      return next ? { [next.hand]: next } : {};
    },
    draw(pen) {
      const on = lit();
      for (const pad of PADS) {
        const touched = flash?.pad === pad;
        const fill = touched && flash.bad ? BLOOD : pad === on || touched ? pen.hand(pad.hand) : 'rgb(0 0 0 / .4)';
        pen.circle(pad, pad === on ? PAD_RADIUS + 2 : PAD_RADIUS, { fill, stroke: pen.hand(pad.hand), width: 5 });
        pen.text(LETTERS[pad.hand], pad, 32);
      }
    },
  });
}

/**
 * `create(random, grade)` arma el juego de un nivel. `goals`: puntos para darlo por
 * superado. Son provisionales: cerca de la mitad de lo que logra un jugador automático.
 */
export const MINIGAMES = [
  {
    id: 'burbujas', name: 'Burbujas', create: (random, grade = 1) => bubbles(random, grade), goals: [12, 12, 12, 12, 11, 11, 10, 10, 9, 9],
    rule: 'Revienta cada burbuja con la pinza de su letra. No toques los gérmenes: quitan 2 puntos.',
    harder: 'Más rápidas, más chicas y con más gérmenes.',
  },
  {
    id: 'sangrado', name: 'Control de daños', create: (random, grade = 1) => bleeding(random, grade), goals: [20, 22, 24, 26, 28, 28, 28, 26, 24, 22],
    rule: 'Mantén la punta sobre cada sangrado hasta que se cierre. Si lo haces pronto vale 2 puntos; si crece del todo, pierdes 1.',
    harder: 'Crecen más pronto, salen más a la vez y tardan más en cerrar.',
  },
  {
    id: 'memoria', name: 'Memoria', create: (random, grade = 1) => memory(random, grade), goals: [9, 9, 12, 12, 12, 15, 15, 15, 18, 18],
    rule: 'Mira las luces y repítelas en orden, cada una con la pinza de su letra. Cada secuencia es más larga y vale más.',
    harder: 'Empieza con secuencias más largas y las luces van más rápido.',
  },
];
