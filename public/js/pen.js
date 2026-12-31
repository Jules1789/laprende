import { applyHomography } from './calibration.js';
import { HIT_RADIUS_MM } from './level1.js';

const MARK = '#5b2ba6'; // el violeta de styles.css
const HAND_COLORS = { left: '#2fd27a', right: '#6d9bff' }; // sobre el video

/** Dibuja sobre la imagen con medidas de la hoja, siguiendo su perspectiva. */
export function createPen(ctx) {
  let area = null, k = 1, unit = 1;
  const px = (p) => {
    const q = applyHomography(area.toPixels, p);
    return { x: q.x * k, y: q.y * k };
  };
  const trace = (points) => {
    ctx.beginPath();
    for (const p of points) { const q = px(p); ctx.lineTo(q.x, q.y); }
  };
  const pen = {
    mark: MARK,
    /** Con `clear` se transparenta, para no tapar la punta de la pinza. */
    hand: (hand, clear = false) => HAND_COLORS[hand] + (clear ? '73' : ''),
    /** `scale`: píxeles de la pantalla por cada píxel analizado. */
    look(nextArea, scale) {
      area = nextArea;
      k = scale;
      const a = px({ x: 95, y: 75 }), b = px({ x: 105, y: 75 });
      unit = Math.hypot(b.x - a.x, b.y - a.y) / 10;
    },
    /** `width` en píxeles. `fraction` traza solo una parte, desde arriba. */
    circle(center, radius, { fill = null, stroke = null, width = 4, fraction = 1 }) {
      trace(Array.from({ length: 33 }, (_, i) => {
        const a = -Math.PI / 2 + (i / 32) * fraction * 2 * Math.PI;
        return { x: center.x + Math.cos(a) * radius, y: center.y + Math.sin(a) * radius };
      }));
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    /** Polígono en unidades de la hoja; el borde, en píxeles. */
    area(points, { fill, stroke = null, width = 4 }) {
      trace(points);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
    },
    /** `width` en unidades de la hoja. */
    line(points, { width, color }) {
      trace(points);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.lineWidth = width * unit;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.lineCap = 'butt';
      ctx.lineJoin = 'miter';
    },
    text(text, at, size, { color, rise = 0 } = {}) {
      const p = px(at);
      pen.label(text, p.x, p.y - rise, size, color);
    },
    /** Texto en píxeles de la pantalla, con borde para leerse sobre cualquier fondo. */
    label(text, x, y, size, color = '#fff') {
      // Las letras sueltas van con remates, para que la I no parezca una barra.
      ctx.font = `700 ${size}px ${text.length === 1 ? "Georgia, 'Times New Roman', serif" : 'system-ui, sans-serif'}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size / 5;
      ctx.strokeStyle = '#000';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = color;
      ctx.fillText(text, x, y);
      ctx.lineJoin = 'miter';
    },
    /** Blanco con la letra de su pinza; `hold` es cuánto falta de permanencia. */
    target(target, hold) {
      const radius = target.radius ?? HIT_RADIUS_MM;
      pen.circle(target, radius, { fill: 'rgb(0 0 0 / .45)', stroke: HAND_COLORS[target.hand], width: 8 });
      if (hold > 0) pen.circle(target, radius + 3, { stroke: MARK, width: 8, fraction: hold });
      pen.text(target.hand === 'left' ? 'I' : 'D', target, Math.min(40, 4 * radius));
    },
  };
  return pen;
}
