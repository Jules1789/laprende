import { loadHistory, clearHistory, progress, summaryText, shortDate } from './history.js';
import { clearRecord } from './records.js';
import { chartSvg, nearestAttempt } from './chart.js';

const SHOWN = 30; // más puntos ya no se distinguen en un teléfono
const $ = (id) => document.getElementById(id);

/** Pantalla "Mi avance". */
export function createProgressScreen({ storage, levels, demo, onClose }) {
  let level = levels[0];
  let history = [], shown = [], selected = 0, drawnWidth = 0;
  const chartWidth = () => Math.max(300, $('chart').clientWidth);

  function cells(tag, values) {
    const row = document.createElement('tr');
    row.append(...values.map((v, i) => {
      const cell = document.createElement(i === 0 ? 'th' : tag);
      if (i === 0 && tag === 'td') cell.scope = 'row';
      cell.textContent = v;
      return cell;
    }));
    return row;
  }

  function draw() {
    drawnWidth = chartWidth();
    $('chart').innerHTML = chartSvg(shown, { width: drawnWidth, selected });
    const a = shown[selected], number = history.length - shown.length + selected + 1;
    $('chart-detail').textContent = `Intento ${number}, ${shortDate(a.at)}: ${a.percent} %`;
  }

  function select(i) {
    if (i === selected) return;
    selected = i;
    draw();
  }

  const used = () => levels.filter((l) => loadHistory(storage, l.key).length);

  /** Los botones de nivel solo aparecen si hay intentos en más de uno. */
  function renderLevels() {
    const shownLevels = used();
    $('progress-levels').hidden = shownLevels.length < 2;
    $('progress-levels').replaceChildren('Nivel', ...shownLevels.map((l) => {
      const button = document.createElement('button');
      button.textContent = l.name.replace('Nivel ', '');
      button.setAttribute('aria-label', l.name);
      button.setAttribute('aria-pressed', l === level);
      button.addEventListener('click', () => {
        level = l;
        history = loadHistory(storage, l.key);
        render();
        $('progress-levels').querySelector('[aria-pressed="true"]')?.focus();
      });
      return button;
    }));
  }

  function render() {
    renderLevels();
    $('chart-title').textContent = `${level.name}: resultado de cada intento`;
    shown = history.slice(-SHOWN);
    selected = shown.length - 1;
    const { count, recent, before, text } = progress(history);
    $('progress-text').textContent = text;
    $('compare-head').replaceChildren(cells('th', before ? ['Promedio', `Últimos ${count}`, `${count} anteriores`] : ['Promedio', 'Hasta hoy']));
    $('compare-body').replaceChildren(...[
      ['Resultado', 'percent', ' %'], ['Calidad', 'quality', ' %'], ['Economía', 'economy', ' %'],
      ['Errores', 'errors', ''], ['Trabas', 'pauses', ''], ['Tiempo', 'seconds', ' s'],
    ].map(([name, field, unit]) => cells('td', [name, `${recent[field]}${unit}`, ...(before ? [`${before[field]}${unit}`] : [])])));
    $('attempts-title').textContent = history.length === 1 ? 'Ver el intento' : `Ver los ${history.length} intentos`;
    $('attempts-body').replaceChildren(...history.map((a, i) => cells('td', [
      i + 1, shortDate(a.at, true), `${a.percent} %`, `${a.economy} %`, a.errors, a.pauses, `${a.seconds} s`,
    ])).reverse());
    $('share-status').textContent = '';
    $('share').hidden = demo;
    draw();
  }

  async function share() {
    const text = summaryText(history, level.name);
    try {
      if (navigator.share) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      $('share-status').textContent = 'Resumen copiado. Pégalo en un mensaje.';
    } catch (error) {
      if (error.name !== 'AbortError') $('share-status').textContent = 'No se pudo compartir. Toma una captura de esta pantalla.';
    }
  }

  function erase() {
    if (!confirm(`¿Borrar los intentos y el récord del ${level.name} en este teléfono? No se pueden recuperar.`)) return;
    clearHistory(storage, level.key);
    clearRecord(storage, level.key);
    onClose();
  }

  const pick = (e) => select(nearestAttempt(e.clientX - $('chart').getBoundingClientRect().left, shown.length, drawnWidth));
  $('chart').addEventListener('pointermove', pick);
  $('chart').addEventListener('pointerdown', pick);
  $('chart').addEventListener('keydown', (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    select(Math.min(shown.length - 1, Math.max(0, selected + move)));
  });
  $('share').addEventListener('click', share);
  $('erase').addEventListener('click', erase);
  $('progress-close').addEventListener('click', onClose);
  new ResizeObserver(() => { if (!$('progress').hidden && shown.length && chartWidth() !== drawnWidth) draw(); }).observe($('chart'));

  return {
    available: () => used().length > 0,
    /** Abre en el nivel del último intento. */
    open() {
      const last = (l) => loadHistory(storage, l.key).at(-1).at;
      if (!used().length) return;
      level = used().reduce((a, b) => (last(b) > last(a) ? b : a));
      history = loadHistory(storage, level.key);
      $('home').hidden = true;
      $('progress').hidden = false;
      scrollTo(0, 0);
      render();
      $('progress-title').focus({ preventScroll: true });
    },
  };
}
