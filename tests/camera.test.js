import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraErrorMessage } from '../public/js/camera.js';

test('explica los fallos de cámara', () => {
  assert.match(cameraErrorMessage({ name: 'NotAllowedError' }), /permiso/i);
  assert.match(cameraErrorMessage({ name: 'NotFoundError' }), /no se encontró/i);
  assert.match(cameraErrorMessage({ name: 'NotReadableError' }), /otra aplicación/i);
  assert.match(cameraErrorMessage({ name: 'InsecureContext' }), /https/i);
  assert.ok(cameraErrorMessage({ name: 'Raro' }).length > 0);
});
