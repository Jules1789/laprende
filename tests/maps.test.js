import test from 'node:test';
import assert from 'node:assert/strict';
import { laneMap, podiumSvg } from '../public/js/map.js';
import { LANES } from '../public/js/lanes.js';
import { loadPoints, savePoints } from '../public/js/records.js';

test('el mapa del nivel 3 dibuja caminos, recorrido y salidas', () => {
  const svg = laneMap({ lanes: LANES, traces: [{ hand: 'left', points: [{ x: 1, y: 1 }, { x: 9, y: 9 }] }], slips: [{ x: 50, y: 50 }] });
  assert.equal(svg.match(/class="lane"/g).length, 4);
  assert.equal(svg.match(/class="slip"/g).length, 1);
  assert.match(svg, /1 salida marcada/);
  assert.doesNotMatch(svg, /NaN|undefined/);
});
test('el podio tiene un escalón por jugador y resalta a quien ganó', () => {
  for (const n of [2, 3, 4]) {
    const svg = podiumSvg([9, 6, 3, 0].slice(0, n).map((total, i) => ({ player: i + 1, total })));
    assert.equal(svg.match(/<rect/g).length, n);
    assert.equal(svg.match(/step first/g).length, 1);
    assert.doesNotMatch(svg, /NaN/);
  }
  assert.doesNotMatch(podiumSvg([{ player: 1, total: 0 }, { player: 2, total: 0 }]), /NaN/);
});
test('el récord de puntos solo sube, y cero no es récord', () => {
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  assert.equal(loadPoints(s, 'x'), null);
  assert.equal(savePoints(s, 'x', 0), false);
  assert.equal(savePoints(s, 'x', 5), true);
  assert.equal(savePoints(s, 'x', 5), false);
  assert.equal(loadPoints(s, 'x'), 5);
  assert.equal(savePoints(null, 'x', 5), false);
});
test('el mapa de Despega distingue el vaso de un camino', () => {
  const svg = laneMap({ lanes: [{ points: [{ x: 1, y: 1 }, { x: 9, y: 9 }], vessel: true }], traces: [], slips: [] });
  assert.match(svg, /class="lane vessel"/);
});
