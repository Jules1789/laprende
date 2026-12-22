# Prototipo de seguimiento y Nivel 1: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Página web que sigue dos pinzas marcadas con cinta de color desde la cámara del teléfono y permite jugar y calificar el Nivel 1, "Conoce tus pinzas".

**Architecture:** La lógica (color, seguimiento, calibración, movimiento, juego, calificación) vive en módulos puros que se prueban en Node. `app.js` los une con la cámara y un solo canvas, donde el cuadro de video y los gráficos se dibujan juntos para que no se desfasen. Un modo demo con pinzas sintéticas permite probar todo sin teléfono.

**Tech Stack:** HTML, CSS y JavaScript (módulos ES), Canvas 2D, `node --test`, servidor HTTPS local en Node. Sin dependencias ni compilación.

**Spec:** `docs/superpowers/specs/2026-12-22-simulador-laparoscopia-design.md`

## Global Constraints

- Todo el texto visible va en español.
- El video se procesa en el teléfono; no se graba ni se envía. Ninguna petición a otros servidores.
- Porcentaje = 20 % velocidad + 80 % calidad.
- Estrellas: 1 desde 50 %, 2 desde 70 %, 3 solo con 100 %. Un ejercicio incompleto no recibe estrellas.
- Aceptación en caja real: al menos 25 cuadros por segundo; cada pinza visible detectada en al menos 95 % de los cuadros; sin retraso que estorbe.
- Tipos comunes: `Point = {x, y}`; `Image = {data, width, height}` (RGBA, como `ImageData`); `Hands = {left: Point|null, right: Point|null}`; los tiempos van en milisegundos.
- La hoja mide 200 × 150 mm entre marcas; origen arriba a la izquierda.

## Review Focus

1. Las dos cintas tienen colores parecidos: se rechaza la calibración y se pide otra cinta (Tarea 1).
2. Una pinza sale de la imagen y reaparece lejos: ese salto no suma recorrido (Tarea 3).
3. Las esquinas se tocan en desorden o casi en línea: se pide repetir (Tarea 2).
4. Entra una llamada o se gira el teléfono a mitad del ejercicio: el reloj se detiene; si giró, se recalibra (Tareas 4 y 6).
5. Se niega el permiso de cámara: aparece un mensaje que explica cómo activarlo, no una pantalla negra (Tarea 6).

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `public/js/color.js`, `tracker.js` | Reconocer un color y localizar la cinta |
| `public/js/calibration.js` | Convertir píxeles a milímetros |
| `public/js/motion.js` | Recorrido, pausas y visibilidad |
| `public/js/level1.js` | Reglas del Nivel 1 |
| `public/js/scoring.js`, `records.js` | Calificación y récords |
| `public/js/camera.js`, `demo.js`, `app.js` | Cámara, demo y pantallas |
| `public/index.html`, `styles.css`, `hoja.html` | Interfaz y hoja imprimible |
| `scripts/serve.mjs` | Servidor local seguro |

---

### Task 1: Color y seguimiento

**Files:** Create `package.json`, `.gitignore`, `public/js/color.js`, `public/js/tracker.js`, `tests/helpers.js`; Test `tests/tracker.test.js`

**Interfaces — Produces:**
- `rgbToHsv(r, g, b) -> {h, s, v}`: h de 0 a 360, s y v de 0 a 1
- `sampleProfile(image, x, y, radius = 4) -> {h} | null`: media circular del tono; `null` si s < 0.35 o v < 0.2
- `profilesTooClose(a, b) -> boolean`: diferencia circular de tono menor de 40
- `findMarker(image, profile, minPixels = 12) -> {x, y, pixels} | null`
- `tests/helpers.js`: `makeImage(width, height, rgb)` y `fillRect(image, x, y, w, h, rgb)`

- [ ] **Step 1:** `git init`. Crear `package.json` con `"type": "module"` y scripts `test: node --test` y `start: node scripts/serve.mjs`. En `.gitignore`: `.cert/`.
- [ ] **Step 2: Escribir las pruebas**

```js
const VERDE = [20, 200, 60], AZUL = [20, 60, 220], ROJO = [220, 20, 20];

test('localiza el centro de la cinta', () => {
  const img = makeImage(320, 240, [120, 120, 120]);
  fillRect(img, 100, 50, 10, 10, VERDE);
  const m = findMarker(img, sampleProfile(img, 105, 55));
  assert.ok(Math.abs(m.x - 104.5) < 1 && Math.abs(m.y - 54.5) < 1);
});
test('elige la mancha más grande, no un reflejo', () => {
  const img = makeImage(320, 240, [120, 120, 120]);
  fillRect(img, 100, 50, 10, 10, VERDE);
  fillRect(img, 250, 200, 4, 4, VERDE);
  assert.ok(findMarker(img, { h: 133 }).x < 110);
});
test('sin cinta devuelve null', () =>
  assert.equal(findMarker(makeImage(320, 240, [120, 120, 120]), { h: 133 }), null));
test('un gris no sirve como color', () =>
  assert.equal(sampleProfile(makeImage(20, 20, [120, 120, 120]), 10, 10), null));
test('el rojo funciona aunque su tono cruce de 360 a 0', () => {
  const img = makeImage(320, 240, [120, 120, 120]);
  fillRect(img, 100, 50, 10, 10, ROJO);
  assert.ok(findMarker(img, { h: 358 }));
});
test('rechaza cintas parecidas', () => {
  assert.equal(profilesTooClose({ h: 350 }, { h: 10 }), true);
  assert.equal(profilesTooClose({ h: 133 }, { h: 228 }), false);
});
```

- [ ] **Step 3:** `npm test`. Esperado: FAIL, módulos inexistentes.
- [ ] **Step 4:** Implementar. Un píxel coincide con tono a ±18, s ≥ 0.35 y v ≥ 0.2. `findMarker` agrupa píxeles vecinos (4 direcciones, pila iterativa) y devuelve el centro del grupo mayor.
- [ ] **Step 5:** `npm test`. Esperado: PASS.
- [ ] **Step 6:** Commit: `feat: seguimiento de cintas por color`.

### Task 2: Calibración de la hoja

**Files:** Create `public/js/calibration.js`, `public/hoja.html`; Test `tests/calibration.test.js`

**Interfaces — Produces:**
- `SHEET = {width: 200, height: 150}`
- `computeHomography(corners) -> number[9] | null`: esquinas en orden arriba izquierda, arriba derecha, abajo derecha, abajo izquierda
- `invert(H) -> number[9]`; `applyHomography(H, point) -> Point`. `H` va de píxeles a mm.

- [ ] **Step 1: Escribir las pruebas**

```js
const esquinas = [{x:60,y:40},{x:260,y:50},{x:300,y:220},{x:20,y:210}];
const cerca = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 0.01;

test('las esquinas corresponden a la hoja', () => {
  const H = computeHomography(esquinas);
  assert.ok(cerca(applyHomography(H, esquinas[0]), {x:0,y:0}));
  assert.ok(cerca(applyHomography(H, esquinas[2]), {x:200,y:150}));
});
test('ida y vuelta conserva el punto', () => {
  const H = computeHomography(esquinas), p = {x:150,y:120};
  assert.ok(cerca(applyHomography(invert(H), applyHomography(H, p)), p));
});
test('rechaza esquinas en desorden', () =>
  assert.equal(computeHomography([esquinas[0], esquinas[2], esquinas[1], esquinas[3]]), null));
test('rechaza esquinas casi en línea', () =>
  assert.equal(computeHomography([{x:0,y:0},{x:100,y:1},{x:200,y:0},{x:300,y:1}]), null));
```

- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar con un sistema lineal de 8 × 8. Devolver `null` si el cuadrilátero no es convexo en sentido horario o su área es menor de 1000 px².
- [ ] **Step 4:** Crear `hoja.html`: carta horizontal, medidas en mm, cuatro cruces numeradas del 1 al 4 a 200 × 150 mm, línea central que separa las zonas IZQUIERDA y DERECHA, y el aviso "Imprime al 100 %, sin ajustar a la página".
- [ ] **Step 5:** `npm test`. Esperado: PASS.
- [ ] **Step 6:** Commit: `feat: calibración y hoja imprimible`.

### Task 3: Medición del movimiento

**Files:** Create `public/js/motion.js`; Test `tests/motion.test.js`

**Interfaces — Produces:** `createMotion() -> {add(hands, t), summary()}`; posiciones en mm. `summary() -> {pathMm: {left, right}, pauses, visibleRatio: {left, right}}`

- [ ] **Step 1: Escribir las pruebas**

```js
const der = (x) => ({ left: null, right: { x, y: 0 } });

test('suma el recorrido', () => {
  const m = createMotion();
  [0, 10, 20].forEach((x, i) => m.add(der(x), i * 40));
  assert.equal(m.summary().pathMm.right, 20);
});
test('ignora el temblor de la detección', () => {
  const m = createMotion();
  for (let i = 0; i < 50; i++) m.add(der(i % 2), i * 40);
  assert.equal(m.summary().pathMm.right, 0);
});
test('reaparecer lejos no suma recorrido', () => {
  const m = createMotion();
  m.add(der(0), 0);
  for (let t = 40; t <= 400; t += 40) m.add({ left: null, right: null }, t);
  m.add(der(150), 440);
  assert.equal(m.summary().pathMm.right, 0);
});
test('cuenta una sola pausa por cada vez que se traba', () => {
  const m = createMotion();
  for (let t = 0; t <= 5000; t += 40) m.add(der(0), t);
  assert.equal(m.summary().pauses, 1);
});
test('no ver las pinzas no es una pausa', () => {
  const m = createMotion();
  for (let t = 0; t <= 5000; t += 40) m.add({ left: null, right: null }, t);
  assert.equal(m.summary().pauses, 0);
  assert.equal(m.summary().visibleRatio.right, 0);
});
```

- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Suma solo avances de al menos 1.5 mm desde el último punto aceptado; tras más de 200 ms sin ver la pinza, reinicia ese punto. Hay pausa cuando, con al menos una pinza visible, ninguna se aleja 5 mm de donde estaba durante 2000 ms.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: medición del movimiento`.

### Task 4: Reglas del Nivel 1

**Files:** Create `public/js/level1.js`; Test `tests/level1.test.js`

**Interfaces — Produces:**
- `makeTargets(random = Math.random, count = 10) -> {x, y, hand: 'left'|'right'}[]`
- `createLevel1(targets) -> {update(hands, t) -> event[], pause(t), resume(t), state()}`; eventos `'hit' | 'wrong-hand' | 'finished'`
- `state() -> {index, current, errors, elapsedMs, idealMm, finished}`

- [ ] **Step 1: Escribir las pruebas**

```js
const T = [{ x: 50, y: 50, hand: 'left' }, { x: 150, y: 50, hand: 'right' }];
const enA = { left: { x: 50, y: 50 }, right: null };
const enB = { left: null, right: { x: 150, y: 50 } };

test('los blancos alternan manos y caben en la hoja', () => {
  const ts = makeTargets();
  assert.equal(ts.length, 10);
  ts.forEach((t, i) => {
    assert.equal(t.hand, i % 2 ? 'right' : 'left');
    assert.ok(t.x >= 20 && t.x <= 180 && t.y >= 20 && t.y <= 130);
  });
});
test('exige mantener la punta 300 ms', () => {
  const g = createLevel1(T);
  g.update(enA, 0);
  assert.deepEqual(g.update(enA, 200), []);
  assert.deepEqual(g.update(enA, 300), ['hit']);
});
test('la pinza equivocada cuenta un error por entrada', () => {
  const g = createLevel1(T);
  for (let t = 0; t <= 1000; t += 100) g.update({ left: null, right: { x: 50, y: 50 } }, t);
  assert.equal(g.state().errors, 1);
  assert.equal(g.state().index, 0);
});
test('termina tras el último blanco', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(enA, 300); g.update(enB, 400);
  assert.deepEqual(g.update(enB, 700), ['hit', 'finished']);
  assert.equal(g.state().elapsedMs, 700);
});
test('una interrupción no cuenta en el tiempo', () => {
  const g = createLevel1(T);
  g.update(enA, 0); g.update(enA, 300);
  g.pause(400); g.resume(60400);
  g.update(enB, 60500); g.update(enB, 60800);
  assert.equal(g.state().elapsedMs, 800);
});
```

- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Radio de acierto de 10 mm; blancos consecutivos a 40 mm o más. El reloj inicia en el primer `update`. `idealMm` suma, por mano, las rectas desde su primera posición vista y entre sus blancos. `pause` también reinicia la permanencia sobre el blanco.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: reglas del Nivel 1`.

### Task 5: Calificación y récords

**Files:** Create `public/js/scoring.js`, `public/js/records.js`; Test `tests/scoring.test.js`

**Interfaces — Produces:**
- `score({finished, elapsedMs, targetMs, pathMm, idealMm, errors, pauses}) -> {percent, stars, speed, quality, parts: {economy, errors, pauses}}`; `pathMm` es el total de ambas manos y todos los resultados son enteros de 0 a 100, salvo `stars`
- `LEVEL1_TARGET_MS = 30000`
- `loadRecord(storage, level) -> {percent, stars} | null`; `saveRecord(storage, level, result) -> boolean` (`true` si es récord). Clave: `lap.record.<level>`

- [ ] **Step 1: Escribir las pruebas**

```js
const base = { finished: true, elapsedMs: 30000, targetMs: 30000,
  pathMm: 1500, idealMm: 1000, errors: 0, pauses: 0 };

test('ejercicio perfecto', () => {
  const r = score(base);
  assert.equal(r.percent, 100); assert.equal(r.stars, 3);
});
test('la prisa descuidada no gana estrellas', () => {
  const r = score({ ...base, elapsedMs: 10000, errors: 5, pathMm: 4500 });
  assert.equal(r.quality, 37); assert.equal(r.percent, 49); assert.equal(r.stars, 0);
});
test('lento pero limpio conserva la calidad', () => {
  const r = score({ ...base, elapsedMs: 90000 });
  assert.equal(r.speed, 0); assert.equal(r.percent, 80); assert.equal(r.stars, 2);
});
test('casi perfecto no llega a tres estrellas', () => {
  const r = score({ ...base, elapsedMs: 30500 });
  assert.equal(r.percent, 99); assert.equal(r.stars, 2);
});
test('incompleto no recibe estrellas', () =>
  assert.equal(score({ ...base, finished: false }).stars, 0));
test('solo guarda si mejora, y tolera datos dañados', () => {
  const d = {}, s = { getItem: k => d[k] ?? null, setItem: (k, v) => { d[k] = v; } };
  assert.equal(saveRecord(s, 'nivel1', { percent: 70, stars: 2 }), true);
  assert.equal(saveRecord(s, 'nivel1', { percent: 60, stars: 1 }), false);
  d['lap.record.nivel1'] = '{roto';
  assert.equal(loadRecord(s, 'nivel1'), null);
});
```

- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Velocidad: 100 hasta la meta y baja en línea recta a 0 en tres veces la meta. Calidad = 50 % economía + 30 % errores + 20 % pausas. Economía = `min(100, 150 × idealMm / pathMm)`, o 0 si `pathMm` es 0. Errores y pausas: 100 menos 20 por cada uno, mínimo 0. Redondear solo al devolver; `percent` se redondea hacia abajo. Si `storage` falla, no lanzar error.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: calificación y récords`.

### Task 6: Pantallas, cámara y modo demo

**Files:** Create `public/index.html`, `public/styles.css`, `public/js/camera.js`, `public/js/demo.js`, `public/js/app.js`, `scripts/serve.mjs`; Test `tests/camera.test.js`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces: `cameraErrorMessage(error) -> string`; `startCamera(video) -> Promise<void>`; `createDemo() -> {draw(ctx, t, current)}`, que dibuja hoja y pinzas sintéticas, con la que corresponde yendo a `current`.

- [ ] **Step 1: Escribir las pruebas**

```js
test('explica los fallos de cámara', () => {
  assert.match(cameraErrorMessage({ name: 'NotAllowedError' }), /permiso/i);
  assert.match(cameraErrorMessage({ name: 'NotFoundError' }), /no se encontró/i);
  assert.match(cameraErrorMessage({ name: 'NotReadableError' }), /otra aplicación/i);
  assert.ok(cameraErrorMessage({ name: 'Raro' }).length > 0);
});
```

- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `camera.js`: cámara trasera, 1280 × 720 ideal, 30 cuadros, sin audio.
- [ ] **Step 4:** Implementar `serve.mjs`: sirve solo `public/`. `npm start -- --http` usa `http://localhost:8080`; `npm start` usa HTTPS en el puerto 8443, con un certificado propio creado con `openssl` en `.cert/`, e imprime la dirección de la red local.
- [ ] **Step 5:** Implementar el flujo: Inicio (récord y enlace a la hoja) → Cámara → tocar las 4 esquinas → tocar cinta izquierda → tocar cinta derecha → Prueba de seguimiento → Nivel 1 → Resultado con estrellas, porcentaje y desglose.
  - Analizar cada cuadro reducido a 320 px de ancho; dibujar video y gráficos en el mismo canvas.
  - Prueba de seguimiento: 10 s con ambas pinzas a la vista. Muestra cuadros por segundo y porcentaje detectado por pinza, y marca si cumplen 25 y 95 %.
  - Si en el Nivel 1 la pinza del blanco actual se ve en menos de 80 % de los cuadros, mostrar "Seguimiento insuficiente" y no guardar récord.
  - `visibilitychange` pausa y reanuda con un botón. Si cambia la orientación, termina el intento y pide recalibrar.
  - Botones de al menos 44 px; blancos distinguidos por color y por letra, I o D.
- [ ] **Step 6:** Implementar `?demo=1`, que sustituye la cámara y calibra automáticamente.
- [ ] **Step 7:** `npm test`. Esperado: PASS.
- [ ] **Step 8:** Con `npm start -- --http`, abrir `http://localhost:8080/?demo=1` a 812 × 375. Esperado: el Nivel 1 termina con 10 aciertos, aparece el resultado, el récord persiste al recargar y la consola no tiene errores.
- [ ] **Step 9:** Commit: `feat: prototipo jugable con demo`.

### Task 7: Prueba en la caja real

**Files:** Create `docs/prueba-en-caja.md`

- [ ] **Step 1:** Escribir la guía para el médico: imprimir la hoja, poner cinta verde en la pinza izquierda y azul en la derecha, iluminar, fijar el teléfono, abrir la dirección local en la misma red wifi y aceptar el aviso del certificado propio. Incluir una tabla para anotar teléfono, cuadros por segundo, detección por pinza, retraso percibido y resultado.
- [ ] **Step 2:** Commit: `docs: guía de prueba en caja`.
- [ ] **Step 3:** El médico hace la prueba. **No avanzar al Nivel 2 hasta tener sus resultados.** Si cumple los criterios, se planea la transferencia; si no, primero se ajustan luz y marcas.
