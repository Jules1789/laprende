import test from 'node:test';
import assert from 'node:assert/strict';
import { createSound, starNotes } from '../public/js/sound.js';

const memoria = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };

test('una nota por estrella y un remate con las tres', () => {
  assert.equal(starNotes(0).length, 0);
  assert.equal(starNotes(2).length, 2);
  assert.equal(starNotes(3).length, 4);
});
test('empieza encendido y recuerda si se silencia', () => {
  const s = memoria();
  const a = createSound(s);
  assert.equal(a.enabled(), true);
  a.toggle();
  assert.equal(createSound(s).enabled(), false);
});
test('sin audio ni almacenamiento no falla', () => {
  const falla = () => { throw new Error('bloqueado'); };
  const a = createSound({ getItem: falla, setItem: falla });
  a.unlock(); a.play('hit'); a.stars(3); a.toggle();
  assert.equal(a.enabled(), false);
  assert.equal(createSound(null).enabled(), true);
});
