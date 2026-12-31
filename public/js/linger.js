/**
 * Cuánto dura algo sin interrupción. El primer cuadro solo empieza la cuenta: así, uno
 * que tardó mucho en llegar no basta para marcar una falla.
 */
export function createLinger(ms) {
  let total = null;
  return {
    /** Devuelve true mientras `on` lleve al menos `ms` seguidos. */
    update(on, step) {
      total = on ? (total === null ? 0 : total + step) : null;
      return total !== null && total >= ms;
    },
    progress: () => Math.min(1, (total ?? 0) / ms),
    reset() { total = null; },
  };
}
