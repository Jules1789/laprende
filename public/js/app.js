import { sampleProfile, profilesTooClose } from './color.js';
import { findMarker } from './tracker.js';
import { SHEET, computeHomography, applyHomography, invert } from './calibration.js';
import { createMotion } from './motion.js';
import { makeTargets, createLevel1, HIT_RADIUS_MM } from './level1.js';
import { createCountdown } from './countdown.js';
import { score, LEVEL1_TARGET_MS } from './scoring.js';
import { loadRecord, saveRecord } from './records.js';
import { startCamera, stopCamera, cameraErrorMessage } from './camera.js';
import { createDemo } from './demo.js';

const ANALYSIS_WIDTH = 320;
const TEST_MS = 10000;
const MIN_FPS = 25, MIN_DETECTION = 0.95, MIN_VISIBLE = 0.8;
const NAMES = { left: 'izquierda', right: 'derecha' };
const LETTERS = { left: 'I', right: 'D' };

const $ = (id) => document.getElementById(id);
const view = $('view'), video = $('video');
const ctx = view.getContext('2d');
const small = document.createElement('canvas');
const smallCtx = small.getContext('2d', { willReadFrequently: true });

const demo = new URLSearchParams(location.search).has('demo') ? createDemo() : null;
// La demostración no debe pisar el récord de quien practica.
const RECORD_KEY = demo ? 'nivel1-demo' : 'nivel1';
const storage = (() => { try { return localStorage; } catch { return null; } })();

// home | corners | tape-left | tape-right | idle | countdown | test | level | paused | result
let mode = 'home';
let running = false;
let image = null;           // último cuadro reducido
let corners = [];           // en píxeles del cuadro reducido
let toMm = null, toPixels = null;
let profiles = { left: null, right: null };
let pointer = null;         // dedo sobre la imagen, en píxeles del cuadro reducido
let test = null, level = null, motion = null;
let countdown = null;       // { clock, then }
let moved = false;          // el teléfono giró y la calibración ya no sirve
let promptTimer = 0;

// ---------- Interfaz ----------

function showPrompt(text, { bad = false, ms = 0 } = {}) {
  clearTimeout(promptTimer);
  $('prompt').hidden = !text;
  $('prompt').textContent = text;
  $('prompt').classList.toggle('bad', bad);
  if (ms) promptTimer = setTimeout(() => showPrompt(''), ms);
}

const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

function showPanel({ title, text = '', stars = null, rows = [], actions }) {
  showPrompt('');
  $('hud').hidden = $('restart').hidden = $('count').hidden = true;
  $('panel-title').textContent = title;
  $('panel-text').textContent = text;
  $('panel-stars').hidden = stars === null;
  if (stars !== null) {
    $('panel-stars').textContent = starText(stars);
    $('panel-stars').setAttribute('aria-label', `${stars} de 3 estrellas`);
  }
  $('panel-rows').replaceChildren(...rows.flatMap(([label, value, ok = true]) => {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    dd.classList.toggle('bad', !ok);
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
}

function renderRecord() {
  const record = loadRecord(storage, RECORD_KEY);
  $('record').textContent = record
    ? `Tu récord: ${record.percent} % ${starText(record.stars)}`
    : 'Todavía no tienes récord.';
}

function goHome() {
  running = false;
  mode = 'home';
  stopCamera(video);
  $('stage').hidden = true;
  $('home').hidden = false;
  renderRecord();
}

// ---------- Inicio y calibración ----------

async function start() {
  $('start').disabled = true;
  $('home').hidden = true;
  $('stage').hidden = false;
  $('panel').hidden = true;
  try {
    if (!demo) {
      await startCamera(video);
      const [track] = video.srcObject.getVideoTracks();
      track.addEventListener('mute', interrupt);
      track.addEventListener('ended', cameraLost);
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
  toMm = toPixels = null;
  profiles = { left: null, right: null };
  level = test = countdown = null;
  moved = false;
  $('hud').hidden = $('count').hidden = true;
  $('restart').hidden = false;
  mode = 'corners';
  if (demo) return calibrateDemo();
  showPrompt('Toca la cruz 1. Puedes deslizar el dedo para afinar.');
}

function calibrateDemo() {
  draw(performance.now());
  const k = small.width / view.width;
  const scale = ({ x, y }) => ({ x: x * k, y: y * k });
  setCorners(demo.corners.map(scale));
  for (const hand of ['left', 'right']) {
    const p = scale(demo.tipPixels(hand));
    profiles[hand] = sampleProfile(image, p.x, p.y, 2);
  }
  offerTest();
}

function setCorners(points) {
  corners = points;
  toMm = computeHomography(points);
  toPixels = toMm && invert(toMm);
  return Boolean(toMm);
}

function handleTap(point) {
  if (mode === 'corners') {
    corners.push(point);
    if (corners.length < 4) return showPrompt(`Toca la cruz ${corners.length + 1}.`);
    if (!setCorners(corners)) {
      corners = [];
      return showPrompt('No reconocí la hoja. Toca las cruces en orden: 1, 2, 3 y 4. La 1 debe verse arriba a la izquierda.', { bad: true });
    }
    mode = 'tape-left';
    return showPrompt('Toca la cinta de la pinza izquierda.');
  }
  if (mode !== 'tape-left' && mode !== 'tape-right') return;

  const hand = mode === 'tape-left' ? 'left' : 'right';
  const profile = sampleProfile(image, point.x, point.y, 2);
  if (!profile) {
    return showPrompt(`Ahí no hay un color vivo. Toca el centro de la cinta ${NAMES[hand]} o agrega luz.`, { bad: true });
  }
  if (hand === 'right' && profilesTooClose(profiles.left, profile)) {
    return showPrompt('Ese color se parece demasiado al de la izquierda. Toca la cinta derecha o cámbiala por otro color.', { bad: true });
  }
  profiles[hand] = profile;
  if (hand === 'left') {
    mode = 'tape-right';
    showPrompt('Ahora toca la cinta de la pinza derecha.');
  } else {
    offerTest();
  }
}

// ---------- Cuenta regresiva ----------

/** Da tiempo de retomar las pinzas: para tocar la pantalla hubo que soltar una. */
function getReady(then) {
  countdown = { clock: createCountdown(), then };
  mode = 'countdown';
  $('count').textContent = '';
  $('count').hidden = false;
  showPrompt('Toma las dos pinzas.');
}

function updateCountdown(t) {
  const left = countdown.clock.update(t);
  $('count').textContent = left;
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
    actions: [['Empezar prueba', () => getReady(beginTest)], ['Recalibrar', beginCalibration]],
  });
}

function beginTest() {
  test = { startedAt: null, frames: 0, motion: createMotion() };
  mode = 'test';
}

function updateTest(hands, t) {
  test.startedAt ??= t;
  test.motion.add(hands, t);
  test.frames++;
  const elapsed = t - test.startedAt;
  showPrompt(`Mueve las dos pinzas: ${Math.max(0, Math.ceil((TEST_MS - elapsed) / 1000))} s`);
  if (elapsed < TEST_MS) return;

  const fps = ((test.frames - 1) * 1000) / elapsed;
  const { left, right } = test.motion.summary().visibleRatio;
  const ok = fps >= MIN_FPS && left >= MIN_DETECTION && right >= MIN_DETECTION;
  // Hacia abajo, para que nunca se lea 95 % en rojo.
  const percent = (r) => `${Math.floor(r * 100)} %`;
  test = null;
  mode = 'idle';
  showPanel({
    title: ok ? 'El seguimiento funciona bien' : 'El seguimiento necesita ajustes',
    text: ok ? 'Ya puedes practicar.' : 'Prueba con más luz, cintas más anchas o una calibración nueva. Se busca al menos 25 cuadros por segundo y 95 % de detección.',
    rows: [
      ['Cuadros por segundo', String(Math.floor(fps)), fps >= MIN_FPS],
      ['Pinza izquierda detectada', percent(left), left >= MIN_DETECTION],
      ['Pinza derecha detectada', percent(right), right >= MIN_DETECTION],
    ],
    actions: [['Ir al Nivel 1', offerLevel], ['Repetir prueba', () => getReady(beginTest)], ['Recalibrar', beginCalibration]],
  });
}

// ---------- Nivel 1 ----------

function offerLevel() {
  showPanel({
    title: 'Nivel 1: Conoce tus pinzas',
    text: 'Lleva a cada blanco la pinza que indica su letra: I izquierda, D derecha. Mantén la punta ahí un instante. Importa más hacerlo bien que rápido.',
    actions: [['Empezar', () => getReady(beginLevel)]],
  });
}

function beginLevel() {
  level = createLevel1(makeTargets());
  motion = createMotion();
  mode = 'level';
  $('hud').hidden = false;
  showPrompt('');
}

function updateLevel(hands, t) {
  motion.add(hands, t);
  const events = level.update(hands, t);
  if (events.includes('wrong-hand')) {
    const { hand } = level.state().current;
    showPrompt(`Pinza equivocada: este blanco es de la ${NAMES[hand]}.`, { bad: true, ms: 1800 });
  }
  if (events.includes('hit')) showPrompt('');
  const s = level.state();
  $('hud-count').textContent = `Blancos ${s.index}/10`;
  $('hud-time').textContent = `${Math.floor(s.elapsedMs / 1000)} s`;
  $('hud-errors').textContent = `Errores ${s.errors}`;
  if (events.includes('finished')) finishLevel();
}

function finishLevel() {
  const s = level.state();
  const { pathMm, pauses } = motion.summary();
  level = null;
  mode = 'result';
  const repeat = () => (moved ? askRecalibration() : getReady(beginLevel));
  const actions = [['Repetir', repeat], ['Recalibrar', beginCalibration], ['Inicio', goHome]];

  if (!s.finished) {
    return showPanel({
      title: 'Ejercicio incompleto',
      text: `Llegaste a ${s.index} de 10 blancos. Complétalos para recibir estrellas.`,
      stars: 0,
      actions,
    });
  }
  const r = score({
    finished: true, elapsedMs: s.elapsedMs, targetMs: LEVEL1_TARGET_MS,
    pathMm: pathMm.left + pathMm.right, idealMm: s.idealMm, errors: s.errors, pauses,
  });
  const reliable = s.activeVisible >= MIN_VISIBLE;
  const isRecord = reliable && saveRecord(storage, RECORD_KEY, r);
  showPanel({
    title: reliable ? `${r.percent} %` : 'Seguimiento insuficiente',
    text: reliable
      ? (isRecord ? `Nuevo récord. ${advice(r)}` : advice(r))
      : 'Las pinzas se perdieron de vista demasiado tiempo, así que este intento no cuenta. Mejora la luz o recalibra.',
    stars: reliable ? r.stars : null,
    rows: reliable ? [
      ['Calidad (80 %)', `${r.quality} %`],
      ['Economía de movimiento', `${r.parts.economy} %`],
      ['Errores', String(s.errors)],
      ['Veces que te trabaste', String(pauses)],
      ['Velocidad (20 %)', `${r.speed} %`],
      ['Tiempo', `${(s.elapsedMs / 1000).toFixed(1)} s`],
    ] : [],
    actions,
  });
}

function advice({ percent, parts, speed }) {
  if (percent === 100) return 'Ejercicio perfecto.';
  const options = [
    [parts.errors, 'Fíjate en la letra del blanco antes de mover la pinza.'],
    [parts.economy, 'Busca el camino más directo a cada blanco.'],
    [parts.pauses, 'Procura que el movimiento sea continuo.'],
    [speed, 'Tu técnica va bien. Ahora gana fluidez.'],
  ];
  return options.reduce((a, b) => (b[0] < a[0] ? b : a))[1];
}

// ---------- Interrupciones ----------

function interrupt() {
  if (mode === 'countdown' && !level) {
    const { then } = countdown;
    countdown = null;
    return then === beginTest ? offerTest() : offerLevel();
  }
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
    actions: [['Continuar', resume], ['Recalibrar', beginCalibration], ['Terminar', finishLevel]],
  });
}

async function resume() {
  if (!demo) {
    // Tras una llamada el video puede quedar detenido o la cámara seguir ocupada.
    const paused = level;
    try { await video.play(); } catch { /* se comprueba abajo */ }
    if (level !== paused || mode !== 'paused') return;
    if (video.paused || video.srcObject?.getVideoTracks()[0]?.muted) {
      return showPause('La cámara sigue detenida. Espera a que se libere y vuelve a continuar.');
    }
  }
  getReady(() => {
    level.resume(performance.now());
    mode = 'level';
    $('hud').hidden = false;
  });
}

function rotated() {
  if (!running || demo) return;
  moved = true;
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
    if (mode === 'test') updateTest(hands, t);
    else if (mode === 'level') updateLevel(hands, t);
    else if (mode === 'countdown') updateCountdown(t);
  }
  nextFrame();
}

/** Dibuja el cuadro, localiza las pinzas y pinta los gráficos encima. */
function draw(t) {
  const width = demo ? demo.width : video.videoWidth;
  const height = demo ? demo.height : video.videoHeight;
  if (view.width !== width || view.height !== height) {
    view.width = width;
    view.height = height;
    small.width = ANALYSIS_WIDTH;
    small.height = Math.round((ANALYSIS_WIDTH * height) / width);
  }
  const target = mode === 'level' ? level.state().current : null;
  if (demo) demo.draw(ctx, t, target);
  else ctx.drawImage(video, 0, 0, width, height);
  smallCtx.drawImage(demo ? view : video, 0, 0, small.width, small.height);
  image = smallCtx.getImageData(0, 0, small.width, small.height);

  const pixels = {
    left: profiles.left && findMarker(image, profiles.left),
    right: profiles.right && findMarker(image, profiles.right),
  };
  const k = width / small.width;
  if (toPixels) drawSheet(k);
  if (target) drawTarget(target, level.state().hold, k);
  for (const hand of ['left', 'right']) if (pixels[hand]) drawTip(hand, pixels[hand], k);
  if (mode === 'corners') drawCorners(k);
  if (pointer) drawLoupe(k);

  const mm = (p) => (p && toMm ? applyHomography(toMm, p) : null);
  return { left: mm(pixels.left), right: mm(pixels.right) };
}

const handColor = (hand) => `hsl(${profiles[hand].h} 85% 55%)`;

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
    const q = applyHomography(toPixels, p);
    ctx.lineTo(q.x * k, q.y * k);
  }
  ctx.closePath();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgb(242 193 78 / .7)';
  ctx.stroke();
}

function drawTarget(target, hold, k) {
  const ring = (radius, fraction = 1) => {
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const a = -Math.PI / 2 + (i / 32) * fraction * 2 * Math.PI;
      const p = applyHomography(toPixels, {
        x: target.x + Math.cos(a) * radius, y: target.y + Math.sin(a) * radius,
      });
      ctx.lineTo(p.x * k, p.y * k);
    }
  };
  ring(HIT_RADIUS_MM);
  ctx.fillStyle = 'rgb(0 0 0 / .45)';
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = handColor(target.hand);
  ctx.stroke();
  if (hold > 0) {
    ring(HIT_RADIUS_MM + 3, hold);
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }
  const c = applyHomography(toPixels, target);
  label(LETTERS[target.hand], c.x * k, c.y * k, 40);
}

function drawTip(hand, p, k) {
  ctx.beginPath();
  ctx.arc(p.x * k, p.y * k, 26, 0, 2 * Math.PI);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#fff';
  ctx.stroke();
  label(LETTERS[hand], p.x * k + 42, p.y * k - 28, 26);
}

function drawCorners(k) {
  corners.forEach((p, i) => {
    ctx.beginPath();
    ctx.arc(p.x * k, p.y * k, 8, 0, 2 * Math.PI);
    ctx.fillStyle = '#f2c14e';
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
  ctx.strokeStyle = '#f2c14e';
  ctx.strokeRect(left, 16, size, size);
  ctx.beginPath();
  ctx.moveTo(left + size / 2 - 20, 16 + size / 2); ctx.lineTo(left + size / 2 + 20, 16 + size / 2);
  ctx.moveTo(left + size / 2, 16 + size / 2 - 20); ctx.lineTo(left + size / 2, 16 + size / 2 + 20);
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

const calibrating = () => ['corners', 'tape-left', 'tape-right'].includes(mode);
view.addEventListener('pointerdown', (e) => {
  if (!calibrating()) return;
  view.setPointerCapture(e.pointerId);
  pointer = toImage(e);
});
view.addEventListener('pointermove', (e) => { if (pointer) pointer = toImage(e) ?? pointer; });
view.addEventListener('pointerup', () => {
  const point = pointer;
  pointer = null;
  if (point) handleTap(point);
});
view.addEventListener('pointercancel', () => { pointer = null; });

$('start').addEventListener('click', start);
$('stop').addEventListener('click', finishLevel);
$('restart').addEventListener('click', beginCalibration);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interrupt();
  else if (running) keepAwake();
});
matchMedia('(orientation: portrait)').addEventListener('change', rotated);
screen.orientation?.addEventListener?.('change', rotated); // también el giro de 180°

if (demo) {
  $('start').textContent = 'Iniciar demostración';
  $('demo-link').textContent = 'Usar la cámara';
  $('demo-link').href = location.pathname;
}
renderRecord();
