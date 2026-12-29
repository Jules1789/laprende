import { toGray } from './instruments.js';
import { createScan } from './scan.js';
import { createSheetTracker, sheetArea } from './sheet.js';
import { SHEET, applyHomography } from './calibration.js';
import { createMotion } from './motion.js';
import { makeTargets, createLevel1, HIT_RADIUS_MM } from './level1.js';
import { createCountdown } from './countdown.js';
import { createLossWatch, judgeTest, MIN_FPS, MIN_DETECTION } from './tracking.js';
import { score, LEVEL1_TARGET_MS, LEVEL2_WEIGHTS } from './scoring.js';
import { loadRecord, saveRecord } from './records.js';
import { addAttempt } from './history.js';
import { createProgressScreen } from './progress.js';
import { createRoute, detourExcess, findDetour } from './route.js';
import { mapSvg, transferMap } from './map.js';
import { coach, nextGoal } from './coach.js';
import { createTransfer, transferNotice } from './transfer.js';
import { CIRCLES, CIRCLE_RADIUS } from './level2.js';
import { createSound } from './sound.js';
import { startCamera, stopCamera, setTorch, cameraErrorMessage } from './camera.js';
import { createFullscreen } from './fullscreen.js';
import { setupInstall } from './install.js';
import { createDemo } from './demo.js';

const ANALYSIS_WIDTH = 320;
const TEST_MS = 10000;
const MIN_VISIBLE = 0.8;
const NAMES = { left: 'izquierda', right: 'derecha' };
const LETTERS = { left: 'I', right: 'D' };
const HANDS = ['left', 'right'];
const MARK = '#5b2ba6'; // el violeta de styles.css
const HAND_COLORS = { left: '#2fd27a', right: '#6d9bff' }; // sobre el video
const SCAN_HINT_MS = 6000, PAIR_MS = 700;

const $ = (id) => document.getElementById(id);
const view = $('view'), video = $('video');
const ctx = view.getContext('2d');
const small = document.createElement('canvas');
const smallCtx = small.getContext('2d', { willReadFrequently: true });

const demo = new URLSearchParams(location.search).has('demo') ? createDemo() : null;
// La demostración no debe pisar el récord de quien practica.
const LEVELS = [
  { name: 'Nivel 1', title: 'Conoce tus pinzas', key: demo ? 'nivel1-demo' : 'nivel1' },
  { name: 'Nivel 2', title: 'Transferencia', key: demo ? 'nivel2-demo' : 'nivel2' },
];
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
let number = 1;             // nivel que se juega
const transfer = createTransfer(); // nivel 2; recuerda el color de los aros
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
function showPanel({ title, text = '', stars = null, goal = '', isRecord = false, rows = [], map = '', actions }) {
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
  $('panel-map').innerHTML = map && `${map}<div class="legend"><span class="left">${number === 2 ? 'Ida, desde la izquierda' : 'Izquierda'}</span><span class="right">${number === 2 ? 'Regreso' : 'Derecha'}</span></div>`;
  $('panel-rows').replaceChildren(...rows.flatMap(([label, value, kind = '']) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    dt.className = kind === 'bad' ? '' : kind;
    dd.className = kind;
    return [dt, dd];
  }));
  $('panel-actions').replaceChildren(...actions.map(([label, run], i) => {
    const button = document.createElement('button');
    button.textContent = label;
    if (i === 0) button.className = 'primary';
    button.addEventListener('click', () => { $('panel').hidden = true; run(); });
    return button;
  }));
  $('panel').hidden = false;
  $('panel').scrollTop = 0;
  $('panel-title').focus({ preventScroll: true });
}

const progressScreen = createProgressScreen({ storage, levels: LEVELS, demo: Boolean(demo), onClose: goHome });

function renderRecord() {
  $('records').replaceChildren(...LEVELS.map(({ name, title, key }) => {
    const record = loadRecord(storage, key), item = document.createElement('li');
    item.innerHTML = `<b>${name}: ${title}</b>${record
      ? `<span>${starsHtml(record.stars)}${demo ? 'Demostración' : 'Récord'}: ${record.percent} %</span>` : '<span>Sin récord todavía</span>'}`;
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
      ['Empezar escaneo', () => getReady(beginScan, 'Saca las dos pinzas de la caja.')],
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
function getReady(then, text = 'Toma las dos pinzas.') {
  countdown = { clock: createCountdown(), then, shown: null };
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
    actions: [['Empezar prueba', () => getReady(beginTest)], ['Escanear otra vez', () => offerScan()]],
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
  const again = ['Repetir prueba', () => getReady(beginTest)];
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
      ? [['Ir al Nivel 1', offerLevel], ['Ir al Nivel 2', offerTransfer], again, ['Recalibrar', beginCalibration]]
      : [again, ['Escanear otra vez', () => offerScan()], ['Jugar de todos modos', offerLevel]],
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

// ---------- Nivel 1 ----------

function offerLevel() {
  mode = 'idle';
  number = 1;
  demo?.removeRings();
  showPanel({
    title: 'Nivel 1: Conoce tus pinzas',
    text: 'Lleva a cada blanco la pinza que indica su letra: I izquierda, D derecha. Mantén la punta ahí un instante. Importa más hacerlo bien que rápido.',
    actions: [['Empezar', () => getReady(beginLevel)]],
  });
}

function beginLevel() {
  targets = makeTargets();
  level = createLevel1(targets);
  route = createRoute();
  motion = createMotion();
  play();
}

function play() {
  watch = createLossWatch();
  lossShown = false;
  noticeUntil = 0;
  mode = 'level';
  $('hud').hidden = false;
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
  $('hud-count').textContent = `Blancos ${s.index}/10`;
  $('hud-time').textContent = `${Math.floor(s.elapsedMs / 1000)} s`;
  $('hud-errors').textContent = `Errores ${s.errors}`;
  if (events.includes('finished')) finishLevel();
}

/** Si el teléfono giró mientras se leía el resultado, primero hay que recalibrar. */
const unlessMoved = (then) => () => (moved ? askRecalibration() : then());

function finishLevel() {
  if (number === 2) return finishTransfer();
  const s = level.state();
  const { pathMm, pauses } = motion.summary();
  level = null;
  mode = 'result';
  const repeat = ['Repetir', unlessMoved(() => getReady(beginLevel))], next = ['Siguiente nivel', unlessMoved(offerTransfer)];
  const rest = [['Recalibrar', beginCalibration], ['Inicio', goHome]];
  const actions = [repeat, next, ...rest];

  const { lines, legs } = route.summary();
  const map = (detour) => mapSvg({ targets, done: s.index, lines, detour });
  if (!s.finished) {
    return showPanel({
      title: 'Ejercicio incompleto',
      text: `Llegaste a ${s.index} de 10 blancos. Complétalos para recibir estrellas.`,
      map: map(null),
      actions,
    });
  }
  if (s.activeVisible < MIN_VISIBLE) {
    return showPanel({ title: 'Seguimiento insuficiente', text: voidReason(s.visibleBy), actions });
  }
  const r = score({
    finished: true, elapsedMs: s.elapsedMs, targetMs: LEVEL1_TARGET_MS,
    pathMm: pathMm.left + pathMm.right, idealMm: s.idealMm,
    detourMm: detourExcess(legs), errors: s.errors, pauses,
  });
  const detour = findDetour(legs);
  showResult(r, {
    detour, map, pauses, errors: s.errors, elapsedMs: s.elapsedMs, targetMs: LEVEL1_TARGET_MS,
    actions: r.stars ? [next, repeat, ...rest] : actions,
  });
}

/** Guarda el intento y muestra su calificación. */
function showResult(r, { detour, map, pauses, errors, elapsedMs, targetMs, actions }) {
  const { key } = LEVELS[number - 1], seconds = Math.ceil(elapsedMs / 1000);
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
    actions,
  });
  sound.stars(r.stars);
}

function voidReason(visibleBy) {
  const lost = HANDS.filter((k) => visibleBy[k] < MIN_VISIBLE);
  const who = lost.length === 2 ? 'Las dos pinzas se perdieron' : `La pinza ${NAMES[lost[0]]} se perdió`;
  return `${who} de vista demasiado tiempo, así que este intento no cuenta. Agrega luz o recalibra.`;
}

// ---------- Nivel 2 ----------

function offerTransfer() {
  mode = 'idle';
  number = 2;
  showPanel({
    title: 'Nivel 2: Transferencia',
    text: 'Necesitas seis aros o ligas gruesas de 1 a 2 cm, todos rojos o todos naranjas. Toma cada aro con la izquierda, pásalo en el aire a la derecha y déjalo en un círculo de su lado. Al terminar los seis, regrésalos. Importa más que no se caiga que ir rápido.',
    actions: [['Acomodar los aros', beginPlacing], ['Ir al Nivel 1', offerLevel]],
  });
}

function beginPlacing() {
  level = null;
  transfer.end();
  mode = 'place';
  noticeUntil = 0;
  $('hud').hidden = false;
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
  if (ready) return getReady(beginTransfer);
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
  const actions = [
    ['Repetir', unlessMoved(beginPlacing)], ['Nivel 1', unlessMoved(offerLevel)],
    ['Recalibrar', beginCalibration], ['Inicio', goHome],
  ];
  const map = (detour) => transferMap({ legs: s.legs, detour });
  if (!s.finished) {
    const why = { lost: 'Dejé de ver dos aros. ', time: 'Pasaron cinco minutos. ' }[s.over] ?? '';
    return showPanel({
      title: 'Ejercicio incompleto',
      text: `${why}Llegaste a ${s.passes} de 12 pases. Complétalos para recibir estrellas.`,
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
    detourMm: detourExcess(s.legs), errors: s.errors, pauses, weights: LEVEL2_WEIGHTS,
  });
  showResult(r, { detour: findDetour(s.legs), map, pauses, errors: s.errors, elapsedMs: s.elapsedMs, targetMs: s.targetMs, actions });
}

// ---------- Interrupciones ----------

function interrupt() {
  if (mode === 'countdown' && !level) {
    const { then } = countdown;
    countdown = null;
    if (then === beginScan) return offerScan();
    if (then === beginTransfer) return offerTransfer();
    return then === beginTest ? offerTest() : offerLevel();
  }
  if (mode === 'place') return offerTransfer();
  if (mode === 'scan') return offerScan();
  if (mode === 'test') return offerTest();
  if (mode !== 'level' && mode !== 'countdown') return;
  countdown = null;
  level.pause(performance.now());
  showPause('El reloj está detenido. Si moviste el teléfono, recalibra.');
}

function showPause(text) {
  mode = 'paused';
  showPanel({
    title: 'Ejercicio en pausa',
    text,
    actions: [
      ['Continuar', resume],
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
  const target = mode === 'level' && number === 1 ? level.state().current : null;
  if (demo) demo.draw(ctx, t, {
    target, visible: demoVisible(), wander: number === 1 && mode !== 'level', passing: number === 2 && mode === 'level',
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
  if (target) drawTarget(target, level.state().hold, k);
  if (number === 2 && tracker && ['place', 'countdown', 'level'].includes(mode)) drawCircles(k);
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


function label(text, x, y, size) {
  // Con remates, para que la I no parezca una barra.
  ctx.font = `700 ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = size / 5;
  ctx.strokeStyle = '#000';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x, y);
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

/** Traza un círculo acostado sobre la hoja. */
function sheetCircle(center, radius, k, fraction = 1) {
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const a = -Math.PI / 2 + (i / 32) * fraction * 2 * Math.PI;
    const p = applyHomography(area.toPixels, {
      x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius,
    });
    ctx.lineTo(p.x * k, p.y * k);
  }
}

/** Nivel 2: los círculos van sobre la imagen, así que sirve cualquier hoja. */
function drawCircles(k) {
  const playing = mode === 'level';
  for (const hand of playing ? HANDS : ['left']) {
    for (const circle of CIRCLES[hand]) {
      sheetCircle(circle, CIRCLE_RADIUS, k);
      ctx.lineWidth = 7;
      ctx.strokeStyle = 'rgb(0 0 0 / .45)';
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = HAND_COLORS[hand];
      ctx.stroke();
    }
  }
  if (!playing) return;
  for (const ring of level.state().rings) {
    if (!ring.mustReturn) continue;
    sheetCircle(ring, CIRCLE_RADIUS + 3, k);
    ctx.lineWidth = 8;
    ctx.strokeStyle = MARK;
    ctx.stroke();
  }
}

function drawTarget(target, hold, k) {
  const ring = (radius, fraction) => sheetCircle(target, radius, k, fraction);
  ring(HIT_RADIUS_MM);
  ctx.fillStyle = 'rgb(0 0 0 / .45)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = HAND_COLORS[target.hand];
  ctx.stroke();
  if (hold > 0) {
    ring(HIT_RADIUS_MM + 3, hold);
    ctx.strokeStyle = MARK;
    ctx.stroke();
  }
  const c = applyHomography(area.toPixels, target);
  label(LETTERS[target.hand], c.x * k, c.y * k, 40);
}

function drawTip(hand, p, k) {
  ctx.beginPath();
  ctx.arc(p.x * k, p.y * k, 26, 0, 2 * Math.PI);
  // Dos trazos, para que se vea sobre papel claro y sobre fondo oscuro.
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1c1730';
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = HAND_COLORS[hand];
  ctx.stroke();
  label(LETTERS[hand], p.x * k + 46, p.y * k - 30, 36);
}

function drawCorners(k) {
  corners.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k, 8, 0, 2 * Math.PI);
    ctx.fillStyle = MARK;
    ctx.fill();
    label(String(i + 1), p.x * k, p.y * k - 28, 28);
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
$('sound').addEventListener('click', toggleSound);
document.addEventListener('click', sound.unlock, { capture: true });
$('restart').addEventListener('click', beginCalibration);
$('torch').addEventListener('click', torchButton);
$('full').addEventListener('click', fullscreen.enter);
document.addEventListener('fullscreenchange', renderFullscreen);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interrupt();
  else if (running) {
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
if (demo) {
  $('start').textContent = 'Iniciar demostración';
  $('demo-link').textContent = 'Usar la cámara';
  $('demo-link').href = location.pathname;
}
renderRecord();
$('sound').textContent = soundLabel();
