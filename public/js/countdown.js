const COUNTDOWN_MS = 5000;

/** Tiempo para retomar las pinzas después de tocar la pantalla. */
export function createCountdown() {
  let startedAt = null;
  return {
    /** Segundos que faltan; 0 al terminar. */
    update(t) {
      startedAt ??= t;
      return Math.max(0, Math.ceil((COUNTDOWN_MS - (t - startedAt)) / 1000));
    },
  };
}
