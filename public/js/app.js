import { toGray } from './instruments.js';
import { createScan } from './scan.js';
import { createSheetTracker, sheetArea } from './sheet.js';
import { SHEET, applyHomography } from './calibration.js';
import { createMotion } from './motion.js';
import { makeTargets, createLevel1 } from './level1.js';
import { createCountdown } from './countdown.js';
import { createLossWatch, judgeTest, MIN_FPS, MIN_DETECTION } from './tracking.js';
import { score, PRECISION_WEIGHTS } from './scoring.js';
import { loadRecord, saveRecord, loadPoints, savePoints } from './records.js';
import { addAttempt } from './history.js';
import { createProgressScreen } from './progress.js';
import { createRoute, detourExcess, findDetour } from './route.js';
import { mapSvg, transferMap, laneMap, podiumSvg } from './map.js';
import { coach, nextGoal } from './coach.js';
import { createTransfer, transferNotice } from './transfer.js';
import { CIRCLES } from './level2.js';
import { GROUPS, LEVELS as ALL_LEVELS } from './exercises.js';
import { GRADES, EVERY_GRADE } from './grades.js';
import { MINIGAMES, seeded } from './minigames.js';
import { createParty, DIFFICULTIES } from './party.js';
import { createPen } from './pen.js';
import { createSound } from './sound.js';
import { startCamera, stopCamera, setTorch, cameraErrorMessage } from './camera.js';
import { createFullscreen } from './fullscreen.js';
import { setupInstall } from './install.js';
import { setupUpdate, versionLabel } from './update.js';
import { VERSION } from './version.js';
import { createDemo } from './demo.js';

const ANALYSIS_WIDTH = 320;
const TEST_MS = 10000;
const MIN_VISIBLE = 0.8;
const NAMES = { left: 'izquierda', right: 'derecha' };
const LETTERS = { left: 'I', right: 'D' };
const HANDS = ['left', 'right'];
const BURST_MS = 800;
const SCAN_HINT_MS = 6000, PAIR_MS = 700;

const $ = (id) => document.getElementById(id);
const view = $('view'), video = $('video');
const ctx = view.getContext('2d');
const pen = createPen(ctx), MARK = pen.mark;
const small = document.createElement('canvas');
const smallCtx = small.getContext('2d', { willReadFrequently: true });

const demo = new URLSearchParams(location.search).has('demo') ? createDemo() : null;
// La demostración no debe pisar el récord de quien practica.
const suffix = demo ? '-demo' : '';
const LEVELS = ALL_LEVELS.map((l) => ({ ...l, key: l.key + suffix }));
const levelsOf = (exercise) => LEVELS.filter((l) => l.exercise === exercise);
const storage = (() => { try { return localStorage; } catch { return null; } })();

// home | corners | scan | idle | countdown | test | place | level | paused | result
const sound = createSound(storage);
const fullscreen = createFullscreen(document, screen);
let mode = 'home';
let running = false;
let image = null;           // último cuadro reducido, a color
let gray = null;            // y en grises
let corners = [];           // en píxeles del cuadro reducido
let area = null;            // zona de trabajo, según las cruces
let sheet = null;           // sigue las cruces si la hoja se corre
let scan = null, scanStep = '', unseenSince = null, pairSince = null;
let tracker = null;         // resultado del escaneo: { hands, find }
let frames = 0;
let pointer = null;         // dedo sobre la imagen, en píxeles del cuadro reducido
let test = null, level = null, motion = null;
let number = 1;             // ejercicio que se juega (su `id`); 0 en los minijuegos
let current = LEVELS[0];    // nivel que se juega
let mini = null;            // minijuego en curso: { game, grade }
let party = null;           // torneo en curso
let bursts = [];            // «+1» que suben desde donde se ganó
const transfer = createTransfer(); // recuerda el color de los aros
let targets = [], route = null; // para el mapa del resultado; no se guarda
let watch = null;           // pinzas que se dejaron de ver
let lossShown = false, noticeUntil = 0;
let countdown = null;       // { clock, then }
let moved = false;          // el teléfono giró y la calibración ya no sirve
let promptTimer = 0;
let torch = false;          // el flash se pidió encendido
let relit = false;          // cambió la luz: hay que volver a aprender las cruces

// ---------- Interfaz ----------

function showPrompt(text, { bad = false, ms = 0 } = {}) {
  clearTimeout(promptTimer);
  $('prompt').hidden = !text;
  // Reescribir el mismo texto en cada cuadro satura a los lectores de pantalla.
  if ($('prompt').textContent !== text) $('prompt').textContent = text;
  $('prompt').classList.toggle('bad', bad);
  if (ms) promptTimer = setTimeout(() => showPrompt(''), ms);
}

const notSeen = (hands) => (hands.length === 2
  ? 'No veo ninguna pinza.'
  : `No veo la pinza ${NAMES[hands[0]]} (${LETTERS[hands[0]]}).`);

const starsHtml = (n) => `<div class="stars" role="img" aria-label="${n} de 3 estrellas">${[1, 2, 3].map((i) =>
  `<svg viewBox="0 0 48 46" aria-hidden="true"><path class="star${i <= n ? ' on' : ''}" d="M24 3l6.4 13.6 14.6 2-10.7 10.3L37 44 24 36.6 11 44l2.7-15.1L3 18.6l14.6-2z"/></svg>`).join('')}</div>`;

/** rows: [nombre, valor, clase]. Con `map` el panel ocupa toda la pantalla. */
function showPanel({ title, text = '', stars = null, goal = '', isRecord = false, grid = null, rows = [], map = '', legend = true, primary = 0, actions }) {
  showPrompt('');
  $('hud').hidden = $('tools').hidden = $('count').hidden = true;
  $('panel').className = `${map ? 'result' : ''}${stars === null ? '' : ' scored'}`;
  $('panel-title').textContent = title;
  $('panel-text').textContent = text;
  $('panel-score').hidden = stars === null;
  $('panel-stars').innerHTML = stars === null ? '' : starsHtml(stars);
  $('panel-goal').textContent = goal;
  $('panel-goal').classList.toggle('record', isRecord);
  $('panel-map').hidden = !map;
  $('panel-map').innerHTML = map && (legend
    ? `${map}<div class="legend"><span class="left">${number === 2 ? 'Ida, desde la izquierda' : 'Izquierda'}</span><span class="right">${number === 2 ? 'Regreso' : 'Derecha'}</span></div>` : map);
  $('panel-rows').replaceChildren(...rows.flatMap(([label, value, kind = '']) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    dt.className = kind === 'bad' ? '' : kind;
    dd.className = kind;
    return [dt, dd];
  }));
  $('panel-grid').hidden = !grid;
  $('panel-grid').replaceChildren(...(grid ?? []).map(({ grade, stars, note = '', next, run }) => {
    const button = document.createElement('button');
    button.className = next ? 'next' : '';
    button.innerHTML = `<b>${grade}</b>${stars === undefined ? `<small>${note}</small>` : starsHtml(stars)}`;
    button.setAttribute('aria-label', `Nivel ${grade}, ${stars === undefined ? note : `${stars} de 3 estrellas`}`);
    button.addEventListener('click', () => { $('panel').hidden = true; run(); });
    return button;
  }));
  $('panel-actions').replaceChildren(...actions.map(([label, run], i) => {
    const button = document.createElement('button');
    button.textContent = label;
    if (i === primary) button.className = 'primary';
    button.addEventListener('click', () => { $('panel').hidden = true; run(); });
    return button;
  }));
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  $('panel-title').focus({ preventScroll: true });
}

const progressScreen = createProgressScreen({ storage, levels: LEVELS, demo: Boolean(demo), onClose: goHome });

const starsIn = (level) => loadRecord(storage, level.key)?.stars ?? 0;
const passed = (exercise) => levelsOf(exercise).filter(starsIn).length;
const unfinished = (exercise) => passed(exercise) < GRADES;

function renderRecord() {
  $('records').replaceChildren(...GROUPS.map(({ name, exercises }) => {
    const item = document.createElement('li'), done = exercises.reduce((sum, e) => sum + passed(e), 0);
    item.innerHTML = `<span>${name}</span><span class="best">${done ? `${done} de ${GRADES * exercises.length}` : 'Sin empezar'}</span>`;
    return item;
  }));
  $('progress-open').hidden = !progressScreen.available();
}

const soundLabel = () => (sound.enabled() ? 'Quitar sonido' : 'Poner sonido');
function toggleSound() {
  sound.toggle();
  sound.unlock();
  $('sound').textContent = soundLabel();
}

function goHome() {
  running = false;
  mode = 'home';
  stopCamera(video);
  torch = false;
  renderTorch();
  fullscreen.exit();
  $('stage').hidden = $('progress').hidden = true;
  $('home').hidden = false;
  renderRecord();
}

// ---------- Inicio y calibración ----------

async function start() {
  $('start').disabled = true;
  $('home').hidden = true;
  $('stage').hidden = false;
  $('panel').hidden = true;
  fullscreen.enter(); // antes de esperar la cámara: después ya no cuenta como toque
  try {
    if (!demo) {
      await startCamera(video);
      const [track] = video.srcObject.getVideoTracks();
      track.addEventListener('mute', interrupt);
      track.addEventListener('ended', cameraLost);
      if (torch) await relightTorch();
    }
    keepAwake();
    running = true;
    beginCalibration();
    nextFrame();
  } catch (error) {
    mode = 'idle';
    showPanel({
      title: 'No se pudo usar la cámara',
      text: cameraErrorMessage(error),
      actions: [['Volver a intentar', start], ['Inicio', goHome]],
    });
  } finally {
    $('start').disabled = false;
  }
}

function cameraLost() {
  running = false;
  mode = 'idle';
  level = null;
  showPanel({
    title: 'Se perdió la cámara',
    text: 'El teléfono cerró la cámara. Ábrela de nuevo para seguir.',
    actions: [['Abrir la cámara', start], ['Inicio', goHome]],
  });
}

function keepAwake() {
  navigator.wakeLock?.request('screen').catch(() => {});
}

function beginCalibration() {
  corners = [];
  area = null;
  number = 1;
  sheet = scan = tracker = null;
  level = test = countdown = null;
  demo?.removeRings();
  moved = false;
  $('hud').hidden = $('count').hidden = true;
  $('tools').hidden = false;
  mode = 'corners';
  if (demo) return calibrateDemo();
  askCorner();
}

const askCorner = () => showPrompt(corners.length ? `Toca la cruz ${corners.length + 1}.` : 'Toca la cruz 1. Puedes deslizar el dedo para afinar.');

function calibrateDemo() {
  draw(performance.now());
  const k = small.width / view.width;
  setCorners(demo.corners.map(({ x, y }) => ({ x: x * k, y: y * k })));
  sheet = createSheetTracker(gray, small.width, small.height, corners);
  offerScan();
}

function setCorners(points) {
  const found = sheetArea(points, small.width, small.height);
  if (!found) return false;
  corners = points;
  area = found;
  return true;
}

function handleTap(point) {
  corners.push(point);
  if (corners.length < 4) return askCorner();
  if (!setCorners(corners)) {
    corners = [];
    return showPrompt('No reconocí la hoja. Toca las cruces en orden: 1, 2, 3 y 4. La 1 debe verse arriba a la izquierda.', { bad: true });
  }
  sheet = createSheetTracker(gray, small.width, small.height, corners);
  offerScan();
}

// ---------- Flash y pantalla completa ----------

const NO_TORCH = 'Este navegador no deja encender el flash. Ilumina la caja con una lámpara.';

function renderTorch() {
  $('torch').setAttribute('aria-pressed', torch);
  $('torch').setAttribute('aria-label', torch ? 'Apagar flash' : 'Encender flash');
}

/** Devuelve false si no se pudo. Con otra luz, lo aprendido de la caja ya no sirve. */
async function toggleTorch() {
  if (!await setTorch(video, !torch)) return false;
  torch = !torch;
  relit = true;
  renderTorch();
  return true;
}

/** La cámara apaga el flash al cerrarse o al salir de la app. */
async function relightTorch() {
  torch = await setTorch(video, true);
  renderTorch();
}

async function torchButton() {
  const done = await toggleTorch();
  if (mode === 'scan') return offerScan(done ? undefined : NO_TORCH);
  if (mode !== 'corners' || done) return;
  showPrompt(NO_TORCH, { bad: true });
  promptTimer = setTimeout(() => { if (mode === 'corners') askCorner(); }, 4000);
}

function renderFullscreen() {
  $('full').hidden = !fullscreen.offered();
}

// ---------- Escaneo de las pinzas ----------

const SCAN_INTRO = 'La app va a aprender cómo se ve la caja vacía y luego cada pinza. Saca las dos pinzas y no muevas el teléfono. Después sigue las indicaciones, sin tocar la pantalla.';

function offerScan(text = SCAN_INTRO) {
  mode = 'idle';
  scan = tracker = null;
  showPanel({
    title: 'Escanea tus pinzas',
    text,
    actions: [
      ['Empezar escaneo', () => getReady(beginScan, { text: 'Saca las dos pinzas de la caja.', back: () => offerScan() })],
      ...(demo ? [] : [[torch ? 'Apagar flash' : 'Encender flash', async () => offerScan(await toggleTorch() ? undefined : NO_TORCH)]]),
      ['Marcar de nuevo las cruces', beginCalibration],
    ],
  });
}

function beginScan() {
  if (relit) sheet = createSheetTracker(gray, small.width, small.height, corners);
  relit = false;
  scan = createScan(small.width, small.height);
  scanStep = 'empty';
  unseenSince = pairSince = null;
  $('tools').hidden = false;
  mode = 'scan';
}

function updateScan({ step, progress, problem, found }, t) {
  if (step !== scanStep) {
    sound.play('hit');
    scanStep = step;
    unseenSince = null;
  }
  if (step === 'done') {
    tracker = scan.result();
    scan = null;
    return offerTest();
  }
  if (step === 'empty') return showPrompt('Aprendiendo la caja vacía. No metas las pinzas.');
  if (step === 'clear') return showPrompt('Listo. Saca la pinza izquierda.');
  const name = NAMES[step];
  if (found.length < 2) pairSince = null;
  else pairSince ??= t;
  if (pairSince !== null && t - pairSince > PAIR_MS) return showPrompt(`Veo dos pinzas. Deja solo la ${name}.`, { bad: true });
  if (problem) return showPrompt('Esa entra igual que la izquierda. Sácala y mete la derecha por el otro lado.', { bad: true });
  if (found.length) unseenSince = null;
  else unseenSince ??= t;
  if (unseenSince !== null && t - unseenSince > SCAN_HINT_MS) {
    return showPrompt(`No veo la pinza ${name}. Muévela sobre la hoja. Si sigue igual, agrega luz.`, { bad: true });
  }
  showPrompt(`Mete solo la pinza ${name} y recorre toda la hoja. ${Math.floor(progress * 100)} %`);
}

// ---------- Cuenta regresiva ----------

/** Da tiempo de retomar las pinzas: para tocar la pantalla hubo que soltar una. */
function getReady(then, { text = 'Toma las dos pinzas.', back = null } = {}) {
  countdown = { clock: createCountdown(), then, back, shown: null };
  mode = 'countdown';
  $('count').textContent = '';
  $('count').hidden = false;
  showPrompt(text);
}

function updateCountdown(t) {
  const left = countdown.clock.update(t);
  if (left !== countdown.shown) {
    countdown.shown = left;
    $('count').textContent = left;
    sound.play(left > 0 ? 'tick' : 'go');
  }
  if (left > 0) return;
  const { then } = countdown;
  countdown = null;
  $('count').hidden = true;
  showPrompt('');
  then();
}

// ---------- Prueba de seguimiento ----------

function offerTest() {
  mode = 'idle';
  showPanel({
    title: 'Prueba de seguimiento',
    text: 'Durante 10 segundos, mueve las dos pinzas sobre la hoja sin sacarlas de la imagen.',
    actions: [['Empezar prueba', () => getReady(beginTest, { back: offerTest })], ['Escanear otra vez', () => offerScan()]],
  });
}

function beginTest() {
  test = { startedAt: null, frames: 0, motion: createMotion() };
  watch = createLossWatch();
  mode = 'test';
}

function updateTest(hands, t) {
  test.startedAt ??= t;
  test.motion.add(hands, t);
  test.frames++;
  const elapsed = t - test.startedAt;
  const unseen = watch.update(hands, t);
  const lostNow = HANDS.filter((k) => unseen[k]);
  const seconds = Math.max(0, Math.ceil((TEST_MS - elapsed) / 1000));
  showPrompt(`${lostNow.length ? notSeen(lostNow) : 'Recorre la hoja con las dos pinzas.'} ${seconds} s`, { bad: lostNow.length > 0 });
  if (elapsed < TEST_MS) return;

  const fps = ((test.frames - 1) * 1000) / elapsed;
  const { visibleRatio, pathMm } = test.motion.summary();
  const verdict = judgeTest({ fps, visibleRatio, pathMm });
  // Hacia abajo, para que nunca se lea 95 % en rojo.
  const detected = (k) => {
    const good = visibleRatio[k] >= MIN_DETECTION;
    return [`Pinza ${NAMES[k]} detectada`, `${Math.floor(visibleRatio[k] * 100)} %${good ? '' : ' (mínimo 95)'}`, good ? '' : 'bad'];
  };
  const again = ['Repetir prueba', () => getReady(beginTest, { back: offerTest })];
  test = null;
  mode = 'idle';
  showPanel({
    title: verdict.ok ? 'El seguimiento funciona bien' : 'Todavía no está listo',
    text: verdict.ok ? 'Ya puedes practicar.' : testAdvice(verdict),
    rows: [
      detected('left'),
      detected('right'),
      ['Cuadros por segundo', `${Math.floor(fps)}${verdict.slow ? ` (mínimo ${MIN_FPS})` : ''}`, verdict.slow ? 'bad' : ''],
    ],
    actions: verdict.ok
      ? [goOn('Elegir ejercicio'), again, ['Recalibrar', beginCalibration]]
      : [again, ['Escanear otra vez', () => offerScan()], goOn('Jugar de todos modos')],
  });
}

/** Un consejo por cada cosa que falló, sin mencionar lo que salió bien. */
function testAdvice({ slow, lost, still }) {
  const advice = [];
  if (lost.length === 2) advice.push('Las dos pinzas se pierden de vista: agrega luz dentro de la caja. Si sigue igual, escanéalas otra vez.');
  else if (lost.length) advice.push(`La pinza ${NAMES[lost[0]]} se pierde de vista: agrega luz y evita sombras fuertes. Si sigue igual, escanéala otra vez.`);
  if (still.length === 2) advice.push('Las pinzas casi no se movieron: recorre con ellas toda la hoja.');
  else if (still.length) advice.push(`La pinza ${NAMES[still[0]]} casi no se movió: recorre con ella toda la hoja.`);
  if (slow) advice.push('La imagen va lenta: cierra otras aplicaciones y quita el ahorro de batería.');
  return advice.join(' ');
}

// ---------- Elegir ----------

/** Prepara la pantalla para ofrecer un ejercicio, o los minijuegos con 0. */
function choose(n) {
  mode = 'idle';
  number = n;
  if (n !== 2) demo?.removeRings();
}

const goOn = (label) => (party ? ['Continuar torneo', offerTurn] : [label, offerMenu]);

function offerMenu() {
  choose(1);
  const pending = GROUPS.findIndex((group) => group.exercises.some(unfinished));
  showPanel({
    title: 'Elige qué practicar',
    text: 'Cada ejercicio tiene 10 niveles.',
    primary: pending < 0 ? GROUPS.length : pending,
    actions: [
      ...GROUPS.map((group) => [group.name, () => offerGroup(group)]),
      ['Minijuegos', offerMinigames], ['Recalibrar', beginCalibration], ['Inicio', goHome],
    ],
  });
}

function offerGroup(group) {
  choose(1);
  showPanel({
    title: group.name,
    text: group.text,
    primary: Math.max(0, group.exercises.findIndex(unfinished)),
    actions: [...group.exercises.map((exercise) => [exercise.title, () => offerExercise(exercise)]), ['Regresar', offerMenu]],
  });
}

function offerExercise(exercise) {
  choose(exercise.id);
  const all = levelsOf(exercise), next = all.find((l) => !starsIn(l)) ?? all.at(-1);
  showPanel({
    title: exercise.title,
    text: `Superas un nivel con 1 estrella. Llevas ${passed(exercise)} de ${GRADES}.`,
    grid: all.map((l) => ({ grade: l.grade, stars: starsIn(l), next: l === next, run: () => offerLevel(l) })),
    actions: [[`Jugar nivel ${next.grade}`, () => offerLevel(next)], ['Ejercicios', () => offerGroup(GROUPS.find((g) => g.exercises.includes(exercise)))]],
  });
}

function offerLevel(level) {
  current = level;
  choose(level.exercise.id);
  showPanel({
    title: level.name, text: level.text,
    actions: [[number === 2 ? 'Acomodar los aros' : 'Empezar', () => startLevel(level)], ['Niveles', () => offerExercise(level.exercise)]],
  });
}

function startLevel(level) {
  current = level;
  number = level.exercise.id;
  if (number === 2) return beginPlacing();
  getReady(number === 1 ? beginLevel : () => beginGame(level.exercise.create(level.settings, Math.random)), { back: () => offerLevel(level) });
}

/** Tras un resultado. Con estrellas, lo primero es avanzar. */
function afterLevel(stars = 0) {
  const level = current, following = LEVELS[LEVELS.indexOf(level) + 1];
  const next = !following ? ['Minijuegos', unlessMoved(offerMinigames)]
    : [following.grade > 1 ? 'Siguiente nivel' : 'Siguiente ejercicio', unlessMoved(() => offerLevel(following))];
  const repeat = ['Repetir', unlessMoved(() => startLevel(level))];
  return [...(stars ? [next, repeat] : [repeat, next]), ['Niveles', unlessMoved(() => offerExercise(level.exercise))], ['Inicio', goHome]];
}

// ---------- Conoce tus pinzas ----------

function beginLevel() {
  targets = makeTargets(Math.random, current.settings);
  level = createLevel1(targets, current.settings);
  route = createRoute();
  motion = createMotion();
  play();
}

function play() {
  watch = createLossWatch();
  lossShown = false;
  noticeUntil = 0;
  mode = 'level';
  $('hud').hidden = $('again').hidden = false;
}

/** Avisa en el momento si no se ve la pinza a la que le toca. */
function noticeLoss(hands, t) {
  const { current } = level.state();
  const lost = current && watch.update(hands, t)[current.hand];
  if (t < noticeUntil) return;
  if (lost && !lossShown) sound.play('lost');
  if (lost) showPrompt(notSeen([current.hand]), { bad: true });
  else if (lossShown) showPrompt('');
  lossShown = lost;
}

function updateLevel(hands, t) {
  if (number === 2) return updateTransfer(hands, t);
  if (number !== 1) return updateGame(hands, t);
  motion.add(hands, t);
  route.add(hands, t);
  const { current: aimed, index } = level.state();
  const events = level.update(hands, t);
  if (events.includes('wrong-hand')) {
    const { hand } = level.state().current;
    showPrompt(`Pinza equivocada: este blanco es de la ${NAMES[hand]}.`, { bad: true, ms: 1800 });
    noticeUntil = t + 1800;
    sound.play('wrong');
  }
  if (events.includes('hit')) {
    route.hit(aimed, index + 1);
    sound.play('hit');
    showPrompt('');
    noticeUntil = 0;
    watch = createLossWatch(); // da tiempo de acercar la otra pinza
  }
  noticeLoss(hands, t);
  const s = level.state();
  $('hud-count').textContent = `Blancos ${s.index}/${targets.length}`;
  $('hud-time').textContent = `${Math.floor(s.elapsedMs / 1000)} s`;
  $('hud-errors').textContent = `Errores ${s.errors}`;
  if (events.includes('finished')) finishLevel();
}

/** Si el teléfono giró mientras se leía el resultado, primero hay que recalibrar. */
const unlessMoved = (then) => () => (moved ? askRecalibration() : then());

function finishLevel() {
  if (number === 0) return finishMini();
  if (number === 2) return finishTransfer();
  if (number > 2) return finishSteps();
  const s = level.state();
  const { pathMm, pauses } = motion.summary();
  level = null;
  mode = 'result';
  const actions = afterLevel();

  const { lines, legs } = route.summary();
  const map = (detour) => mapSvg({ targets, done: s.index, lines, detour });
  if (!s.finished) {
    return showPanel({
      title: 'Ejercicio incompleto',
      text: `Llegaste a ${s.index} de ${targets.length} blancos. Complétalos para recibir estrellas.`,
      map: map(null),
      actions,
    });
  }
  if (s.activeVisible < MIN_VISIBLE) {
    return showPanel({ title: 'Seguimiento insuficiente', text: voidReason(s.visibleBy), actions });
  }
  const r = score({
    finished: true, elapsedMs: s.elapsedMs, targetMs: current.settings.targetMs,
    pathMm: pathMm.left + pathMm.right, idealMm: s.idealMm,
    detourMm: detourExcess(legs), errors: s.errors, pauses,
  });
  const detour = findDetour(legs);
  showResult(r, {
    detour, map, pauses, errors: s.errors, elapsedMs: s.elapsedMs, targetMs: current.settings.targetMs,
  });
}

/** Guarda el intento y muestra su calificación. */
function showResult(r, { detour, map, pauses, errors, elapsedMs, targetMs }) {
  const { key } = current, seconds = Math.ceil(elapsedMs / 1000);
  const isRecord = saveRecord(storage, key, r);
  addAttempt(storage, key, {
    at: Date.now(), percent: r.percent, stars: r.stars, quality: r.quality, economy: r.parts.economy,
    errors, pauses, seconds,
  });
  const { text, weak, showDetour } = coach(r, detour, number);
  const mark = (part) => (part === weak ? 'weak' : '');
  showPanel({
    title: `${r.percent} %`,
    text,
    stars: r.stars,
    goal: demo ? 'Demostración' : isRecord ? 'Nuevo récord' : nextGoal(r.stars),
    isRecord: isRecord && !demo,
    map: map(showDetour ? detour : null),
    rows: [
      ['Calidad', `${r.quality} %`, 'head'],
      ['Economía de movimiento', `${r.parts.economy} %`, mark('economy')],
      ['Errores', String(errors), mark('errors')],
      ['Trabas', String(pauses), mark('pauses')],
      ['Velocidad', `${r.speed} %`, 'head'],
      [`Tiempo (meta: ${Math.round(targetMs / 1000)} s)`, `${seconds} s`, mark('speed')],
    ],
    actions: afterLevel(r.stars),
  });
  sound.stars(r.stars);
}

function voidReason(visibleBy) {
  const lost = HANDS.filter((k) => visibleBy[k] < MIN_VISIBLE);
  const who = lost.length === 2 ? 'Las dos pinzas se perdieron' : `La pinza ${NAMES[lost[0]]} se perdió`;
  return `${who} de vista demasiado tiempo, así que este intento no cuenta. Agrega luz o recalibra.`;
}

// ---------- Transferencia ----------

function beginPlacing() {
  level = null;
  transfer.end();
  transfer.configure(current.settings);
  mode = 'place';
  noticeUntil = 0;
  $('hud').hidden = false;
  $('again').hidden = true; // todavía no hay nada que reiniciar
  $('hud-time').textContent = $('hud-errors').textContent = '';
  if (!demo) return;
  const { x, y } = demo.placeRings(), k = small.width / view.width;
  draw(performance.now()); // para que los aros ya estén en la imagen que se toca
  transfer.tap(image, { x: x * k, y: y * k });
}

function tapRing(point) {
  if (transfer.tap(image, point)) { noticeUntil = 0; return sound.play('hit'); }
  showPrompt('Ahí no vi color. Toca el borde del aro.', { bad: true });
  noticeUntil = performance.now() + 2500;
}

function updatePlacing(t) {
  if (!transfer.known()) {
    $('hud-count').textContent = 'Aros 0/6';
    if (t > noticeUntil) showPrompt('Pon un aro en cada círculo y luego toca uno en la pantalla.');
    return;
  }
  const { placed, ready } = transfer.place(image, area, t);
  $('hud-count').textContent = `Aros ${placed}/6`;
  if (ready) return getReady(beginTransfer, { back: () => offerLevel(current) });
  if (t > noticeUntil) {
    showPrompt(placed === 6 ? 'Los seis están en su lugar. Saca las manos y quita cualquier otro aro.'
      : `Veo ${placed} de 6 aros en su círculo. Si uno no cabe, usa otro más chico; si no se cuenta, tócalo.`);
  }
}

function beginTransfer() {
  if (!transfer.begin(image, area)) return beginPlacing();
  level = transfer;
  motion = createMotion();
  play();
  notice('Toma un aro con la izquierda y pásalo a la derecha.', performance.now());
}

function notice(text, t, bad = false) {
  noticeUntil = t + 3500;
  showPrompt(text, { bad, ms: 3500 });
}

const TRANSFER_SOUNDS = { pass: 'hit', found: 'hit', turn: 'go', lost: 'lost' };

function updateTransfer(hands, t) {
  motion.add(hands, t);
  const events = level.update(hands, t), s = level.state();
  for (const event of events) {
    const text = transferNotice(event, s.giver), good = event.type in TRANSFER_SOUNDS && event.type !== 'lost';
    if (event.type === 'pass') { showPrompt(''); noticeUntil = 0; }
    if (text) notice(text, t, !good);
    if (!['finished', 'over'].includes(event.type)) sound.play(TRANSFER_SOUNDS[event.type] ?? 'wrong');
  }
  const unseen = watch.update(hands, t);
  if (t > noticeUntil) {
    const lost = unseen.left && unseen.right;
    if (lost && !lossShown) sound.play('lost');
    if (lost || lossShown) showPrompt(lost ? notSeen(HANDS) : '', { bad: lost });
    lossShown = lost;
  }
  $('hud-count').textContent = `Pases ${s.passes}/${s.total}`;
  $('hud-time').textContent = `${Math.floor(s.elapsedMs / 1000)} s`;
  $('hud-errors').textContent = `Errores ${s.errors}`;
  if (s.finished || s.over) finishTransfer();
}

function finishTransfer() {
  const s = level.state();
  const { pauses } = motion.summary();
  level = null;
  mode = 'result';
  const actions = afterLevel();
  const map = (detour) => transferMap({ legs: s.legs, detour, radius: current.settings.radius });
  if (!s.finished) {
    const why = { lost: 'Dejé de ver dos aros. ', time: 'Se acabó el tiempo. ' }[s.over] ?? '';
    return showPanel({
      title: 'Ejercicio incompleto',
      text: `${why}Llegaste a ${s.passes} de ${s.total} pases. Complétalos para recibir estrellas.`,
      map: map(null),
      actions,
    });
  }
  if (s.visible < MIN_VISIBLE) {
    return showPanel({
      title: 'Seguimiento insuficiente',
      text: 'Las pinzas o los aros se perdieron de vista demasiado tiempo, así que este intento no cuenta. Agrega luz o recalibra.',
      actions,
    });
  }
  const r = score({
    finished: true, elapsedMs: s.elapsedMs, targetMs: s.targetMs, pathMm: s.pathMm, idealMm: s.idealMm,
    detourMm: detourExcess(s.legs), errors: s.errors, pauses, weights: PRECISION_WEIGHTS,
  });
  showResult(r, { detour: findDetour(s.legs), map, pauses, errors: s.errors, elapsedMs: s.elapsedMs, targetMs: s.targetMs });
}

// ---------- Los demás ejercicios ----------

/** Los ejercicios sin aros, del segundo en adelante, y los minijuegos: todos se manejan igual desde aquí. */
function beginGame(game) {
  level = game;
  motion = createMotion();
  bursts = [];
  play();
}

function updateGame(hands, t) {
  motion.add(hands, t);
  for (const event of level.update(hands, t)) {
    if (event.sound) sound.play(event.sound);
    if (event.notice) notice(event.notice, t, event.bad);
    if (event.at && event.text) bursts.push({ ...event, since: t });
  }
  const s = level.state(), needs = level.needs(), unseen = watch.update(hands, t);
  const lost = needs.length ? needs.filter((k) => unseen[k]) : unseen.left && unseen.right ? HANDS : [];
  if (t > noticeUntil && !s.finished) {
    if (lost.length && !lossShown) sound.play('lost');
    showPrompt(lost.length ? notSeen(lost) : level.prompt(), { bad: lost.length > 0 });
    lossShown = lost.length > 0;
  }
  $('hud-count').textContent = level.hud();
  $('hud-time').textContent = `${s.leftMs === undefined ? Math.floor(s.elapsedMs / 1000) : Math.ceil(s.leftMs / 1000)} s`;
  $('hud-errors').textContent = s.errors === undefined ? '' : `Errores ${s.errors}`;
  if (s.finished) finishLevel();
}

function finishSteps() {
  const s = level.state(), { pauses } = motion.summary();
  level = null;
  mode = 'result';
  const actions = afterLevel(), { settings: { targetMs }, exercise: { unit } } = current;
  const map = (detour) => (s.lanes ? laneMap(s) : mapSvg({ targets: s.targets, done: s.done, lines: s.lines, detour }));
  if (!s.finished) {
    return showPanel({
      title: 'Ejercicio incompleto',
      text: `Llegaste a ${s.index} de ${s.total} ${unit}. Complétalos para recibir estrellas.`,
      map: map(null),
      actions,
    });
  }
  if (s.visible < MIN_VISIBLE) {
    return showPanel({
      title: 'Seguimiento insuficiente',
      text: 'Las pinzas se perdieron de vista demasiado tiempo, así que este intento no cuenta. Agrega luz o recalibra.',
      actions,
    });
  }
  const legs = s.legs ?? [];
  const r = score({
    finished: true, elapsedMs: s.elapsedMs, targetMs, pathMm: s.pathMm, idealMm: s.idealMm,
    detourMm: detourExcess(legs), errors: s.errors, pauses, weights: PRECISION_WEIGHTS,
  });
  showResult(r, { detour: findDetour(legs), map, pauses, errors: s.errors, elapsedMs: s.elapsedMs, targetMs });
}

// ---------- Minijuegos ----------

const pointsKey = ({ id }, grade) => `${id}${grade > 1 ? `-${grade}` : ''}${suffix}`;
const best = (game, grade) => loadPoints(storage, pointsKey(game, grade));
const beaten = (game, grade) => (best(game, grade) ?? 0) >= game.goals[grade - 1];
const plural = (n) => `${n} ${n === 1 ? 'punto' : 'puntos'}`;

function offerMinigames() {
  choose(0);
  party = null;
  showPanel({
    title: 'Minijuegos',
    text: 'Cada uno tiene 10 niveles. Junta los puntos de la meta para superarlo, o arma un torneo por turnos.',
    actions: [['Torneo', offerParty], ...MINIGAMES.map((game) => [game.name, () => offerMini(game)]), ['Ejercicios', offerMenu]],
  });
}

function offerMini(game) {
  choose(0);
  const next = EVERY_GRADE.find((g) => !beaten(game, g)) ?? GRADES;
  showPanel({
    title: game.name,
    text: `Llevas ${EVERY_GRADE.filter((g) => beaten(game, g)).length} de ${GRADES} niveles.`,
    grid: EVERY_GRADE.map((grade) => {
      const points = best(game, grade);
      return { grade, note: points === null ? 'Nuevo' : `${points} pts${beaten(game, grade) ? ' ✓' : ''}`, next: grade === next, run: () => offerMiniLevel(game, grade) };
    }),
    actions: [[`Jugar nivel ${next}`, () => offerMiniLevel(game, next)], ['Minijuegos', offerMinigames]],
  });
}

function offerMiniLevel(game, grade) {
  choose(0);
  showPanel({
    title: `${game.name}, nivel ${grade}`,
    text: `${game.rule}${grade > 1 ? ` ${game.harder}` : ''} Meta: ${plural(game.goals[grade - 1])}.`,
    actions: [['Empezar', () => startMini({ game, grade })], ['Niveles', () => offerMini(game)]],
  });
}

const startMini = ({ game, grade }, turn) => getReady(() => {
  mini = { game, grade };
  number = 0;
  beginGame(game.create(turn ? seeded(turn.seed) : Math.random, grade));
}, { back: turn ? offerTurn : () => offerMiniLevel(game, grade) });

function offerParty() {
  choose(0);
  showPanel({
    title: 'Torneo: ¿cuántos juegan?',
    text: 'Son los tres minijuegos en orden al azar. A todos les toca exactamente el mismo juego. En cada uno, el primer lugar gana 3 puntos de torneo, el segundo 2 y el tercero 1.',
    actions: [...[2, 3, 4].map((n) => [`${n} jugadores`, () => offerDifficulty(n)]), ['Minijuegos', offerMinigames]],
  });
}

function offerDifficulty(players) {
  showPanel({
    title: 'Torneo: ¿qué dificultad?',
    text: 'Cada minijuego sube un nivel respecto al anterior.',
    actions: [
      ...DIFFICULTIES.map(([name, base]) => [name, () => { party = createParty(players, Math.random, base); offerTurn(); }]),
      ['Regresar', offerParty],
    ],
  });
}

function offerTurn() {
  choose(0);
  const turn = party.turn(), { game, player, round, rounds } = turn;
  showPanel({
    title: `Jugador ${player}: ${game.name}`,
    text: `Minijuego ${round} de ${rounds}, nivel ${turn.grade}. ${game.rule}`,
    actions: [['Empezar', () => startMini(turn, turn)], ['Salir del torneo', offerMinigames]],
  });
}

function finishMini() {
  const { points } = level.state();
  level = null;
  mode = 'result';
  if (party) return finishTurn(points);
  const { game, grade } = mini, key = pointsKey(game, grade), goal = game.goals[grade - 1];
  const before = loadPoints(storage, key), isRecord = savePoints(storage, key, points), won = points >= goal;
  const next = ['Siguiente nivel', unlessMoved(() => offerMiniLevel(game, grade + 1))];
  const repeat = ['Repetir', unlessMoved(() => startMini({ game, grade }))];
  const more = grade < GRADES ? (won ? [next, repeat] : [repeat, next]) : [repeat];
  showPanel({
    title: plural(points),
    text: `${won ? `¡Superaste el nivel ${grade}!` : `La meta del nivel ${grade} es de ${plural(goal)}.`} ${
      isRecord ? (before === null ? 'Es tu primer récord.' : `Nuevo récord: el anterior era de ${plural(before)}.`)
        : before === null ? 'Inténtalo otra vez.' : `Tu récord es de ${plural(before)}.`}`,
    actions: [...more, ['Niveles', unlessMoved(() => offerMini(game))], ['Inicio', goHome]],
  });
  if (won || isRecord) sound.stars(won ? 3 : 1);
}

function finishTurn(points) {
  const { player, game } = party.turn(), roundOver = party.record(points);
  if (!roundOver) {
    const next = party.turn().player;
    return showPanel({
      title: `Jugador ${player}: ${plural(points)}`,
      text: `Pasa las pinzas al jugador ${next}, sin mover la caja ni el teléfono.`,
      actions: [[`Turno del jugador ${next}`, unlessMoved(offerTurn)]],
    });
  }
  showPanel({
    title: `Resultado de ${game.name}`,
    rows: party.lastRound().map((s) => [`Jugador ${s.player}`, `${plural(s.points)}, +${s.award} al torneo`]),
    actions: [party.finished() ? ['Ver el podio', showPodium] : ['Siguiente minijuego', unlessMoved(offerTurn)]],
  });
  sound.play('go');
}

function showPodium() {
  const winners = party.winners(), standings = party.standings(), { players, base } = party;
  party = null;
  showPanel({
    title: winners.length === 1 ? `¡Ganó el jugador ${winners[0]}!` : '¡Empate en primer lugar!',
    text: winners.length === 1 ? 'Puede presumir hasta la revancha.' : `Comparten el triunfo los jugadores ${winners.join(' y ')}.`,
    map: podiumSvg(standings),
    legend: false,
    rows: standings.map((s) => [`Jugador ${s.player}`, plural(s.total)]),
    actions: [
      ['Revancha', unlessMoved(() => { party = createParty(players, Math.random, base); offerTurn(); })],
      ['Minijuegos', unlessMoved(offerMinigames)], ['Inicio', goHome],
    ],
  });
  sound.stars(3);
}

// ---------- Interrupciones ----------

function interrupt() {
  if (mode === 'countdown' && !level) {
    const { back } = countdown;
    countdown = null;
    return back();
  }
  if (mode === 'place') return offerLevel(current);
  if (mode === 'scan') return offerScan();
  if (mode === 'test') return offerTest();
  if (mode !== 'level' && mode !== 'countdown') return;
  countdown = null;
  level.pause(performance.now());
  showPause('El reloj está detenido. Si moviste el teléfono, recalibra.');
}

/** Empieza de cero lo que se está jugando, sin guardar el intento. En el torneo se repite el turno. */
function restartGame() {
  level = null;
  $('hud').hidden = true;
  showPrompt('');
  if (number === 0) startMini(mini, party?.turn());
  else startLevel(current);
}

function showPause(text) {
  mode = 'paused';
  showPanel({
    title: 'Ejercicio en pausa',
    text,
    actions: [
      ['Continuar', resume],
      ['Reiniciar', restartGame],
      ['Recalibrar', beginCalibration],
      ['Terminar', finishLevel],
      [soundLabel(), () => { toggleSound(); showPause(text); }],
      ...(fullscreen.offered() ? [['Pantalla completa', async () => { await fullscreen.enter(); showPause(text); }]] : []),
    ],
  });
}

async function resume() {
  if (!demo) {
    // Tras una llamada el video puede quedar detenido o la cámara seguir ocupada.
    const paused = level;
    try { await video.play(); } catch { /* se comprueba abajo */ }
    if (torch) await relightTorch();
    if (level !== paused || mode !== 'paused') return;
    if (video.paused || video.srcObject?.getVideoTracks()[0]?.muted) {
      return showPause('La cámara sigue detenida. Espera a que se libere y vuelve a continuar.');
    }
  }
  getReady(() => {
    level.resume(performance.now());
    play();
  });
}

function rotated() {
  if (!running || demo) return;
  moved = true;
  // Aún no se ha marcado nada: basta con seguir calibrando.
  if (mode === 'corners' && !corners.length) { moved = false; return; }
  // El resultado se conserva: es normal levantar el teléfono para leerlo.
  if (mode === 'result') return;
  askRecalibration();
}

function askRecalibration() {
  mode = 'idle';
  level = test = countdown = null;
  showPanel({
    title: 'Se movió el teléfono',
    text: 'Al girarlo cambió la imagen. Fíjalo en su lugar y calibra de nuevo.',
    actions: [['Recalibrar', beginCalibration], ['Inicio', goHome]],
  });
}

// ---------- Cuadros ----------

function nextFrame() {
  if (!running) return;
  if (!demo && video.requestVideoFrameCallback) video.requestVideoFrameCallback(frame);
  else requestAnimationFrame(frame);
}

let lastVideoTime = -1;
function frame() {
  if (!running) return;
  const repeated = !demo && video.currentTime === lastVideoTime;
  lastVideoTime = video.currentTime;
  if (!repeated && (demo || video.videoWidth)) {
    const t = performance.now();
    const hands = draw(t);
    if (mode === 'scan') updateScan(hands, t);
    else if (mode === 'test') updateTest(hands, t);
    else if (mode === 'place') updatePlacing(t);
    else if (mode === 'level') updateLevel(hands, t);
    else if (mode === 'countdown') updateCountdown(t);
  }
  nextFrame();
}

/** Dibuja el cuadro, localiza las pinzas y pinta los gráficos encima. Durante el escaneo devuelve su avance. */
function draw(t) {
  const width = demo ? demo.width : video.videoWidth;
  const height = demo ? demo.height : video.videoHeight;
  if (view.width !== width || view.height !== height) {
    view.width = width;
    view.height = height;
    small.width = ANALYSIS_WIDTH;
    small.height = Math.round((ANALYSIS_WIDTH * height) / width);
    gray = new Float32Array(small.width * small.height);
  }
  const playing = mode === 'level', target = playing && number === 1 ? level.state().current : null;
  if (demo) demo.draw(ctx, t, {
    goals: target ? { [target.hand]: target } : playing && number !== 2 && number !== 1 ? level.hint() : {},
    visible: demoVisible(), wander: number !== 2 && !playing, passing: number === 2 && playing, playing,
  });
  else ctx.drawImage(video, 0, 0, width, height);
  smallCtx.drawImage(demo ? view : video, 0, 0, small.width, small.height);
  image = smallCtx.getImageData(0, 0, small.width, small.height);
  toGray(image, gray);
  if (sheet && ++frames % 2) setCorners(sheet.update(gray));

  const scanned = mode === 'scan' ? scan.update(gray, t, area) : null;
  // Mientras se acomodan los aros hay manos en la caja: nada de eso debe aprenderse.
  const pixels = tracker && mode !== 'place'
    ? tracker.hands.update(tracker.find(gray, area, transfer.look(image, area))) : { left: null, right: null };
  if (scanned?.found.length === 1 && HANDS.includes(scanned.step)) [pixels[scanned.step]] = scanned.found;
  const k = width / small.width;
  if (area) drawSheet(k);
  if (area) pen.look(area, k);
  if (target) pen.target(target, level.state().hold);
  if (playing && level.draw) {
    level.draw(pen);
    drawBursts(t);
  }
  if (number === 2 && tracker && ['place', 'countdown', 'level'].includes(mode)) drawCircles();
  for (const hand of ['left', 'right']) if (pixels[hand]) drawTip(hand, pixels[hand], k);
  if (mode === 'corners') drawCorners(k);
  if (pointer) drawLoupe(k);

  if (scanned) return scanned;
  const mm = (p) => (p ? applyHomography(area.toMm, p) : null);
  return { left: mm(pixels.left), right: mm(pixels.right) };
}

/** En la demostración las pinzas entran y salen como lo pide el escaneo. */
function demoVisible() {
  if (mode === 'scan') return { left: scanStep === 'left', right: scanStep === 'right' };
  const both = Boolean(tracker) && mode !== 'place';
  return { left: both, right: both };
}


function drawSheet(k) {
  const { width: w, height: h } = SHEET;
  ctx.beginPath();
  for (const p of [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]) {
    const q = applyHomography(area.toPixels, p);
    ctx.lineTo(q.x * k, q.y * k);
  }
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = MARK;
  ctx.stroke();
}

/** Transferencia: los círculos van sobre la imagen, así que sirve cualquier hoja. */
function drawCircles() {
  const playing = mode === 'level', { radius } = current.settings;
  for (const hand of playing ? HANDS : ['left']) {
    for (const circle of CIRCLES[hand]) {
      pen.circle(circle, radius, { stroke: 'rgb(0 0 0 / .45)', width: 7 });
      pen.circle(circle, radius, { stroke: pen.hand(hand), width: 4 });
    }
  }
  if (!playing) return;
  for (const ring of level.state().rings) {
    if (ring.mustReturn) pen.circle(ring, radius + 3, { stroke: MARK, width: 8 });
  }
}

/** Los puntos ganados suben y se desvanecen. */
function drawBursts(t) {
  bursts = bursts.filter((b) => t - b.since < BURST_MS);
  for (const b of bursts) {
    const age = (t - b.since) / BURST_MS;
    ctx.globalAlpha = 1 - age ** 3;
    pen.text(b.text, b.at, 44, { rise: 34 + 50 * (1 - (1 - age) ** 3), color: b.bad ? '#ff8f88' : '#fff' });
  }
  ctx.globalAlpha = 1;
}


function drawTip(hand, p, k) {
  ctx.beginPath();
  ctx.arc(p.x * k, p.y * k, 26, 0, 2 * Math.PI);
  // Dos trazos, para que se vea sobre papel claro y sobre fondo oscuro.
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1c1730';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = pen.hand(hand);
  ctx.stroke();
  pen.label(LETTERS[hand], p.x * k + 46, p.y * k - 30, 36);
}

function drawCorners(k) {
  corners.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k, 8, 0, 2 * Math.PI);
    ctx.fillStyle = MARK;
    ctx.fill();
    pen.label(String(i + 1), p.x * k, p.y * k - 28, 28);
  });
}

/** Lupa para apuntar con precisión, lejos del dedo. */
function drawLoupe(k) {
  const x = pointer.x * k, y = pointer.y * k, half = 40, size = 240;
  const left = x > view.width / 2 ? 16 : view.width - size - 16;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, 16, size, size);
  ctx.clip();
  ctx.fillStyle = '#000';
  ctx.fillRect(left, 16, size, size);
  ctx.drawImage(small, pointer.x - half / k, pointer.y - half / k, (2 * half) / k, (2 * half) / k, left, 16, size, size);
  if (!demo) ctx.drawImage(video, x - half, y - half, 2 * half, 2 * half, left, 16, size, size);
  ctx.restore();
  ctx.lineWidth = 3;
  ctx.strokeStyle = MARK;
  ctx.strokeRect(left, 16, size, size);
  ctx.beginPath();
  ctx.moveTo(left + size / 2 - 20, 16 + size / 2); ctx.lineTo(left + size / 2 + 20, 16 + size / 2);
  ctx.moveTo(left + size / 2, 16 + size / 2 - 20); ctx.lineTo(left + size / 2, 16 + size / 2 + 20);
  // Borde blanco: sin él la mira se pierde sobre la cruz negra.
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.strokeStyle = MARK;
  ctx.stroke();
}

// ---------- Eventos ----------

/** Punto de la pantalla en píxeles del cuadro reducido; null fuera de la imagen. */
function toImage(event) {
  const box = view.getBoundingClientRect();
  const scale = Math.min(box.width / view.width, box.height / view.height);
  const x = (event.clientX - box.left - (box.width - view.width * scale) / 2) / scale;
  const y = (event.clientY - box.top - (box.height - view.height * scale) / 2) / scale;
  if (x < 0 || y < 0 || x >= view.width || y >= view.height) return null;
  const k = small.width / view.width;
  return { x: x * k, y: y * k };
}

const calibrating = () => mode === 'corners';
function releasePointer() {
  pointer = null;
  $('tools').hidden = !calibrating();
}
view.addEventListener('pointerdown', (e) => {
  if (!calibrating()) return;
  view.setPointerCapture(e.pointerId);
  pointer = toImage(e);
  $('tools').hidden = Boolean(pointer); // despeja la imagen mientras se apunta
});
view.addEventListener('pointermove', (e) => { if (pointer) pointer = toImage(e) ?? pointer; });
view.addEventListener('pointerup', (e) => {
  if (mode === 'place') {
    const at = toImage(e);
    if (at) tapRing(at);
    return;
  }
  const point = pointer;
  releasePointer();
  if (point) handleTap(point);
});
view.addEventListener('pointercancel', releasePointer);

$('start').addEventListener('click', start);
$('progress-open').addEventListener('click', progressScreen.open);
$('pause').addEventListener('click', interrupt);
$('again').addEventListener('click', () => { if (mode === 'level') restartGame(); });
$('sound').addEventListener('click', toggleSound);
document.addEventListener('click', sound.unlock, { capture: true });
$('restart').addEventListener('click', beginCalibration);
$('torch').addEventListener('click', torchButton);
$('full').addEventListener('click', fullscreen.enter);
document.addEventListener('fullscreenchange', renderFullscreen);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return interrupt();
  if (!$('home').hidden) updater.check();
  if (running) {
    keepAwake();
    if (torch) relightTorch();
  }
});
matchMedia('(orientation: portrait)').addEventListener('change', rotated);
screen.orientation?.addEventListener?.('change', rotated); // también el giro de 180°

$('torch').hidden = Boolean(demo);
renderTorch();
renderFullscreen();
setupInstall($('install'), $('install-help'));
$('version').textContent = versionLabel(VERSION);
const updater = setupUpdate($('update'), $('update-note'), {
  current: VERSION, atHome: () => !$('home').hidden, reload: () => location.reload(),
  fetch: (...args) => fetch(...args), caches: window.caches, memory: storage,
});
updater.check();
if (demo) {
  $('start').textContent = 'Iniciar demostración';
  $('demo-link').textContent = 'Usar la cámara';
  $('demo-link').href = location.pathname;
}
renderRecord();
$('sound').textContent = soundLabel();
