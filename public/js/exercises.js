import { LEVEL1_TARGET_MS } from './scoring.js';
import { LEVEL2_TARGET_MS, CIRCLE_RADIUS } from './level2.js';
import { createLevel3, LEVEL3_TARGET_MS, LANE_HALF } from './level3.js';
import { createLevel4, makeRounds, LEVEL4_TARGET_MS, SPOT_RADIUS } from './level4.js';
import { createLevel5, makePairs } from './level5.js';
import { createLevel6, travelMs } from './level6.js';
import { createLevel7 } from './level7.js';
import { createLevel8, makeTrips } from './level8.js';
import { createLevel9, makeFlaps } from './level9.js';
import { createLevel10 } from './level10.js';
import { makeFields } from './tissue.js';
import { makeMazes } from './mazes.js';
import { makeLane, makeLanes, LANES } from './lanes.js';
import { EVERY_GRADE, ramp } from './grades.js';

const seconds = (ms) => `${ms / 1000} s`;
const smaller = (now, first) => (now < first ? `${Math.round(100 * (1 - now / first))} % más chicos` : 'grandes');
const toFive = (ms) => Math.round(ms / 5000) * 5000;

const PATHS = [
  ['ola', 'ola', 'zigzag', 'arco'],
  ['olaAlta', 'zigzag', 'arco', 'olaDoble'],
  ['olaDoble', 'escalera', 'zigzag', 'olaAlta'],
  ['escalera', 'ocho', 'zigzagLargo', 'olaDoble'],
  ['ocho', 'zigzagLargo', 'escalera', 'ocho', 'olaDoble'],
  ['espiral', 'escalera', 'ocho', 'zigzagLargo', 'olaDoble'],
  ['zigzagLargo', 'espiral', 'ocho', 'estrella', 'escalera'],
  ['estrella', 'espiral', 'zigzagLargo', 'ocho', 'espiral'],
  ['espiral', 'estrella', 'ocho', 'zigzagLargo', 'escalera', 'espiral'],
  ['estrella', 'espiral', 'zigzagLargo', 'estrella', 'espiral', 'ocho'],
];
const LANE_PACE = LEVEL3_TARGET_MS / LANES.reduce((sum, l) => sum + l.length, 0);

/** «+» une lo que recorren las dos pinzas a la vez. */
const RIDES = [
  ['ola', 'ola', 'arco', 'arco'],
  ['olaAlta', 'arco', 'ola', 'olaAlta'],
  ['olaDoble', 'olaAlta', 'arco', 'olaDoble'],
  ['ocho', 'olaDoble', 'olaAlta', 'ocho'],
  ['ocho', 'zigzag', 'olaDoble', 'espiral'],
  ['espiral', 'ocho', 'zigzag', 'escalera'],
  ['media+media', 'ocho', 'espiral', 'mediaOla+mediaOla'],
  ['mediaOla+mediaOla', 'zigzagLargo', 'media+media', 'espiral'],
  ['media+mediaOla', 'espiral', 'zigzagLargo', 'mediaOla+media'],
  ['mediaOla+media', 'zigzagLargo', 'media+mediaOla', 'espiral', 'estrella'],
];
const makeRides = (names) => names.map((name, i) => {
  const pair = name.split('+');
  return pair.length === 2 ? [makeLane(pair[0], 'left'), makeLane(pair[1], 'right')] : [makeLane(name, i % 2 ? 'right' : 'left')];
});

/**
 * Los ejercicios. `settings(grade)` da las medidas de un nivel; el nivel 1 conserva
 * las de los primeros cuatro niveles, para que su récord siga valiendo.
 * `id` es el número con que se guardó siempre: no cambia aunque cambie el orden.
 */
export const EXERCISES = [
  {
    id: 1, title: 'Conoce tus pinzas', unit: 'blancos',
    text: 'Lleva a cada blanco la pinza que indica su letra: I izquierda, D derecha. Mantén la punta ahí un instante.',
    settings(grade) {
      const count = ramp(10, 20, grade), radius = ramp(10, 7, grade, 0.5), holdMs = ramp(300, 900, grade, 100);
      return { count, radius, holdMs, shuffled: grade >= 4, targetMs: (count * (LEVEL1_TARGET_MS / 10 - 300 + holdMs)) };
    },
    detail: (s) => `${s.count} blancos ${smaller(s.radius, 10)}. Quédate ${seconds(s.holdMs)} en cada uno.${s.shuffled ? ' La misma pinza puede tocar dos veces seguidas.' : ''}`,
  },
  {
    id: 3, title: 'Sigue el camino', unit: 'caminos',
    text: 'Recorre cada camino con la punta, del inicio a la meta. Si te sales, regresa al punto que brilla.',
    settings(grade) {
      const names = PATHS[grade - 1], half = ramp(LANE_HALF, 6.5, grade, 0.5);
      const length = makeLanes(names).reduce((sum, l) => sum + l.length, 0);
      return { names, half, targetMs: grade === 1 ? LEVEL3_TARGET_MS : toFive(length * LANE_PACE * Math.sqrt(LANE_HALF / half)) };
    },
    detail: (s) => `${s.names.length} caminos${s.half < LANE_HALF ? `, ${Math.round(100 * (1 - s.half / LANE_HALF))} % más angostos` : ' anchos'}.`,
    create: (s) => createLevel3(makeLanes(s.names), { half: s.half }),
  },
  {
    id: 4, title: 'Sostén y trabaja', unit: 'blancos',
    text: 'Una pinza sostiene dentro de su círculo mientras la otra toca sus blancos. Después cambian de papel.',
    settings(grade) {
      const rounds = grade < 4 ? 4 : 6, each = grade < 3 ? 3 : grade < 8 ? 4 : 5;
      const spot = ramp(SPOT_RADIUS, 10, grade, 0.5), radius = ramp(10, 7, grade, 0.5), holdMs = ramp(300, 800, grade, 100);
      return { rounds, each, spot, radius, holdMs, targetMs: rounds * each * (LEVEL4_TARGET_MS / 12 - 300 + holdMs) };
    },
    detail: (s) => `${s.rounds * s.each} blancos ${smaller(s.radius, 10)}, de ${s.each} en ${s.each}.${s.spot < SPOT_RADIUS ? ' El círculo de sostén también es más chico.' : ''}`,
    create: (s, random) => createLevel4(makeRounds(random, s), s),
  },
  {
    id: 5, title: 'Dos a la vez', unit: 'pares',
    text: 'Pon las dos puntas en sus círculos y mantenlas ahí al mismo tiempo. La que llegue primero espera a la otra sin salirse.',
    settings(grade) {
      const count = ramp(8, 16, grade), radius = ramp(13, 8, grade, 0.5), holdMs = ramp(500, 1400, grade, 100);
      return { count, radius, holdMs, mirrored: grade < 4, targetMs: count * (3500 + holdMs) };
    },
    detail: (s) => `${s.count} pares de círculos ${smaller(s.radius, 13)}. Sostén ${seconds(s.holdMs)}.${s.mirrored ? '' : ' Cada pinza va a una altura distinta.'}`,
    create: (s, random) => createLevel5(makePairs(random, s), s),
  },
  {
    id: 6, title: 'No lo pierdas', unit: 'recorridos',
    text: 'Pon la punta en el círculo y síguelo sin que se te escape. La línea delgada avisa hacia dónde va.',
    settings(grade) {
      const names = RIDES[grade - 1], radius = ramp(13, 9, grade, 0.5), speed = ramp(18, 36, grade);
      return { names, radius, speed, targetMs: toFive(1.2 * travelMs(makeRides(names), speed) + 3000 * names.length) };
    },
    detail: (s) => `${s.names.length} recorridos${s.speed > 18 ? `, ${Math.round(100 * (s.speed / 18 - 1))} % más rápidos` : ' lentos'}.${s.names.some((q) => q.includes('+')) ? ' En algunos se mueven las dos pinzas a la vez.' : ''}`,
    create: (s) => createLevel6(makeRides(s.names), s),
  },
  {
    id: 7, title: 'Empuja la pelota', unit: 'laberintos',
    text: 'Empuja la pelota con la punta de cualquiera de las dos pinzas hasta la meta. Para dar vuelta, empújala desde otro lado. Si cae en un hoyo, regresa.',
    settings(grade) {
      const mazes = grade < 4 ? 2 : grade < 8 ? 3 : 4, steps = ramp(5, 9, grade), turns = ramp(2, 6, grade);
      return { mazes, steps, turns, holes: ramp(1, 5, grade), half: ramp(12, 9, grade, 0.25), targetMs: mazes * (8000 + 2000 * steps + 2000 * turns) };
    },
    detail: (s) => `${s.mazes} laberintos, cada uno con ${s.turns} vueltas y ${s.holes === 1 ? 'un hoyo' : `${s.holes} hoyos`}.`,
    create: (s, random) => createLevel7(makeMazes(random, s), s),
  },
  {
    id: 8, title: 'La camilla', unit: 'viajes',
    text: 'Pon cada punta en un extremo de la barra y espera a que se tome. Llévala nivelada hasta la silueta, sin juntar ni separar las puntas.',
    settings(grade) {
      const trips = ramp(4, 8, grade);
      return { trips, tilt: ramp(20, 10, grade), slack: ramp(14, 8, grade, 0.5), varied: grade >= 6, targetMs: trips * 8000 };
    },
    detail: (s) => `${s.trips} viajes. La carga aguanta hasta ${s.tilt}° de inclinación.${s.varied ? ' La barra cambia de largo.' : ''}`,
    create: (s, random) => createLevel8(makeTrips(random, s), s),
  },
  {
    id: 9, title: 'Aparta y trabaja', unit: 'blancos',
    text: 'Con una pinza toma la orilla del tejido y jálala hasta la zona marcada. Sin soltar la tensión, toca con la otra lo que quedó descubierto. Después cambian de papel.',
    settings(grade) {
      const rounds = ramp(4, 6, grade), each = ramp(3, 5, grade);
      return { rounds, each, zone: ramp(16, 10, grade, 0.5), drift: grade < 5 ? 0 : grade, targetMs: rounds * (4000 + 2500 * each) };
    },
    detail: (s) => `${s.rounds * s.each} blancos, de ${s.each} en ${s.each}.${s.zone < 16 ? ` Zona ${Math.round(100 * (1 - s.zone / 16))} % más chica${s.drift ? ', y se mueve despacio' : ''}.` : ''}`,
    create: (s, random) => createLevel9(makeFlaps(random, s), s),
  },
  {
    id: 10, title: 'Despega', unit: 'campos',
    text: 'Retira el tejido pasando la punta despacio. Cada zona lleva la letra de su pinza; puedes usar las dos a la vez. No toques el vaso: si sangra, sostén la punta encima hasta que pare.',
    settings(grade) {
      const fields = grade < 4 ? 2 : grade < 8 ? 3 : 4, depth = ramp(22, 34, grade);
      return { fields, depth, bend: ramp(10, 26, grade), gap: ramp(9, 5, grade, 0.5), branches: ramp(0, 3, grade), targetMs: fields * (6000 + 500 * depth) };
    },
    detail: (s) => `${s.fields} campos${s.gap < 9 ? `, con el tejido ${Math.round(100 * (1 - s.gap / 9))} % más cerca del vaso` : ''}.${s.branches ? ` El vaso tiene ${s.branches === 1 ? 'una rama' : `${s.branches} ramas`}.` : ''}`,
    create: (s, random) => createLevel10(makeFields(random, s)),
  },
  {
    id: 2, title: 'Transferencia', unit: 'pases', material: true,
    text: 'Necesitas seis aros o ligas gruesas de 1 a 2 cm, todos rojos o todos naranjas. Toma cada aro con la izquierda, pásalo en el aire a la derecha y déjalo en un círculo de su lado. Al terminar los seis, regrésalos.',
    settings(grade) {
      const trips = grade < 6 ? 1 : 2, radius = ramp(CIRCLE_RADIUS, 11, grade, 0.5), paceMs = ramp(LEVEL2_TARGET_MS / 12, 5000, grade, 250);
      return { trips, radius, paceMs, targetMs: 12 * trips * paceMs };
    },
    detail: (s) => `${12 * s.trips} pases${s.trips > 1 ? ', dos vueltas completas' : ''}. Círculos ${smaller(s.radius, CIRCLE_RADIUS)}.`,
  },
];

/** Como se ofrecen en el menú; juntos siguen el orden de EXERCISES. */
export const GROUPS = [
  { name: 'Sin material', text: 'Solo necesitas la caja, la hoja y tus pinzas.', exercises: EXERCISES.filter((e) => !e.material) },
  { name: 'Con material', text: 'Necesitas seis aros o ligas gruesas de color.', exercises: EXERCISES.filter((e) => e.material) },
];

/** Todos los niveles, en el orden en que se proponen. */
export const LEVELS = EXERCISES.flatMap((exercise) => EVERY_GRADE.map((grade) => {
  const settings = exercise.settings(grade);
  return {
    exercise, grade, settings, name: `${exercise.title}, nivel ${grade}`,
    key: `nivel${exercise.id}${grade > 1 ? `-${grade}` : ''}`,
    text: `${exercise.text} ${exercise.detail(settings)}`,
  };
}));
