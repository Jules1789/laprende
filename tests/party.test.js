import test from 'node:test';
import assert from 'node:assert/strict';
import { createParty } from '../public/js/party.js';
import { MINIGAMES, seeded } from '../public/js/minigames.js';

test('cada jugador pasa por los tres minijuegos con la misma semilla', () => {
  const party = createParty(3, seeded(1)), turns = [];
  while (!party.finished()) { turns.push(party.turn()); party.record(5); }
  assert.equal(turns.length, 9);
  for (let i = 0; i < 9; i += 3) {
    assert.deepEqual(turns.slice(i, i + 3).map((q) => q.player), [1, 2, 3]);
    assert.equal(new Set(turns.slice(i, i + 3).map((q) => q.seed)).size, 1);
    assert.equal(new Set(turns.slice(i, i + 3).map((q) => q.game.id)).size, 1);
  }
  assert.equal(new Set(turns.map((q) => q.game.id)).size, MINIGAMES.length);
});
test('reparte 3, 2, 1; los empates reciben lo mismo y con cero no se gana', () => {
  const party = createParty(4, seeded(1));
  [10, 4, 10, 0].forEach((n) => party.record(n));
  assert.deepEqual(party.standings().map((s) => [s.player, s.total]), [[1, 3], [3, 3], [2, 1], [4, 0]]);
  assert.deepEqual(party.lastRound().map((s) => [s.player, s.points, s.award]), [[1, 10, 3], [3, 10, 3], [2, 4, 1], [4, 0, 0]]);
});
test('dice quién ganó, también con empate', () => {
  const play = (rows) => { const party = createParty(2, seeded(2)); rows.flat().forEach((n) => party.record(n)); return party.winners(); };
  assert.deepEqual(play([[5, 1], [5, 1], [1, 5]]), [1]);
  assert.deepEqual(play([[5, 1], [1, 5], [3, 3]]), [1, 2]);
});
test('cada minijuego del torneo sube un nivel y todos juegan el mismo', () => {
  const party = createParty(2, seeded(3), 8), grades = [];
  while (!party.finished()) { grades.push(party.turn().grade); party.record(1); }
  assert.deepEqual(grades, [8, 8, 9, 9, 10, 10]);
});
