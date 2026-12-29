const NAMES = { left: 'izquierda', right: 'derecha' };

const TIPS = {
  1: {
    errors: 'Fíjate en la letra del blanco antes de mover la pinza.',
    economy: 'Tus pinzas recorrieron de más. Busca el camino más directo a cada blanco.',
    pauses: 'Te detuviste a medio camino. Decide a dónde vas y muévete sin parar.',
    detour: ({ hand, number }) => `Tu pinza ${NAMES[hand]} dio un rodeo hacia el blanco ${number}. La próxima vez, ve directo.`,
  },
  2: {
    errors: 'No sueltes el aro hasta sentirlo firme en la otra pinza.',
    economy: 'Los aros recorrieron de más. Encuentra las dos pinzas al centro de la hoja.',
    pauses: 'Te detuviste a medio pase. Acerca la otra pinza mientras llevas el aro.',
    detour: ({ number }) => `El aro dio un rodeo en el pase ${number}. La próxima vez, llévalo directo.`,
  },
};

/** Una sola indicación: la que corresponde a lo más débil del intento. */
export function coach({ percent, speed, parts }, detour, level = 1) {
  const tips = TIPS[level];
  if (percent === 100) {
    return { weak: null, showDetour: false, text: 'Ejercicio perfecto. Repítelo para que no sea casualidad.' };
  }
  const options = [
    ['errors', parts.errors, tips.errors],
    ['economy', parts.economy, tips.economy],
    ['pauses', parts.pauses, tips.pauses],
    ['speed', speed, 'Tu técnica va bien. Ahora gana fluidez, sin perder precisión.'],
  ];
  const [weak, , general] = options.reduce((a, b) => (b[1] < a[1] ? b : a));
  const showDetour = weak === 'economy' && Boolean(detour);
  return { weak, showDetour, text: showDetour ? tips.detour(detour) : general };
}

export const nextGoal = (stars) => [
  '1 estrella desde 50 %', '2 estrellas desde 70 %', '3 estrellas con 100 %', '',
][stars];
