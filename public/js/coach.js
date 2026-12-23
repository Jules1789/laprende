const NAMES = { left: 'izquierda', right: 'derecha' };

/** Una sola indicación: la que corresponde a lo más débil del intento. */
export function coach({ percent, speed, parts }, detour) {
  if (percent === 100) {
    return { weak: null, showDetour: false, text: 'Ejercicio perfecto. Repítelo para que no sea casualidad.' };
  }
  const options = [
    ['errors', parts.errors, 'Fíjate en la letra del blanco antes de mover la pinza.'],
    ['economy', parts.economy, 'Tus pinzas recorrieron de más. Busca el camino más directo a cada blanco.'],
    ['pauses', parts.pauses, 'Te detuviste a medio camino. Decide a dónde vas y muévete sin parar.'],
    ['speed', speed, 'Tu técnica va bien. Ahora gana fluidez, sin perder precisión.'],
  ];
  const [weak, , general] = options.reduce((a, b) => (b[1] < a[1] ? b : a));
  const showDetour = weak === 'economy' && Boolean(detour);
  const text = showDetour
    ? `Tu pinza ${NAMES[detour.hand]} dio un rodeo hacia el blanco ${detour.number}. La próxima vez, ve directo.`
    : general;
  return { weak, showDetour, text };
}

export const nextGoal = (stars) => [
  '1 estrella desde 50 %', '2 estrellas desde 70 %', '3 estrellas con 100 %', '',
][stars];
