import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { resolveFile } from '../scripts/serve.mjs';

test('sirve la página y sus módulos', () => {
  assert.equal(path.basename(resolveFile('/?demo=1')), 'index.html');
  assert.equal(path.basename(resolveFile('/js/app.js')), 'app.js');
});
test('no sale de public', () => {
  for (const url of ['/../package.json', '/..%2f.cert/key.pem', '/..%5cscripts%5cserve.mjs', '/%', '/../public-otro/a.js']) {
    assert.equal(resolveFile(url), null, url);
  }
});
test('sirve el logotipo, los íconos y el manifiesto', () => {
  for (const f of ['marca/logo.svg', 'marca/icono-180.png', 'app.webmanifest']) {
    assert.equal(path.basename(resolveFile(`/${f}`) ?? ''), path.basename(f));
  }
});
