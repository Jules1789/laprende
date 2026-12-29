/** Llena la pantalla y la fija en horizontal. Si el navegador no puede, la app sigue igual. */
export function createFullscreen(document, screen) {
  const root = document.documentElement;
  const isFull = () => Boolean(document.fullscreenElement
    || document.defaultView?.matchMedia('(display-mode: fullscreen)').matches); // ya instalada
  return {
    /** Conviene mostrar el botón: se puede y todavía no se hace. */
    offered: () => Boolean(root.requestFullscreen) && !isFull(),
    /** Debe llamarse al tocar algo: los navegadores no lo permiten en otro momento. */
    async enter() {
      try { if (root.requestFullscreen && !isFull()) await root.requestFullscreen({ navigationUI: 'hide' }); } catch { /* sigue en la página */ }
      try { await screen.orientation?.lock?.('landscape'); } catch { /* se gira a mano */ }
    },
    async exit() {
      try { screen.orientation?.unlock?.(); } catch { /* no estaba fija */ }
      try { if (document.fullscreenElement) await document.exitFullscreen(); } catch { /* ya salió */ }
    },
  };
}
