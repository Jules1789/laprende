# Más niveles y dificultad creciente

Fecha: 2026-12-29. El usuario pidió "muchísimos más niveles" y "ve aumentando la dificultad de cada cosa" **[usuario]**. Lo demás lo decidió Claude y está por revisarse.

## Qué cambia

- **Seis ejercicios de 10 niveles: 60 niveles.** Los cuatro niveles anteriores son ahora el nivel 1 de su ejercicio, con las mismas reglas, récord e historial.
- **Tres minijuegos de 10 niveles: 30 más.** El récord anterior queda en el nivel 1.
- **Nada se bloquea.** La app propone el primer nivel sin estrellas, pero se puede elegir cualquiera.
- Transferencia va al final, porque es la única que necesita aros.

| Ejercicio | Qué se hace | Qué se complica del nivel 1 al 10 |
|---|---|---|
| Conoce tus pinzas | Tocar el blanco con la pinza de su letra | De 10 a 20 blancos, más chicos, más tiempo quieto; desde el 4 la mano ya no se alterna |
| Sigue el camino | Recorrer sin salirse | De 4 a 6 caminos, más angostos; ochos, escaleras, espirales y estrellas |
| Sostén y trabaja | Una sostiene y la otra toca | De 12 a 30 blancos; círculo de sostén y blancos más chicos |
| Dos a la vez (nuevo) | Las dos puntas en su círculo al mismo tiempo | De 8 a 16 pares, círculos más chicos, más tiempo quieto; desde el 4 ya no son simétricos |
| No lo pierdas (nuevo) | Seguir con la punta un círculo que se mueve | Más rápido y más chico; desde el 7 hay recorridos con las dos pinzas |
| Transferencia | Pasar aros de una pinza a otra | Círculos más chicos y meta más corta; desde el 6, dos vueltas (24 pases) |

**Error en Dos a la vez:** una pinza que ya estaba colocada se sale antes de completar. **Error en No lo pierdas:** la punta queda fuera del círculo más de 0.25 s; el círculo espera a que regrese. No ver una pinza nunca es error.

**Torneo:** se elige Fácil, Media o Difícil, y cada minijuego sube un nivel respecto al anterior.

## Límite de la dificultad

En el video real del usuario, con la pinza casi quieta, el temblor de la punta detectada es de unos 2.5 mm en 95 % de los cuadros, con saltos de unos 6 en 1 %. Por eso el blanco más chico mide 7 de radio y el camino más angosto 6.5 a cada lado, y salirse menos de 0.1 s no reinicia la permanencia. Las pruebas juegan los 60 niveles con ese temblor.

## Recorrido y temblor

Al jugar los niveles con ese temblor, un intento perfecto de Conoce tus pinzas sacaba 85 % o menos: el temblor se sumaba como recorrido y las 3 estrellas eran casi inalcanzables. En el video real sumaba de 11 a 14 píxeles por segundo con la pinza casi quieta. Ahora el recorrido se mide con una holgura de 4 (`odometer.js`). Los récords anteriores se conservan, pero los intentos nuevos pueden salir más altos sin haber mejorado.

## Por comprobar en la caja

Tiempos meta, si el nivel 10 es alcanzable y si algún nivel marca errores por la cámara.
