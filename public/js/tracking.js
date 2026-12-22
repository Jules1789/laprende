const LOSS_NOTICE_MS = 500;
export const MIN_FPS = 25;
export const MIN_DETECTION = 0.95;
/** En 10 s, menos que esto es temblor o una pinza apoyada, no una prueba. */
const MIN_TEST_PATH_MM = 100;
const HANDS = ['left', 'right'];

/** Dice qué pinzas llevan demasiado tiempo sin verse. */
export function createLossWatch() {
  const lastSeen = { left: null, right: null };
  return {
    update(hands, t) {
      for (const k of HANDS) if (hands[k] || lastSeen[k] === null) lastSeen[k] = t;
      return {
        left: t - lastSeen.left >= LOSS_NOTICE_MS,
        right: t - lastSeen.right >= LOSS_NOTICE_MS,
      };
    },
  };
}

/** Separa las causas para aconsejar solo sobre lo que falló. */
export function judgeTest({ fps, visibleRatio, pathMm }) {
  const slow = fps < MIN_FPS;
  const lost = HANDS.filter((k) => visibleRatio[k] < MIN_DETECTION);
  const still = HANDS.filter((k) => !lost.includes(k) && pathMm[k] < MIN_TEST_PATH_MM);
  return { ok: !slow && !lost.length && !still.length, slow, lost, still };
}
