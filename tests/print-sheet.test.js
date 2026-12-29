import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGE, WIDTHS_CM, DEFAULT_CM, layout, sheetSvg } from '../public/js/print-sheet.js';

test('se puede elegir de 10 a 20 cm y empieza más chica que la hoja original', () => {
  assert.deepEqual([WIDTHS_CM.min, WIDTHS_CM.max], [10, 20]);
  assert.equal(DEFAULT_CM, 14);
});

test('entre las cruces hay la medida elegida, en proporción 4:3', () => {
  const { crosses: [a, b, c, d] } = layout(14);
  assert.ok(Math.abs(b.x - a.x - 140) < 1e-9 && a.y === b.y);
  assert.ok(Math.abs(c.y - b.y - 105) < 1e-9 && b.x === c.x);
  assert.ok(d.x === a.x && d.y === c.y);
});

test('ya recortada mide lo que se anuncia', () => {
  assert.deepEqual(layout(14).cut.width.toFixed(1), '168.0');
  assert.deepEqual(layout(14).cut.height.toFixed(1), '133.0');
});

test('todos los tamaños caben en una hoja carta con margen para la impresora', () => {
  for (let cm = WIDTHS_CM.min; cm <= WIDTHS_CM.max; cm++) {
    const { cut } = layout(cm);
    assert.ok(cut.x >= 7 && cut.y >= 7, `${cm} cm`);
    assert.ok(cut.x + cut.width <= PAGE.width - 7 && cut.y + cut.height <= PAGE.height - 7, `${cm} cm`);
  }
});

test('el dibujo lleva las cuatro cruces, sus números y la medida', () => {
  const svg = sheetSvg(12);
  assert.equal(svg.match(/href="#cruz"/g).length, 4);
  for (const n of [1, 2, 3, 4]) assert.ok(svg.includes(`>${n}</text>`), `falta el ${n}`);
  assert.ok(svg.includes('120 mm'));
});
