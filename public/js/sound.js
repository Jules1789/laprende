const KEY = 'lap.sound';
// [frecuencia en Hz, inicio en s, duración en s]
const CUES = {
  tick: [[440, 0, 0.07]],
  go: [[880, 0, 0.22]],
  hit: [[784, 0, 0.1], [1175, 0.07, 0.16]],
  wrong: [[196, 0, 0.28]],
  lost: [[392, 0, 0.12], [294, 0.14, 0.2]],
  // Una nota por cada luz de Memoria
  ...Object.fromEntries([392, 440, 523, 587, 659, 784].map((f, i) => [`pad${i}`, [[f, 0, 0.3]]])),
};

/** Las notas caen junto con cada estrella (ver los retrasos en styles.css). */
export const starNotes = (stars) => [
  ...[523, 659, 784].slice(0, stars).map((f, i) => [f, 0.25 + i * 0.35, 0.5]),
  ...(stars === 3 ? [[1047, 1.35, 0.8]] : []),
];

/** Avisos sonoros: durante el ejercicio los ojos están en el blanco. */
export function createSound(storage) {
  let on = true, audio = null;
  try { on = storage?.getItem(KEY) !== 'off'; } catch { /* sin almacenamiento */ }

  function notes(list) {
    if (!on || audio?.state !== 'running') return;
    for (const [frequency, start, length] of list) {
      const tone = audio.createOscillator(), volume = audio.createGain();
      const t = audio.currentTime + start;
      tone.type = 'triangle';
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0, t);
      volume.gain.linearRampToValueAtTime(0.2, t + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.001, t + length);
      tone.connect(volume).connect(audio.destination);
      tone.start(t);
      tone.stop(t + length + 0.05);
    }
  }

  return {
    enabled: () => on,
    /** Los navegadores solo permiten audio después de un toque. */
    unlock() {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!on || !Context) return;
      audio ??= new Context();
      if (audio.state !== 'running') audio.resume().catch(() => {});
    },
    play: (name) => notes(CUES[name]),
    stars: (count) => notes(starNotes(count)),
    toggle() {
      on = !on;
      try { storage?.setItem(KEY, on ? 'on' : 'off'); } catch { /* solo dura esta visita */ }
    },
  };
}
