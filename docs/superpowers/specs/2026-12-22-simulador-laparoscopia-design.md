# Simulador de laparoscopía con teléfono: diseño

Fecha: 2026-12-22. Estado: enfoque y diseño aprobados en conversación.
Las decisiones marcadas **[propuesta]** las tomó Claude y se pueden corregir.

## Intención

Que residentes de cirugía e internos de pregrado practiquen laparoscopía como un videojuego, con el teléfono que ya tienen y su propia caja de entrenamiento, sin comprar un simulador caro.

Tras unas semanas de práctica deberían:

- conocer las pinzas y usar todo el sistema;
- coordinar mejor las dos manos;
- manejar la profundidad;
- moverse sin trabarse;
- identificar mejor las estructuras.

## Objetivos

1. Página web que se abre en el teléfono sin instalar nada. También se puede instalar desde el navegador (2026-12-29): abre a pantalla completa y funciona sin internet. La cámara trasera hace de laparoscopio y la imagen se puede pasar a una tele o monitor.
2. Primeros ejercicios: conocer las pinzas y transferencia de objetos.
3. Resultado por velocidad y calidad, con porcentaje y de 1 a 3 estrellas.
4. Niveles, récords y progreso.

## Fuera de alcance por ahora

- Lentes Meta (segunda etapa).
- Tejido virtual con sensación de resistencia: no es posible sin equipo especial.
- Cuentas, servidor, tabla de posiciones entre usuarios.
- Certificar competencia quirúrgica.

## Qué lo haría fracasar

- Que la imagen se retrase o el seguimiento se pierda tanto que estorbe la práctica.
- Que premie la rapidez descuidada sobre la calidad.
- Que montarlo sea tan laborioso que nadie lo use.

## Enfoques considerados

| Enfoque | Ventaja | Desventaja |
|---|---|---|
| **Teléfono sobre la caja (elegido)** | Equipo que ya tienen; pinzas y objetos reales, con tacto | Profundidad aproximada con una sola cámara |
| Lentes Meta | Mayor inmersión | Hay que comprarlos; difícil seguir pinzas dentro de la caja |

El usuario eligió el teléfono por costo y disponibilidad.

## Montaje [propuesta]

- Teléfono fijo sobre la caja, con luz dentro.
- Hoja impresa en el piso de la caja, con marcas en las esquinas para calibrar la escala y con dos zonas: izquierda y derecha.
- Pinzas sin cintas ni marcas (cambio del 2026-12-29, pedido por el usuario: las cintas no se consiguen, no pegan y estorban al abrir la pinza).
- Objetos de un tercer color para transferir.
- Escaneo antes de practicar: caja vacía, pinza izquierda sola y pinza derecha sola.

### Tamaño de la hoja

Se elige al imprimir, de 10 a 20 cm entre las cruces 1 y 2; la inicial es de 14 cm (cambio del 2026-12-29, pedido por el usuario: la de 20 no cabía bien y los endotrainers varían). Toda la hoja se escala junta, así que la app no pregunta el tamaño. Los blancos y las medidas en mm de este documento corresponden a la hoja de 20 cm y se reducen en proporción.

### Flash y pantalla completa

Al abrir la cámara la app pide pantalla completa y se fija en horizontal. El flash se enciende antes de escanear: al cambiar la luz, el escaneo empieza de nuevo. Si el navegador no permite alguna de las dos cosas, la app sigue funcionando.

### Reconocimiento sin marcas

La app aprende la caja vacía y busca tubos rectos que crucen la orilla de la hoja (a 8 mm por fuera de las cruces). Distingue las manos por la inclinación y el lugar de entrada, así que las pinzas pueden ser iguales. No supone un punto de giro fijo: en el video del usuario las pinzas también se desplazan de lado. El fondo se adapta poco a poco y las cruces se siguen solas, porque la hoja se corrió hasta 5 px en dos minutos y medio.

Límites: necesita que se vea papel blanco alrededor de las cruces, luz sin sombras fuertes y pinzas que entren por abajo o por los lados con distinta inclinación. No sabe si la pinza está abierta o girada.

## Ejercicios

**Nivel 1, Conoce tus pinzas [propuesta].** Tocar con la pinza indicada blancos dibujados sobre la hoja. Enseña el movimiento invertido y qué mano es cuál.

**Nivel 2, Transferencia.** Tomar cada objeto real con una pinza, pasarlo en el aire a la otra y dejarlo en la zona contraria; luego de regreso. Al ser objetos reales, la profundidad se practica de verdad. Reglas aprobadas: `2026-12-22-nivel-2-transferencia-design.md`.

**Después:** trayectorias, coordinación bimanual, identificación de estructuras, corte y sutura.

## Calificación

Porcentaje = 20 % velocidad + 80 % calidad. Decisión del usuario: hoy importa más operar bien que operar rápido, sobre todo en colecistectomías.

- **Velocidad:** tiempo contra una meta por nivel.
- **Calidad:** recorrido de las puntas (economía de movimiento), errores (objeto caído, pinza equivocada) y pausas largas (trabarse).
- **Estrellas:** 1 desde 50 %, 2 desde 70 %, 3 solo con 100 % (decisión del usuario). El porcentaje se redondea hacia abajo, para que 100 % sea perfecto. Un ejercicio incompleto no recibe estrellas.

Las metas son provisionales: se ajustan con tiempos reales de residentes e internos. La app muestra el desglose para que se sepa qué mejorar. El recorrido se mide en el plano de la hoja, así que es una aproximación.

Antes de cada intento hay 5 segundos para retomar las pinzas. Si la pinza a la que le toca se ve en menos de 80 % de los cuadros, el intento no cuenta.

Economía de movimiento: hasta 1.5 veces la línea recta vale 100 %. Un rodeo claro (más de 1.5 veces y al menos 30 mm de sobra en un tramo) siempre descuenta, aunque los demás tramos hayan sido directos.

El resultado muestra el mapa del recorrido y un solo consejo, el de lo más débil. Si fue un rodeo, lo encierra en el mapa. El recorrido no se guarda: se borra al empezar otro intento o cerrar la app.

Los récords se guardan en el propio teléfono.

## Privacidad

El video se procesa en el teléfono; no se graba ni se envía.

## Primera entrega: prototipo

Solo calibración, seguimiento de ambas pinzas y Nivel 1 con calificación. Confirma el mayor riesgo, el seguimiento, antes de construir la transferencia.

Se continúa si, en una caja real con un teléfono común:

- el seguimiento corre al menos a 25 cuadros por segundo;
- cada pinza visible se detecta en al menos 95 % de los cuadros;
- quien practica no percibe un retraso que le estorbe.

Si no se cumple, primero se ajustan luz y marcas; si aun así falla, se replantea el método de seguimiento.

## A criterio de quien construye

Estructura del código, librerías, aspecto visual y método de detección, siempre que se cumplan los criterios anteriores. La cámara del teléfono exige una dirección segura (https); el plan debe resolver cómo probarlo.
