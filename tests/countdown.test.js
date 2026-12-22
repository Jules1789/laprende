import test from 'node:test';
import assert from 'node:assert/strict';
import { createCountdown } from '../public/js/countdown.js';

test('cuenta 5 segundos desde el primer cuadro', () => {
  const c = createCountdown();
  assert.equal(c.update(1000), 5);
  assert.equal(c.update(2100), 4);
  assert.equal(c.update(5999), 1);
  assert.equal(c.update(6000), 0);
});
