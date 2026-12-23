// Servidor local. La cámara del teléfono exige https, así que se crea un certificado propio.
import { createServer as createHttp } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { X509Certificate } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const CERT = path.join(ROOT, '.cert');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
};

/** Archivo que corresponde a una dirección, o null si queda fuera de public/. */
export function resolveFile(url) {
  let name;
  try { name = decodeURIComponent(url.split('?')[0]); } catch { return null; }
  const file = path.join(PUBLIC, name === '/' ? 'index.html' : name);
  return file.startsWith(PUBLIC + path.sep) && TYPES[path.extname(file)] ? file : null;
}

async function handle(request, response) {
  const file = resolveFile(request.url);
  try {
    if (!file) throw new Error('fuera de public');
    const body = await readFile(file);
    response.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)],
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('No encontrado');
  }
}

const localAddresses = () => Object.values(networkInterfaces()).flat()
  .filter((n) => n.family === 'IPv4' && !n.internal).map((n) => n.address);

function certificate(addresses) {
  const key = path.join(CERT, 'key.pem'), cert = path.join(CERT, 'cert.pem');
  const read = () => ({ key: readFileSync(key), cert: readFileSync(cert) });
  if (existsSync(key) && existsSync(cert)) {
    const current = new X509Certificate(readFileSync(cert));
    if (new Date(current.validTo) > new Date() && addresses.every((a) => current.checkIP(a))) return read();
  }
  mkdirSync(CERT, { recursive: true });
  const names = ['DNS:localhost', 'IP:127.0.0.1', ...addresses.map((a) => `IP:${a}`)].join(',');
  const args = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-subj', '/CN=Simulador local',
    '-addext', `subjectAltName=${names}`, '-keyout', key, '-out', cert];
  // En Windows, openssl viene con Git pero no siempre está en el PATH.
  const candidates = ['openssl', 'C:/Program Files/Git/usr/bin/openssl.exe', 'C:/Program Files/Git/mingw64/bin/openssl.exe'];
  for (const command of candidates) {
    try {
      execFileSync(command, args, { stdio: 'pipe' });
      return read();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  throw new Error('No se encontró openssl. Instala Git para Windows y vuelve a intentarlo.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--http')) {
    createHttp(handle).listen(8080, 'localhost', () => console.log('Listo: http://localhost:8080'));
  } else {
    const addresses = localAddresses();
    createHttps(certificate(addresses), handle).listen(8443, () => {
      console.log('Abre en el teléfono, conectado a la misma red wifi:');
      for (const a of addresses) console.log(`  https://${a}:8443`);
      console.log('El navegador avisará que el certificado es propio; acéptalo para continuar.');
    });
  }
}
