import test from 'node:test';
import assert from 'node:assert/strict';
import { cameraErrorMessage, setTorch } from '../public/js/camera.js';

test('explica los fallos de cámara', () => {
  assert.match(cameraErrorMessage({ name: 'NotAllowedError' }), /permiso/i);
  assert.match(cameraErrorMessage({ name: 'NotFoundError' }), /no se encontró/i);
  assert.match(cameraErrorMessage({ name: 'NotReadableError' }), /otra aplicación/i);
  assert.match(cameraErrorMessage({ name: 'InsecureContext' }), /https/i);
  assert.ok(cameraErrorMessage({ name: 'Raro' }).length > 0);
});

const videoWith = (capabilities, applied = [], fail = false) => ({
  srcObject: {
    getVideoTracks: () => [{
      getCapabilities: () => capabilities,
      applyConstraints: async (c) => { if (fail) throw new Error('ocupado'); applied.push(c); },
    }],
  },
});

test('enciende y apaga el flash cuando el teléfono lo permite', async () => {
  const applied = [];
  assert.equal(await setTorch(videoWith({ torch: true }, applied), true), true);
  assert.equal(await setTorch(videoWith({ torch: [false, true] }, applied), false), true);
  assert.deepEqual(applied, [{ advanced: [{ torch: true }] }, { advanced: [{ torch: false }] }]);
});

test('avisa si el flash no se puede usar', async () => {
  const applied = [];
  assert.equal(await setTorch(videoWith({}, applied), true), false);
  assert.equal(await setTorch(videoWith({ torch: false }, applied), true), false);
  assert.equal(await setTorch(videoWith({ torch: true }, applied, true), true), false);
  assert.equal(await setTorch({ srcObject: null }, true), false);
  assert.deepEqual(applied, []);
});
