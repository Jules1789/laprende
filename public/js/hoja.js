import { WIDTHS_CM, DEFAULT_CM, layout, sheetSvg } from './print-sheet.js';

const $ = (id) => document.getElementById(id);
const input = $('ancho');
Object.assign(input, WIDTHS_CM);
input.value = DEFAULT_CM;

function show() {
  const { cut } = layout(+input.value);
  const text = `Recortada mide ${(cut.width / 10).toFixed(1)} × ${(cut.height / 10).toFixed(1)} cm`;
  $('medidas').textContent = text;
  input.setAttribute('aria-valuetext', text);
  $('hoja').innerHTML = sheetSvg(+input.value);
}
input.addEventListener('input', show);
$('imprimir').addEventListener('click', () => print());
show();
