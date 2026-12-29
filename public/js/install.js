export const installHelp = (userAgent) => (/iPhone|iPad|iPod/.test(userAgent)
  ? 'En Safari, toca Compartir y luego «Agregar a inicio».'
  : 'En Chrome, abre el menú ⋮ y toca «Instalar aplicación» o «Agregar a la pantalla principal».');

/** Botón para instalar: usa el aviso del navegador si existe; si no, explica cómo hacerlo. */
export function setupInstall(button, help) {
  let offer = null;
  const installed = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
  button.hidden = installed();
  addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer = event;
  });
  addEventListener('appinstalled', () => {
    button.hidden = true;
    help.textContent = 'Listo. Abre Laprende desde el ícono en tu teléfono.';
  });
  button.addEventListener('click', async () => {
    if (!offer) { help.textContent = installHelp(navigator.userAgent); return; }
    const event = offer;
    offer = null; // cada aviso sirve una sola vez
    await event.prompt();
  });
  navigator.serviceWorker?.register('sw.js').catch(() => {}); // sin él solo falta el uso sin internet
}
