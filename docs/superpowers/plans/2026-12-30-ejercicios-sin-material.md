# Ejercicios sin material (primera entrega) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Agregar Empuja la pelota, La camilla, Aparta y trabaja y Despega (10 niveles cada uno) y un menú por grupos.

**Architecture:** Cada ejercicio es un módulo puro (`level7.js` a `level10.js`) con la misma interfaz que `level5.js` y `level6.js`; `app.js` ya sabe jugar, calificar y dibujar cualquiera que la cumpla (`beginGame`, `updateGame`, `finishSteps`). Se registran en `exercises.js`. Dos módulos chicos compartidos miden permanencia y guardan el recorrido.

**Tech Stack:** Módulos ES sin dependencias, Canvas 2D, `node --test` (Node 22 o posterior).

**Spec:** `docs/superpowers/specs/2026-12-29-ejercicios-variados-design.md` (secciones Menú, Primera entrega, Límites y Cómo se sabe que funciona). La segunda entrega tendrá su propio plan.

## Global Constraints

- Medidas en unidades de la hoja, 200 × 150 entre cruces. Todo lo jugable queda en x 20–180, y 20–130.
- 10 niveles por ejercicio; 80 % calidad y 20 % velocidad; cada error quita 8 puntos (`PRECISION_WEIGHTS`); 3 estrellas solo con 100 %.
- No ver una pinza nunca es error. Una falla cuenta solo si dura al menos 0.2 s.
- Verde y azul solo para izquierda y derecha (`pen.hand`); violeta (`pen.mark`) para acciones y avance.
- Los récords, el historial y las claves actuales (`nivel1` a `nivel6-10`) no cambian. Las nuevas: `nivel7`, `nivel7-2`… hasta `nivel10-10`.
- Reiniciar, Pausa y la demostración (`hint()`) funcionan en todos.
- Todo panel cabe sin deslizar en 667 × 300 y 800 × 313, salvo Mi avance.
- Textos en español, tono de entrenador, sin tecnicismos. Sin dependencias ni scripts en línea.
- Cada archivo nuevo de `public/js/` se agrega a `FILES` en `public/sw.js` (lo exige `tests/install.test.js`).
- Trabajar en la rama `ejercicios-variados`. No publicar (`main`) sin permiso del usuario.
- Los commits terminan con `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

**Interfaz común de un ejercicio:** `update(hands, t) → [{ type, sound?, notice?, bad?, at?, text? }]`, `pause(t)`, `resume(t)`, `state()`, `needs() → hand[]`, `hud() → string`, `prompt() → string`, `hint() → { left?, right? }`, `draw(pen)`. `state()` siempre incluye `index, total, errors, pathMm, idealMm, elapsedMs, finished, visible`, y además `lanes, traces, slips` (mapa de caminos) o `targets, done, lines, legs` (mapa de blancos). El último evento es `{ type: 'finished' }`.

## Review Focus

1. **Teléfono lento:** un solo cuadro que tarda 200 ms no debe contar como falla de 0.2 s. → Tarea 1.
2. **Una punta reaparece encima de la pelota, o la pelota regresa debajo de una punta:** no debe salir disparada ni caer otra vez al hoyo. → Tarea 2.
3. **Una pinza se pierde de vista mientras carga o jala y reaparece lejos:** se suelta sin error. → Tareas 3 y 4.
4. **Al volver de la pausa las manos están en otro lado:** cero errores en los cuatro. → Tareas 2 a 5.
5. **Terminar a medias, incluso antes del primer cuadro:** el mapa sale completo, sin `NaN`. → Tarea 6.

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `public/js/linger.js` (nuevo) | Medir cuánto dura algo sin interrupción |
| `public/js/trail.js` (nuevo) | Recorrido de ambas puntas por etapa, y qué etapa mostrar en el mapa |
| `public/js/mazes.js`, `level7.js` (nuevos) | Laberintos; Empuja la pelota |
| `public/js/level8.js` (nuevo) | La camilla |
| `public/js/level9.js` (nuevo) | Aparta y trabaja |
| `public/js/tissue.js`, `level10.js` (nuevos) | Tejido y vasos; Despega |
| `public/js/exercises.js`, `coach.js`, `pen.js`, `map.js` | Registro, consejos, área rellena, vaso en el mapa |
| `public/js/app.js`, `index.html`, `styles.css` | Menú e inicio por grupos |

---

### Task 1: Permanencia y recorrido compartidos

**Files:**
- Create: `public/js/linger.js`, `public/js/trail.js`
- Modify: `public/sw.js`
- Test: `tests/linger-trail.test.js`

**Interfaces:**
- Produces: `createLinger(ms) → { update(on: boolean, step: number) → boolean, progress() → 0..1, reset() }`. `update` devuelve `true` en el cuadro en que se completa y en los siguientes mientras `on` siga. El primer cuadro con `on` suma 0; un cuadro con `on` falso reinicia.
- Produces: `createTrail() → { add(hands, t), next(), fault(point), stages() → [{ traces, slips }], featured() → number, pathMm() → number }`. `traces` es `[{ hand, points }]`, como en `level6.js`. `next()` abre otra etapa. `featured()` es el índice de la etapa con más fallas; si empatan, la última con recorrido; 0 si no hay nada.

- [ ] **Step 1: Escribir las pruebas**

```js
test('un solo cuadro lento no completa la permanencia', () => {
  const l = createLinger(200);
  assert.equal(l.update(true, 200), false);
  assert.equal(l.update(false, 33), false);
  assert.equal(l.update(true, 200), false);
  assert.equal(l.update(true, 200), true);
});
test('el recorrido no une lo que no se vio', () => {
  const trail = createTrail();
  trail.add({ left: { x: 20, y: 20 }, right: null }, 0);
  trail.add({ left: null, right: null }, 300);
  trail.add({ left: { x: 150, y: 100 }, right: null }, 600);
  assert.equal(trail.stages()[0].traces.length, 2);
  assert.equal(trail.pathMm(), 0);
});
test('el mapa muestra la etapa con más fallas', () => {
  const trail = createTrail();
  trail.fault({ x: 50, y: 50 });
  trail.next();
  trail.add({ left: { x: 20, y: 20 }, right: null }, 0);
  assert.equal(trail.featured(), 0);
  assert.deepEqual(trail.stages()[0].slips, [{ x: 50, y: 50 }]);
});
test('un recorrido sin nada se puede leer', () => assert.deepEqual(createTrail().stages(), [{ traces: [], slips: [] }]));
```

- [ ] **Step 2: Correr** `node --test tests/linger-trail.test.js`. Expected: FAIL, no existe `linger.js`.
- [ ] **Step 3: Implementar.** `trail.js` usa un `createOdometer()` por mano; más de 200 ms sin ver la punta es `jump` y trazo nuevo; un punto se guarda si se movió 1.5 o más. Agregar ambos a `sw.js`.
- [ ] **Step 4: Correr** `npm test`. Expected: PASS, 0 fallas.
- [ ] **Step 5: Commit** `feat: permanencia y recorrido compartidos por los ejercicios nuevos`.

---

### Task 2: Empuja la pelota

**Files:**
- Create: `public/js/mazes.js`, `public/js/level7.js`
- Modify: `public/js/exercises.js`, `public/js/coach.js`, `public/sw.js`
- Test: `tests/level7.test.js`, `tests/exercises.test.js`

**Interfaces:**
- Consumes: `createLinger`, `createTrail` (Tarea 1); `createClock`; `ramp`.
- Produces: `makeMaze(random, { steps, turns, holes }) → { path: Point[], holes: [{ from: Point, at: Point }] }`; `makeMazes(random, settings) → Maze[]`.
- Produces: `createLevel7(mazes, { half }) → ejercicio`. `state()` agrega `ball: Point | null`. Mapa de caminos: `lanes` son los tramos del laberinto destacado, `[{ points }]`.

**Decisiones**
- Cuadrícula de 5 × 4 con 35 entre nodos: x 30, 65, 100, 135, 170; y 22.5, 57.5, 92.5, 127.5. `path` no se cruza, tiene exactamente `steps` tramos y `turns` vueltas. Cada hoyo ocupa un nodo libre vecino de un nodo intermedio, nunca de la salida o la meta; se prefiere el que queda **de frente al llegar a una vuelta**, que castiga pasarse. Si un trazo no admite los hoyos pedidos, se prueba otro (comprobado: hay más de 400 trazos válidos en cada nivel).
- Pelota de radio 5; contacto a 9 de la punta. El centro solo puede estar a `half − 5` o menos de algún tramo: fuera de ahí se proyecta al punto permitido más cercano. Punta y pelota avanzan en pasos de 1 unidad, para que nunca salte a otro pasillo.
- La posición de cada punta es la mediana de sus últimos 3 cuadros vistos, para ignorar brincos de un cuadro.
- **Una mano solo empuja después de haberse visto sin tocar la pelota** desde el último inicio, regreso al punto de control, pausa o pérdida de vista de más de 200 ms.
- Hoyo: el centro a `half − 4.5` o menos del nodo durante 0.2 s. La pelota vuelve al último nodo de `path` alcanzado (a 6 o menos). Meta: a 6 del último nodo.
- `needs()` es `[]`: sirve cualquiera. Un cuadro cuenta como visible si se ve al menos una.
- Recorrido ideal por laberinto: `40 + 35 × steps + 25 × turns`.
- `hint()`: una sola mano por laberinto (izquierda en los pares, derecha en los impares). Va detrás de la pelota, opuesto al siguiente nodo, rodeándola a 14 de distancia en giros de 40° como máximo; ya alineada, empuja.
- Dibujo: pasillos con `pen.line` como en `level3.js`, hoyos negros, meta violeta con «Meta», pelota blanca con borde oscuro.

- [ ] **Step 1: Escribir las pruebas.** Usan `player` de `tests/play.js` y este laberinto; antes de jugar se coloca la punta con `Object.assign(p.tips.left, { x: 15, y: 57.5 })`.

```js
const P = (x, y) => ({ x, y });
const maze = { path: [P(30, 57.5), P(65, 57.5), P(100, 57.5), P(100, 92.5)], holes: [{ from: P(100, 57.5), at: P(135, 57.5) }] };

// 'la pelota avanza al empujarla y se queda donde se deja'
p.run(1500, { left: P(56, 57.5) });
assert.ok(Math.abs(game.state().ball.x - 65) < 1);
p.run(1000, { left: P(40, 57.5) });
assert.ok(Math.abs(game.state().ball.x - 65) < 1);

// 'las paredes la frenan' (la punta empieza en 30, 40)
p.run(1500, { left: P(30, 75) });
assert.ok(game.state().ball.y <= 57.5 + 7.01);

// 'caer en un hoyo es un error y regresa al último punto de control'
p.run(3000, { left: P(130, 57.5) });
assert.equal(game.state().errors, 1);
assert.deepEqual(game.state().ball, P(100, 57.5));

// 'una punta que reaparece encima no la dispara'
p.hidden.left = true; p.run(500, { left: P(33, 57.5) });
p.hidden.left = false; p.run(500, { left: P(33, 57.5) });
assert.deepEqual(game.state().ball, P(30, 57.5));

// 'volver de la pausa sobre la pelota no la mueve': igual, con pause(t), skip(5000), resume(t)
// 'se puede terminar con cualquiera de las dos manos'
assert.ok(p.until('finished')); assert.equal(game.state().errors, 0);

// 'los laberintos cumplen lo pedido' para los 10 niveles y 40 semillas
assert.equal(m.path.length, s.steps + 1); assert.equal(m.holes.length, s.holes);
assert.equal(new Set([...m.path, ...m.holes.map((h) => h.at)].map((q) => `${q.x},${q.y}`)).size, s.steps + 1 + s.holes);
```

En `tests/exercises.test.js`: cambiar los tres `60` por `EXERCISES.length * GRADES` y el nombre de la prueba por «cada nivel tiene nombre y clave propios»; agregar a `HARDER` `mazes: 1, steps: 1, turns: 1, holes: 1`; agregar un rodeo claro para todos los ejercicios 7 en adelante:

```js
test(`${title}: un rodeo claro baja la calificación`, () => {
  const { done, s, r } = play(of(id)[0], { detour: true });
  assert.ok(done && s.errors === 0);
  assert.ok(r.parts.economy < 100 && r.percent < 100, `${r.percent}`);
});
```

`detour: true` en `player` hace que, antes de seguir el primer `hint()`, cada punta dé vueltas de radio 15 alrededor de donde está hasta sumar 4 veces `idealMm` del nivel completo. Como ese total se conoce al final, `play` corre primero una partida sin rodeo con la misma semilla y se lo pasa como número.

- [ ] **Step 2: Correr** `node --test tests/level7.test.js`. Expected: FAIL, no existe `level7.js`.
- [ ] **Step 3: Implementar** `mazes.js` y `level7.js`.
- [ ] **Step 4: Registrar** `{ id: 7, title: 'Empuja la pelota', unit: 'laberintos' }` antes de Transferencia. `settings`: `mazes` 2 (1–3), 3 (4–7), 4 (8–10); `steps: ramp(5, 9)`, `turns: ramp(2, 6)`, `holes: ramp(1, 5)`, `half: ramp(12, 9, grade, 0.25)`, `targetMs = mazes × (3000 + 2000 × steps + 2000 × turns)`. Textos:
  - `text`: «Empuja la pelota con la punta de cualquiera de las dos pinzas hasta la meta. Para dar vuelta, empújala desde otro lado. Si cae en un hoyo, regresa.»
  - Consejos de `coach.js`, clave 7 — errores: «La pelota cayó en un hoyo. Frena antes de cada vuelta y empuja con toques cortos.» · economía: «Tus pinzas recorrieron de más. Rodea la pelota de cerca y usa la pinza que ya esté de ese lado.» · trabas: «Te detuviste a medio laberinto. Decide de qué lado empujar mientras te acercas.»
- [ ] **Step 5: Correr** `npm test`. Expected: PASS; incluye los 10 niveles al 100 % sin errores, con y sin temblor, y el rodeo por debajo de 100.
- [ ] **Step 6: Commit** `feat: ejercicio Empuja la pelota`.

---

### Task 3: La camilla

**Files:**
- Create: `public/js/level8.js`
- Modify: `public/js/exercises.js`, `public/js/coach.js`, `public/sw.js`
- Test: `tests/level8.test.js`, `tests/exercises.test.js` (`HARDER`: `tilt: -1, slack: -1`)

**Interfaces:**
- Consumes: `createLinger`, `createTrail`, `createClock`.
- Produces: `makeTrips(random, { trips, varied }) → [{ length, from: { left, right }, to: { left, right } }]`; `createLevel8(trips, { tilt, slack }) → ejercicio`. `state()` agrega `held: boolean`, `bar: { left, right }`, `load: number` (−1 a 1). Mapa de caminos con `lanes: []`.

**Decisiones**
- Largo 70; con `varied` (nivel 6 en adelante), 50, 70 o 90 al azar. El centro de `to` queda a entre 50 y 65 del de `from`; `from` es horizontal y `to` se inclina hasta `tilt / 3`.
- Tomar: cada punta a 10 o menos de su extremo, las dos a la vez, 0.5 s, y sin pasar de los límites de inclinación y separación, para que no se caiga al instante. Ya tomada, los extremos son las puntas.
- `load` sigue a `ángulo / tilt` (hacia el extremo más bajo de la hoja) con suavizado de 150 ms. Se cae si el ángulo pasa de `tilt` durante 0.2 s. Se suelta si la distancia entre puntas se aparta de `length` más de `slack` durante 0.2 s.
- En ambos errores la barra se queda en su última posición válida, con la carga al centro, y se vuelve a tomar.
- Si una punta no se ve, la barra se congela. Si pasó más de 200 ms sin verse y la barra ya no cumple, se suelta **sin error**. `resume` también suelta sin error.
- Entrega: los dos extremos a 8 o menos de `to`, 0.3 s.
- Recorrido ideal por viaje: línea recta de cada punta hasta tomar, más la de cada extremo hasta su destino.
- `hint()`: ya tomada, el punto a 10 unidades de avance sobre la barra que va derecha de `bar` a `to`, para que las dos lleguen parejas.
- Dibujo: silueta de destino punteada en violeta, barra gris clara gruesa, carga como círculo ámbar `#f2b134` que se corre con `load`, extremos con `pen.hand` y su letra mientras no está tomada.

- [ ] **Step 1: Escribir las pruebas** con el viaje `{ length: 70, from: { left: P(40, 100), right: P(110, 100) }, to: { left: P(80, 60), right: P(150, 60) } }`, `tilt: 20`, `slack: 14`. `take` = `p.run(2500, viaje.from)`.

```js
// 'hacen falta las dos puntas para tomarla'
p.run(2500, { left: P(40, 100) }); assert.equal(game.state().held, false);
// 'inclinar de más tira la carga, una sola vez'
take(); p.run(1500, { left: P(40, 100), right: P(105, 65) });
assert.deepEqual([game.state().errors, game.state().held], [1, false]);
// 'juntar de más suelta la barra'
take(); p.run(1500, { left: P(60, 100), right: P(90, 100) }); assert.equal(game.state().errors, 1);
// 'se retoma donde quedó'
const { bar } = game.state(); p.run(2500, bar); assert.equal(game.state().held, true);
// 'inclinar menos del límite solo corre la carga'
take(); p.run(1500, { left: P(40, 100), right: P(109, 112) });
assert.equal(game.state().errors, 0); assert.ok(game.state().load > 0.3);
// 'perder de vista una pinza no es error, aunque reaparezca lejos'
take(); p.hidden.right = true; p.run(1000, { left: P(40, 100), right: P(170, 30) });
p.hidden.right = false; p.run(1000, { left: P(40, 100), right: P(170, 30) });
assert.deepEqual([game.state().errors, game.state().held], [0, false]);
// 'volver de la pausa con las manos en otro lado no es error': pause, mover, resume → errors 0
// 'los viajes caben en la hoja y conservan su largo' (10 niveles, 40 semillas)
```

- [ ] **Step 2: Correr** `node --test tests/level8.test.js`. Expected: FAIL, no existe `level8.js`.
- [ ] **Step 3: Implementar** `level8.js`.
- [ ] **Step 4: Registrar** `{ id: 8, title: 'La camilla', unit: 'viajes' }`. `settings`: `trips: ramp(4, 8)`, `tilt: ramp(20, 10)`, `slack: ramp(14, 8, grade, 0.5)`, `varied: grade >= 6`, `targetMs = trips × 8000`. Textos:
  - `text`: «Pon cada punta en un extremo de la barra y espera a que se tome. Llévala nivelada hasta la silueta, sin juntar ni separar las puntas.»
  - Clave 8 — errores: «Se te cayó la carga o se soltó la barra. Mueve las dos manos a la misma velocidad.» · economía: «Tus pinzas recorrieron de más. Lleva la barra directo a la silueta.» · trabas: «Te detuviste a medio viaje. Mira la silueta, no las puntas, y avanza parejo.»
- [ ] **Step 5: Correr** `npm test`. Expected: PASS, con los 10 niveles al 100 % sin errores y el rodeo por debajo de 100.
- [ ] **Step 6: Commit** `feat: ejercicio La camilla`.

---

### Task 4: Aparta y trabaja

**Files:**
- Create: `public/js/level9.js`
- Modify: `public/js/exercises.js`, `public/js/coach.js`, `public/js/pen.js`, `public/sw.js`
- Test: `tests/level9.test.js`, `tests/exercises.test.js` (`HARDER`: `zone: -1, drift: 1`)

**Interfaces:**
- Consumes: `createLinger`, `createClock`, `createRoute`, `createHold`.
- Produces: `makeFlaps(random, { rounds, each }) → [{ holder, edge: Point, pull: Point, targets: Point[] }]`; `createLevel9(flaps, { zone, drift }) → ejercicio`. `state()` agrega `phase: 'edge' | 'pull' | 'open'` y `zoneAt: Point`. Mapa de blancos, como `level4.js`.
- Produces: `pen.area(points, { fill, stroke? , width? })`, polígono en unidades de la hoja.

**Decisiones** (con la izquierda apartando; la derecha es el reflejo `x → 200 − x`)
- Orilla en x 90, y 55–95. `pull` en x 50, a ±12 de la altura de la orilla. Blancos en x 110–175, y 28–122, separados 25 o más entre consecutivos, radio 8, permanencia 0.3 s, de uno en uno. La mano que aparta se alterna en cada ronda, empezando por la izquierda.
- Fase `edge`: punta a 10 de la orilla, 0.4 s. Fase `pull`: llevarla a la zona, círculo de radio `zone` centrado en `pull`; al estar dentro 0.3 s pasa a `open`. Fase `open`: los blancos se ven y cuentan.
- Error solo en `open`: fuera de `zone + 2` durante 0.2 s. Si la punta está más lejos de la orilla que `pull`, «Se desgarró: jalaste de más.»; si no, «Se aflojó y se volvió a cubrir.». Regresa a `edge` y los blancos ya tocados quedan hechos. En `pull` solo se marca el desgarro: más lejos de la orilla que `pull` por más de `zone + 2` durante 0.2 s. Acercarse o ladearse no castiga, porque aún no se había descubierto nada.
- Con `drift` > 0 la zona sube y baja `drift × sin(2πt / 6000)`, con el reloj del ejercicio.
- Mano que aparta sin verse: la fase se congela y los blancos no cuentan. Si reaparece fuera tras más de 200 ms, vuelve a `edge` sin error. `resume` igual.
- Tramos de `route`: orilla (0), zona (0) y cada blanco con su número. Al abrir se reinicia el tramo de la que trabaja, y al cambiar de ronda el de ambas, para no cobrar la espera ni el vaivén.
- `needs()`: la que aparta; en `open`, las dos.
- Dibujo: tejido rosado `rgb(214 120 120 / .85)` con `pen.area`, que cubre de x 90 a 180 y se recoge hacia la punta según `distancia jalada / distancia a pull`; líneas de tensión más marcadas cerca de la zona; zona con `pen.hand`; en rojo si está fuera.

- [ ] **Step 1: Escribir las pruebas** con `flap = { holder: 'left', edge: P(90, 75), pull: P(50, 75), targets: [P(130, 50), P(160, 100)] }`, `zone: 16`, `drift: 0`. `open` = `p.run(1500, { left: edge })` y `p.run(1500, { left: pull })`.

```js
// 'cubierto, tocar un blanco no cuenta'
p.run(4000, { right: P(130, 50) }); assert.equal(game.state().index, 0);
// 'hay que tomar la orilla antes de jalar'
p.run(2000, { left: P(50, 75) }); assert.equal(game.state().phase, 'edge');
// 'jalar de más desgarra'
open(); p.run(1500, { left: P(22, 75) });
assert.deepEqual([game.state().errors, game.state().phase], [1, 'edge']);
// 'aflojar vuelve a cubrir, y lo ya tocado queda hecho'
open(); p.run(2500, { left: P(50, 75), right: P(130, 50) }); p.run(1500, { left: P(80, 75) });
assert.deepEqual([game.state().index, game.state().errors], [1, 1]);
// 'los avisos distinguen desgarro de aflojar': notice /desgarró/ y /cubrir/
// 'perder de vista la que aparta no es error, aunque reaparezca lejos'
open(); p.hidden.left = true; p.run(1000, { left: P(22, 120) }); p.hidden.left = false; p.run(1000, { left: P(22, 120) });
assert.deepEqual([game.state().errors, game.state().phase], [0, 'edge']);
// 'volver de la pausa con las manos en otro lado no es error'
// 'las manos se alternan y todo cabe en la hoja' (10 niveles, 40 semillas)
// 'desde el nivel 5 la zona se mueve': zoneAt cambia con drift 10 y no con 0
```

- [ ] **Step 2: Correr** `node --test tests/level9.test.js`. Expected: FAIL, no existe `level9.js`.
- [ ] **Step 3: Implementar** `level9.js` y `pen.area`.
- [ ] **Step 4: Registrar** `{ id: 9, title: 'Aparta y trabaja', unit: 'blancos' }`. `settings`: `rounds: ramp(4, 6)`, `each: ramp(3, 5)`, `zone: ramp(16, 10, grade, 0.5)`, `drift: grade < 5 ? 0 : grade`, `targetMs = rounds × (4000 + 2500 × each)`. Textos:
  - `text`: «Con una pinza toma la orilla del tejido y jálala hasta la zona marcada. Sin soltar la tensión, toca con la otra lo que quedó descubierto. Después cambian de papel.»
  - Clave 9 — errores: «Perdiste la tensión del tejido. Fija primero la pinza que aparta y luego mueve la otra.» · economía: «Tus pinzas recorrieron de más. Jala en línea recta y ve directo a cada blanco.» · trabas: «Te detuviste entre blancos. Ubica el siguiente sin descuidar la tensión.» · rodeo: el de la clave 4.
- [ ] **Step 5: Correr** `npm test`. Expected: PASS, con los 10 niveles al 100 % sin errores y el rodeo por debajo de 100.
- [ ] **Step 6: Commit** `feat: ejercicio Aparta y trabaja`.

---

### Task 5: Despega

**Files:**
- Create: `public/js/tissue.js`, `public/js/level10.js`
- Modify: `public/js/exercises.js`, `public/js/coach.js`, `public/js/map.js`, `public/styles.css`, `public/sw.js`
- Test: `tests/level10.test.js`, `tests/exercises.test.js` (`HARDER`: `fields: 1, depth: 1, bend: 1, branches: 1, gap: -1`), `tests/maps.test.js`

**Interfaces:**
- Consumes: `createLinger`, `createTrail`, `createClock`.
- Produces: `makeField(random, { bend, depth, gap, branches }) → { vessels: Point[][], cells: [{ x, y, hand }] }`; `makeFields(random, settings)`; `VESSEL_HALF = 4`.
- Produces: `createLevel10(fields) → ejercicio`. `state()` agrega `cleared: 0..1` (campo actual) y `bleed: { x, y, hand } | null`. Mapa de caminos: `lanes` son los vasos del campo destacado, `[{ points, vessel: true }]`; `laneMap` les pone la clase `lane vessel` (rojo apagado, 8 de ancho).

**Decisiones**
- Vaso principal de y 20 a 130, `x = 100 + bend × sin(…)` con 1 onda (niveles con `bend` < 18) o 1.5, y fase al azar. Las ramas salen alternadas a cada lado, miden 26 y suben en diagonal.
- Celdas cada 4 unidades, dentro de la hoja. El tejido queda entre `gap` y `gap + depth` de la **orilla** del vaso principal, y a `gap` o más de la de cualquier rama. Celdas a la izquierda del vaso, para la izquierda; a la derecha, para la derecha.
- Una celda se retira al sumar 200 ms con la punta de **su** mano a 7 o menos: por eso solo funciona pasar despacio. Si la punta lleva 1.5 s sobre tejido sin retirar nada, `prompt()` dice «Más despacio: deja que el tejido se desprenda.»
- El campo termina al retirar 95 % de sus celdas. Las dos manos pueden trabajar a la vez o por turnos.
- Error: una punta a menos de 4 del centro de un vaso durante 0.2 s. Sangra en ese punto; no se retira tejido hasta que **la misma mano** se sostenga a 8 o menos del sangrado 0.5 s. Mientras sangra no se marca otro error, y después esa punta debe salir del vaso antes de que cuente otro.
- `resume` reinicia los contadores de falla. Un sangrado pendiente sigue pendiente.
- `needs()`: la mano que sangra; si no, `[]` mientras a las dos les quede tejido, o la única a la que le queda.
- Recorrido ideal por campo: `80 + 1.6 × celdas`.
- `hint()`: con sangrado, ese punto. Si no, por mano, la celda pendiente más cercana siguiendo una ruta de vecinos (cuadrícula de 4) que no pase a menos de 6 del centro de un vaso.
- Dibujo: por renglón, un `pen.line` por cada tramo seguido de celdas, amarillo pálido `rgb(240 214 140 / .8)`; vaso `#b3372f` que late entre 7 y 9 de ancho cada 900 ms; letra I o D al centro de cada zona pendiente; sangrado como círculo rojo con avance violeta.

- [ ] **Step 1: Escribir las pruebas** con un campo recto: vaso `[[P(100, 20), P(100, 130)]]` y celdas x 76–88 (izquierda) y 112–124 (derecha), y 60–88, cada 4.

```js
// 'pasar rápido no retira; despacio, sí' (dos partidas, `speed: 400` y `speed: 30`; de (82, 50) a (82, 98))
assert.equal(fast.state().cleared, 0); assert.ok(slow.state().cleared > 0.2);
// 'una zona solo la trabaja su pinza'
p.run(6000, { right: P(82, 74) }); assert.equal(game.state().cleared, 0);
// 'entrar al vaso sangra una sola vez y detiene el trabajo'
p.run(3000, { left: P(100, 74) }); assert.equal(game.state().errors, 1);
// 'sostener la punta sobre el sangrado lo detiene' (la prueba anterior siguió sobre él)
assert.equal(game.state().bleed, null);
// 'la otra pinza no detiene el sangrado': tras el error, izquierda lejos y derecha encima 2 s → bleed sigue
// 'cruzar el vaso de paso no es error': speed 90, de (82, 40) a (118, 40) → errors 0
// 'no ver la pinza no es error': ocultarla sobre el vaso 3 s → errors 0
// 'volver de la pausa con la punta en otro lado no es error'
// 'termina con 95 %': `finished` con cleared entre 0.95 y 1
// 'el tejido nunca llega al vaso' (10 niveles, 40 semillas): distancia de cada celda a todo vaso ≥ 4 + gap − 0.01
// 'los dos lados tienen tejido y todo cabe en la hoja' (mismas semillas)
```

En `tests/maps.test.js`: `laneMap` con un vaso contiene `class="lane vessel"`.

- [ ] **Step 2: Correr** `node --test tests/level10.test.js tests/maps.test.js`. Expected: FAIL, no existe `level10.js`; el mapa no tiene `vessel`.
- [ ] **Step 3: Implementar** `tissue.js`, `level10.js` y el vaso en `map.js` y `styles.css`.
- [ ] **Step 4: Registrar** `{ id: 10, title: 'Despega', unit: 'campos' }`. `settings`: `fields` 2 (1–3), 3 (4–7), 4 (8–10); `depth: ramp(22, 34)`, `bend: ramp(10, 26)`, `gap: ramp(9, 5, grade, 0.5)`, `branches: ramp(0, 3)`, `targetMs = fields × (6000 + 500 × depth)`. Textos:
  - `text`: «Retira el tejido pasando la punta despacio. Cada zona lleva la letra de su pinza. No toques el vaso: si sangra, sostén la punta encima hasta que pare.»
  - Clave 10 — errores: «Tocaste el vaso. Trabaja en paralelo a él, no hacia él.» · economía: «Tus pinzas recorrieron de más. Avanza en franjas y no regreses a donde ya está limpio.» · trabas: «Te detuviste a medio tejido. Avanza despacio, pero sin parar.»
- [ ] **Step 5: Correr** `npm test`. Expected: PASS, con los 10 niveles al 100 % sin errores y el rodeo por debajo de 100. Si un nivel resulta imposible con temblor, ajustar su medida y anotarlo para el usuario.
- [ ] **Step 6: Commit** `feat: ejercicio Despega`.

---

### Task 6: Menú e inicio por grupos

**Files:**
- Modify: `public/js/exercises.js`, `public/js/app.js` (`renderRecord`, `offerMenu`, `offerExercise`), `public/styles.css` (`#records`)
- Test: `tests/exercises.test.js`

**Interfaces:**
- Consumes: `EXERCISES` con los 10 ejercicios.
- Produces: `GROUPS = [{ name: 'Sin material', text, exercises }, { name: 'Con material', text, exercises }]`; un ejercicio con `material: true` va en el segundo. En `app.js`: `offerGroup(group)`.

- [ ] **Step 1: Escribir las pruebas**

```js
test('los ejercicios van en dos grupos y en el orden acordado', () => {
  assert.deepEqual(GROUPS.map((g) => [g.name, g.exercises.map((e) => e.title)]), [
    ['Sin material', ['Conoce tus pinzas', 'Sigue el camino', 'Sostén y trabaja', 'Dos a la vez', 'No lo pierdas',
      'Empuja la pelota', 'La camilla', 'Aparta y trabaja', 'Despega']],
    ['Con material', ['Transferencia']],
  ]);
  assert.deepEqual(GROUPS.flatMap((g) => g.exercises), EXERCISES);
  assert.equal(LEVELS.length, 100);
});
test('terminar antes de empezar o a medias deja un mapa legible', () => {
  for (const { exercise, settings } of LEVELS.filter((l) => l.exercise.id >= 7)) {
    const game = exercise.create(settings, seeded(3)), p = player(game);
    for (const ms of [0, 4000]) {
      p.run(ms);
      const s = game.state();
      const svg = s.lanes ? laneMap(s) : mapSvg({ targets: s.targets, done: s.done, lines: s.lines, detour: null });
      assert.doesNotMatch(svg, /NaN|undefined/, exercise.title);
      assert.equal(s.finished, false);
    }
  }
});
```

- [ ] **Step 2: Correr** `node --test tests/exercises.test.js`. Expected: FAIL, no se exporta `GROUPS`.
- [ ] **Step 3: Implementar `GROUPS`** con estos textos: «Solo necesitas la caja, la hoja y tus pinzas.» y «Necesitas seis aros o ligas gruesas de color.»
- [ ] **Step 4: Implementar el menú.**
  - `offerMenu`: título «Elige qué practicar», texto «Cada ejercicio tiene 10 niveles.», botones Sin material, Con material, Minijuegos, Recalibrar, Inicio. Principal: el primer grupo con niveles sin superar; si no hay, Minijuegos.
  - `offerGroup`: título y texto del grupo, un botón por ejercicio y Regresar (a `offerMenu`). Principal: el primer ejercicio sin completar.
  - `offerExercise`: el botón «Ejercicios» regresa a su grupo.
  - Inicio: un renglón por grupo, «N de 90» y «N de 10» o «Sin empezar», sin numeración.
- [ ] **Step 5: Correr** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: menú por grupos, con y sin material`.

---

### Task 7: Comprobar en el navegador y poner las guías al día

**Files:**
- Modify: `README.md`, `PRODUCT.md`, `docs/prueba-en-caja.md`; lo que las comprobaciones pidan corregir, con su prueba

- [ ] **Step 1: Jugar en Chrome con `?demo=1`** (`scripts/serve.mjs`) los niveles 1 y 10 de cada ejercicio nuevo hasta el resultado. Expected: 100 % y 0 errores; sin mensajes en la consola; el mapa corresponde a lo jugado.
- [ ] **Step 2: Comprobar Pausa, Continuar, Reiniciar y Terminar** en los cuatro. Expected: el reloj se detiene; Reiniciar empieza de cero sin guardar; Terminar muestra «Ejercicio incompleto» con mapa.
- [ ] **Step 3: Medir que nada se desborda** en 667 × 300 y 800 × 313: menú, ambos grupos, los diez paneles de niveles, la descripción más larga y los resultados nuevos; el inicio en 360 y 390 de ancho. Expected: `scrollHeight <= clientHeight` y `scrollWidth <= clientWidth`.
- [ ] **Step 4: Ver capturas** de los cuatro ejercicios en juego. Expected: se distinguen sobre fondo claro y oscuro, la punta no queda tapada y las letras I y D se leen.
- [ ] **Step 5: Medir el costo por cuadro** de `update` + `draw` en el nivel 10 de Despega y de Empuja la pelota, con la CPU 4 veces más lenta. Expected: menos de 8 ms en promedio.
- [ ] **Step 6: Actualizar las guías:** diez ejercicios en dos grupos (README y PRODUCT); en PRODUCT, que los nuevos solo se han probado con pinzas simuladas; en `prueba-en-caja.md`, jugar el nivel 1 de cada uno y anotar errores inventados y si se siente posible.
- [ ] **Step 7: Correr** `npm test` y el detector de impeccable sobre lo cambiado. Expected: 0 fallas y `[]`.
- [ ] **Step 8: Commit** `docs: guías al día con los ejercicios sin material`. Enseñar al usuario y pedir permiso para publicar.
