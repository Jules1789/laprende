import { createClock } from './clock.js';
import { along } from './lanes.js';
import { createOdometer } from './odometer.js';

const START_MS = 500, OUT_MS = 250;
const LEAVE = 2, JITTER = 1.5, LOST_MS = 200;
const NAMES = { left: 'izquierda', right: 'derecha' };

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Lo que tarda el círculo en recorrerlo todo, si nunca tiene que esperar. */
export const travelMs = (rides, speed) => rides.reduce((sum, tracks) => sum + (1000 * Math.max(...tracks.map((r) => r.length))) / speed, 0);

/**
 * No lo pierdas: el círculo avanza y la punta debe ir dentro. Cada recorrido lleva una
 * pinza o las dos. Si la punta se queda fuera, el círculo espera.
 */
export function createLevel6(rides, { radius = 13, speed = 18 } = {}) {
  const clock = createClock();
  const traces = [], slips = [], last = {}, lastSeen = {}, paths = { left: createOdometer(), right: createOdometer() };
  let index = 0, k = 0, going = false, began = false, inMs = 0, outMs = 0;
  let errors = 0, idealMm = 0, expected = 0, seen = 0;
  const finished = () => index >= rides.length;
  const place = (track) => along(track, k * track.length);
  const open = (hands, t) => {
    for (const { hand } of rides[index]) { paths[hand].jump(hands[hand]); traces.push({ hand, points: [hands[hand]] }); last[hand] = hands[hand]; lastSeen[hand] = t; }
  };

  function trace(hands, t) {
    for (const { hand } of rides[index]) {
      const p = hands[hand];
      if (!p) continue;
      if (t - lastSeen[hand] > LOST_MS) paths[hand].jump(p);
      else paths[hand].add(p);
      lastSeen[hand] = t;
      if (distance(last[hand], p) < JITTER) continue;
      traces.findLast((r) => r.hand === hand).points.push(p);
      last[hand] = p;
    }
  }

  return {
    update(hands, t) {
      if (finished()) return [];
      const step = clock.tick(t);
      if (step === null) return [];
      const tracks = rides[index];
      expected += tracks.length;
      seen += tracks.filter((r) => hands[r.hand]).length;
      if (began) trace(hands, t);
      if (tracks.some((r) => !hands[r.hand])) return []; // sin verla no se mueve ni castiga
      const off = tracks.filter((r) => distance(hands[r.hand], place(r)) > radius + (going ? LEAVE : 0));
      if (!going) {
        inMs = off.length ? 0 : inMs + step;
        if (inMs < START_MS) return [];
        going = true;
        outMs = 0;
        if (!began) { began = true; open(hands, t); }
        return [{ type: 'start', sound: 'tick' }];
      }
      outMs = off.length ? outMs + step : 0;
      if (outMs >= OUT_MS) {
        going = false;
        inMs = 0;
        errors++;
        slips.push(...off.map(place));
        return [{ type: 'out', sound: 'wrong', bad: true, notice: 'Se te fue. Vuelve a entrar al círculo.' }];
      }
      if (off.length) return [];
      k += (speed * step) / 1000 / Math.max(...tracks.map((r) => r.length));
      if (k < 1) return [];
      k = 1;
      const events = [{ type: 'ride', sound: 'hit', at: place(tracks[0]), text: '¡Bien!' }];
      idealMm += tracks.reduce((sum, r) => sum + r.length, 0);
      index++;
      k = inMs = 0;
      going = began = false;
      if (finished()) events.push({ type: 'finished' });
      return events;
    },
    pause(t) { clock.pause(t); },
    resume(t) { clock.resume(t); going = false; inMs = 0; }, // en la pausa la pinza pudo moverse
    state: () => ({
      index, total: rides.length, errors, pathMm: paths.left.length() + paths.right.length(), idealMm, traces, slips, lanes: rides.flat(),
      spots: finished() ? [] : rides[index].map((r) => ({ hand: r.hand, ...place(r) })),
      elapsedMs: clock.elapsed(), finished: finished(), visible: expected ? seen / expected : 1,
    }),
    needs: () => (finished() ? [] : rides[index].map((r) => r.hand)),
    hud: () => `Recorridos ${index}/${rides.length}`,
    prompt() {
      if (finished() || going) return '';
      const [first, second] = rides[index];
      return second ? 'Pon cada pinza en su círculo y síguelos.' : `Pon la pinza ${NAMES[first.hand]} en el círculo y síguelo.`;
    },
    hint: () => (finished() ? {} : Object.fromEntries(rides[index].map((r) => [r.hand, place(r)]))),
    draw(pen) {
      if (finished()) return;
      for (const track of rides[index]) {
        const at = place(track);
        // Lo que sigue se insinúa, para poder anticiparse.
        const ahead = [6, 12, 18, 24].map((d) => along(track, k * track.length + d));
        pen.line([at, ...ahead], { width: 2, color: 'rgb(0 0 0 / .35)' });
        pen.circle(at, radius, { fill: 'rgb(0 0 0 / .25)', stroke: pen.hand(track.hand), width: going ? 6 : 9 });
        if (!going && inMs) pen.circle(at, radius + 3, { stroke: pen.mark, width: 8, fraction: Math.min(1, inMs / START_MS) });
        if (!going) pen.text(track.hand === 'left' ? 'I' : 'D', at, 36);
      }
    },
  };
}
