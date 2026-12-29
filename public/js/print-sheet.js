import { SHEET } from './calibration.js';

/** Hoja carta horizontal, en mm. */
export const PAGE = { width: 279.4, height: 215.8 };
/** Ancho entre las cruces 1 y 2. Con menos de 10 cm las pinzas tapan los blancos. */
export const WIDTHS_CM = { min: 10, max: 20 };
export const DEFAULT_CM = 14;
const MARGIN = 20; // papel blanco alrededor de las cruces, en unidades de la hoja

/** Todo se escala junto, así que la app reconoce cualquier tamaño sin preguntarlo. */
export function layout(cm) {
  const scale = (cm * 10) / SHEET.width;
  const width = SHEET.width * scale, height = SHEET.height * scale;
  const x = (PAGE.width - width) / 2, y = (PAGE.height - height) / 2, margin = MARGIN * scale;
  return {
    scale,
    crosses: [{ x, y }, { x: x + width, y }, { x: x + width, y: y + height }, { x, y: y + height }],
    cut: { x: x - margin, y: y - margin, width: width + 2 * margin, height: height + 2 * margin },
  };
}

export function sheetSvg(cm) {
  const { scale, crosses: [origin], cut } = layout(cm);
  const { width: w, height: h } = SHEET;
  const line = (mm) => mm / scale; // grosor que no adelgaza en las hojas chicas
  return `<svg viewBox="0 0 ${PAGE.width} ${PAGE.height}" role="img" aria-label="Hoja con cuatro cruces numeradas y dos zonas" font-family="sans-serif" text-anchor="middle">
  <defs><path id="cruz" d="M-6 0H6M0-6V6" stroke="#000" stroke-width="${line(1.2)}" fill="none"/></defs>
  <rect x="${cut.x}" y="${cut.y}" width="${cut.width}" height="${cut.height}" fill="none" stroke="#999" stroke-width=".3" stroke-dasharray="3 2"/>
  <text x="${PAGE.width / 2}" y="${cut.y + cut.height + 4.5}" font-size="3.5">Recorta por la línea punteada. De la cruz 1 a la 2 hay ${cm * 10} mm.</text>
  <g transform="translate(${origin.x} ${origin.y}) scale(${scale})" font-size="8">
    <rect width="${w}" height="${h}" fill="none" stroke="#bbb" stroke-width="${line(0.4)}"/>
    <path d="M${w / 2} 0V${h}" stroke="#888" stroke-width="${line(0.6)}" stroke-dasharray="4 3"/>
    <use href="#cruz"/><use href="#cruz" x="${w}"/><use href="#cruz" x="${w}" y="${h}"/><use href="#cruz" y="${h}"/>
    <text x="-12" y="-4">1</text><text x="${w + 12}" y="-4">2</text>
    <text x="${w + 12}" y="${h + 10}">3</text><text x="-12" y="${h + 10}">4</text>
    <g fill="#777"><text x="${w / 4}" y="-8">IZQUIERDA</text><text x="${(3 * w) / 4}" y="-8">DERECHA</text></g>
  </g>
</svg>`;
}
