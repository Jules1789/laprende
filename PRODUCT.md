# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Médicos residentes de cirugía e internos de pregrado que están aprendiendo laparoscopía. Practican de dos formas:

- **Solos:** la app tiene que enseñar y corregir sin nadie al lado.
- **En sesiones guiadas:** un médico supervisa y revisa su avance.

## Product Purpose

Practicar laparoscopía como un videojuego, con el teléfono y la caja de entrenamiento que cada quien ya tiene, sin comprar un simulador caro.

Funciona si, tras unas semanas de práctica, quien lo usa:

- conoce las pinzas y maneja todo el sistema;
- coordina mejor las dos manos;
- controla la profundidad;
- se mueve sin trabarse;
- identifica mejor las estructuras.

## Positioning

El teléfono hace de laparoscopio sobre una caja real: se practica con pinzas y objetos reales, con tacto, y la app pone encima el juego, la guía y la calificación. No requiere lentes de realidad virtual ni equipo especial.

## Operating Context

- Caja de entrenamiento con luz, teléfono fijo encima y en horizontal, hoja impresa en el piso de la caja.
- Las pinzas de cada quien, sin cintas ni marcas: la app las aprende con un escaneo corto.
- Durante el ejercicio las dos manos están ocupadas con las pinzas. Para tocar la pantalla hay que soltar una.
- La imagen del teléfono se puede pasar a una tele o monitor.

## Capabilities and Constraints

Ya funciona:

- calibración, escaneo de pinzas, prueba de seguimiento y nivel 1 de "Conoce tus pinzas", jugado en un teléfono con caja y pinzas reales;
- diez ejercicios de 10 niveles, cada vez más difíciles, en dos grupos. Sin material: Conoce tus pinzas, Sigue el camino, Sostén y trabaja, Dos a la vez, No lo pierdas, Empuja la pelota, La camilla, Aparta y trabaja y Despega. Con material: Transferencia, con seis aros de color; salvo lo anterior, probados solo con pinzas y aros simulados;
- minijuegos Burbujas, Control de daños y Memoria, de 10 niveles, con récord propio y torneo de 2 a 4 jugadores por turnos;
- porcentaje, estrellas, desglose y récord guardado en el teléfono;
- historial de intentos en el teléfono, comparación de los últimos con los anteriores y resumen para compartir;
- resultado con mapa del recorrido, un solo consejo por intento y sonidos que se pueden silenciar.

Reglas confirmadas:

- La calidad vale 80 % y la velocidad 20 %.
- Estrellas: 1 desde 50 %, 2 desde 70 %, 3 solo con 100 %. Incompleto no recibe estrellas.
- Un rodeo claro siempre baja la calidad, aunque el resto del recorrido haya sido directo.
- Tono de entrenador, con sonido y estrellas que caen una por una (elegido el 2026-12-22).
- Verde y azul significan pinza izquierda y derecha; la interfaz no los usa para nada más.
- Los niveles no se bloquean: la app propone el siguiente, pero se puede elegir cualquiera.
- Cada error quita 8 puntos del resultado; en Conoce tus pinzas, 4.8.
- El temblor de la imagen no cuenta como recorrido: un intento perfecto debe poder llegar a 100 %.
- Los minijuegos dan puntos, no estrellas; un nivel se supera al llegar a su meta. No cambian el récord de los niveles.

Límites:

- Lo virtual no se siente; el tacto viene de los objetos reales.
- Con una sola cámara la profundidad es aproximada.
- El video se procesa en el teléfono; no se graba ni se envía.
- La cámara exige una dirección https.
- No certifica competencia quirúrgica.

Distribución: gratis y abierto, desde un enlace.

Por decidir:

- si el resumen que comparte cada persona le basta al médico supervisor, ya que no hay cuentas;
- las metas de tiempo y de puntos de todos los niveles, provisionales hasta tener resultados reales;
- los lentes Meta, posible segunda etapa.

## Brand Commitments

- Se llama **Laprende** (lap + aprende; elegido el 2026-12-22), con la descripción "Simulador de laparoscopía". Falta revisar la marca en el IMPI.
- Logotipo: la caja con dos pinzas que forman la L. Archivos y reglas en `docs/logo/LEEME.md`.
- No se anuncia como inteligencia artificial: compara la imagen con la caja vacía y califica con reglas fijas.
- Idioma: español.

## Evidence on Hand

- Prototipo y demostración con pinzas simuladas (`public/`, `?demo=1`).
- Diseño aprobado: `docs/superpowers/specs/2026-12-22-simulador-laparoscopia-design.md`.
- Guía para la prueba real: `docs/prueba-en-caja.md`.

No hay todavía pruebas en una caja real, resultados de aprendizaje, usuarios, testimonios ni avales. No deben inventarse ni insinuarse.

## Product Principles

1. **Hacerlo bien vale más que hacerlo rápido.** La calificación y los mensajes nunca premian la prisa.
2. **La calificación tiene que ser justa.** Una falla de la cámara no debe subir ni bajar el resultado; si la medición no es confiable, el intento no cuenta.
3. **Con lo que ya tienen.** Ninguna función básica debe exigir equipo nuevo.
4. **Se entiende sin instructor.** Cada error dice qué pasó y qué hacer.
5. **Honesto sobre sus límites.** Es práctica, no certificación.

## Accessibility & Inclusion

- La mano nunca se indica solo por color: siempre lleva también la letra I o D.
- Sin otro requisito establecido.
