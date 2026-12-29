const MAX_STEP = 200;

/** Reloj de un ejercicio: no avanza en pausa ni antes del primer cuadro. */
export function createClock() {
  let startedAt = null, last = 0, pausedAt = null, pausedMs = 0;
  return {
    /** Milisegundos desde el cuadro anterior, o null si está en pausa. */
    tick(t) {
      if (pausedAt !== null) return null;
      startedAt ??= t;
      const step = last ? Math.min(MAX_STEP, t - last) : 0;
      last = t;
      return step;
    },
    pause(t) { pausedAt ??= t; },
    resume(t) {
      if (pausedAt === null) return;
      if (startedAt !== null) { pausedMs += t - pausedAt; last = t; }
      pausedAt = null;
    },
    elapsed: () => (startedAt === null ? 0 : Math.max(0, last - startedAt - pausedMs)),
  };
}
