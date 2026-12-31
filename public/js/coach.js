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
  3: {
    errors: 'Te saliste del camino. Baja la velocidad antes de cada curva.',
    economy: 'La punta recorrió de más dentro del camino. Apoya bien las manos y busca un trazo parejo.',
    pauses: 'Te detuviste a medio camino. Mira un poco adelante de la punta y avanza sin parar.',
  },
  4: {
    errors: 'La pinza que sostiene se salió. Fíjala primero y luego mueve la otra.',
    economy: 'La pinza que trabaja recorrió de más. Busca el camino más directo a cada blanco.',
    pauses: 'Te detuviste entre blancos. Ubica el siguiente y muévete sin parar.',
    detour: ({ hand, number }) => `Tu pinza ${NAMES[hand]} dio un rodeo hacia el blanco ${number}. La próxima vez, ve directo.`,
  },
  5: {
    errors: 'Una pinza se salió antes de que llegara la otra. Colócala, déjala quieta y mira a la que falta.',
    economy: 'Tus pinzas recorrieron de más. Muévelas al mismo tiempo y directo a su círculo.',
    pauses: 'Te detuviste entre pares. Ubica los dos círculos y mueve las dos pinzas a la vez.',
    detour: ({ hand, number }) => `Tu pinza ${NAMES[hand]} dio un rodeo hacia el par ${number}. La próxima vez, ve directo.`,
  },
  6: {
    errors: 'El círculo se te escapó. Mira la línea que va adelante para anticiparte.',
    economy: 'La punta fue y vino dentro del círculo. Síguelo con un movimiento parejo.',
    pauses: 'Te detuviste a medio recorrido. Acompaña al círculo sin parar.',
  },
  7: {
    errors: 'La pelota cayó en un hoyo. Frena antes de cada vuelta y empuja con toques cortos.',
    economy: 'Tus pinzas recorrieron de más. Rodea la pelota de cerca y usa la pinza que ya esté de ese lado.',
    pauses: 'Te detuviste a medio laberinto. Decide de qué lado empujar mientras te acercas.',
  },
  8: {
    errors: 'Se te cayó la carga o se soltó la barra. Mueve las dos manos a la misma velocidad.',
    economy: 'Tus pinzas recorrieron de más. Lleva la barra directo a la silueta.',
    pauses: 'Te detuviste a medio viaje. Mira la silueta, no las puntas, y avanza parejo.',
  },
  9: {
    errors: 'Perdiste la tensión del tejido. Fija primero la pinza que aparta y luego mueve la otra.',
    economy: 'Tus pinzas recorrieron de más. Jala en línea recta y ve directo a cada blanco.',
    pauses: 'Te detuviste entre blancos. Ubica el siguiente sin descuidar la tensión.',
    detour: ({ hand, number }) => `Tu pinza ${NAMES[hand]} dio un rodeo ${number ? `hacia el blanco ${number}` : 'al apartar el tejido'}. La próxima vez, ve directo.`,
  },
  10: {
    errors: 'Tocaste el vaso. Trabaja en paralelo a él, no hacia él.',
    economy: 'Tus pinzas recorrieron de más. Avanza en franjas y no regreses a donde ya está limpio.',
    pauses: 'Te detuviste a medio tejido. Avanza despacio, pero sin parar.',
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
  const showDetour = weak === 'economy' && Boolean(detour && tips.detour);
  return { weak, showDetour, text: showDetour ? tips.detour(detour) : general };
}

export const nextGoal = (stars) => [
  '1 estrella desde 50 %', '2 estrellas desde 70 %', '3 estrellas con 100 %', '',
][stars];
