import { shortDate } from './history.js';

const UPDATED = 'lap.updated';

/** La versión publicada si es distinta a la que está abierta; null si es la misma. */
export async function newerVersion(fetch, current) {
  const response = await fetch(`js/version.js?${Date.now()}`, { cache: 'no-store' });
  const version = response.ok && (await response.text()).match(/VERSION = '([^']+)'/)?.[1];
  if (!version) throw new Error('no se pudo leer la versión');
  return version === current ? null : version;
}

/** Renueva todo lo guardado en el teléfono, o nada: si algo falla, lo anterior queda completo. */
export async function downloadAll(caches, fetch, version) {
  const cache = await caches.open('laprende');
  const files = await Promise.all((await cache.keys()).map(async (request) => {
    const response = await fetch(`${request.url}?v=${encodeURIComponent(version)}`, { cache: 'no-store' });
    if (!response.ok && response.status !== 404) throw new Error('descarga incompleta');
    return { request, response };
  }));
  for (const { request, response } of files) {
    if (response.ok) await cache.put(request.url, response);
    else await cache.delete(request); // esa versión ya no lo usa
  }
}

export function versionLabel(version) {
  const at = new Date(version);
  if (Number.isNaN(at.getTime())) return 'Versión de prueba';
  return `Versión del ${shortDate(at, true)}, ${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/** Botón para actualizar. `check` solo avisa: reiniciar la app siempre lo decide la persona. */
export function setupUpdate(button, note, { current, atHome, reload, fetch, caches, memory }) {
  function offer(available, text = '') {
    button.disabled = false;
    button.textContent = available ? 'Actualizar ahora' : 'Buscar actualización';
    button.classList.toggle('primary', available);
    note.textContent = text;
  }

  async function update() {
    button.disabled = true;
    note.textContent = 'Buscando…';
    try {
      const version = await newerVersion(fetch, current);
      if (!version) return offer(false, 'Ya tienes la versión más reciente.');
      note.textContent = 'Descargando la versión nueva…';
      if (caches) await downloadAll(caches, fetch, version);
      if (!atHome()) return offer(true); // ya está practicando: no se le interrumpe
      memory?.setItem(UPDATED, version);
      return reload();
    } catch {
      return offer(false, 'No se pudo actualizar. Revisa tu internet e inténtalo otra vez.');
    }
  }

  offer(false);
  if (memory?.getItem(UPDATED) === current) note.textContent = 'Listo, Laprende se actualizó.';
  memory?.removeItem(UPDATED);
  button.addEventListener('click', update);
  return {
    async check() {
      if (button.disabled) return;
      try {
        if (await newerVersion(fetch, current) && !button.disabled) offer(true, 'Hay una versión nueva. Tus récords se conservan.');
      } catch { /* sin internet se sigue con la guardada */ }
    },
  };
}
