# <img src="docs/logo/laprende-violeta.svg" alt="Laprende" height="64">

Simulador de laparoscopía.

Práctica de laparoscopía en realidad aumentada con un teléfono, tu propia caja de entrenamiento y tus pinzas. No necesita lentes ni equipo especial.

**[Abrir la app](https://jules1789.github.io/laprende/)** · [Ver la demostración](https://jules1789.github.io/laprende/?demo=1) · [Imprimir la hoja](https://jules1789.github.io/laprende/hoja.html)

> **Prototipo.** El nivel 1 de Conoce tus pinzas ya se jugó en un teléfono con una caja y pinzas reales. Lo demás solo se ha probado con pinzas y aros simulados. Es una herramienta de práctica: no certifica competencia quirúrgica.

## Cómo funciona

1. Elige el tamaño de la hoja según tu caja (de 10 a 20 cm entre cruces), imprímela, recórtala y ponla en el piso.
2. Fija el teléfono en horizontal sobre la caja, con las cuatro cruces a la vista y luz pareja. Puedes encender el flash desde la app.
3. Marca las cruces y escanea tus pinzas: primero la caja vacía, luego cada pinza. Sirven de cualquier marca, sin cintas.
4. Haz la prueba de seguimiento y elige un ejercicio. Son diez, con 10 niveles cada vez más difíciles.

   Sin material:

   - **Conoce tus pinzas:** lleva cada pinza al blanco que le toca.
   - **Sigue el camino:** recorre los caminos con la punta, sin salirte.
   - **Sostén y trabaja:** una pinza sostiene mientras la otra toca los blancos.
   - **Dos a la vez:** pon las dos puntas en su círculo al mismo tiempo.
   - **No lo pierdas:** sigue con la punta un círculo que se mueve.
   - **Empuja la pelota:** llévala con la punta por un laberinto, sin que caiga en un hoyo.
   - **La camilla:** lleva una barra entre las dos pinzas, nivelada, hasta su silueta.
   - **Aparta y trabaja:** una pinza jala el tejido y la otra toca lo que quedó descubierto. Luego cambian.
   - **Despega:** retira el tejido despacio, sin tocar el vaso.

   Con material:

   - **Transferencia:** pasa seis aros de una pinza a la otra, y de regreso. Necesitas seis aros o ligas gruesas de 1 a 2 cm, todos rojos o todos naranjas. La app dibuja los círculos sobre la imagen, así que sirve la misma hoja.
5. En **Minijuegos** hay Burbujas, Control de daños y Memoria, con 10 niveles cada uno, y un torneo por turnos de 2 a 4 jugadores.

La calidad vale 80 % y la velocidad 20 %. Las tres estrellas son solo para el 100 %.

## Instalarla en el teléfono

Toca **Instalar** en el inicio. Queda con su ícono, abre a pantalla completa y funciona sin internet. No pasa por ninguna tienda. Al abrirla con internet usa la versión más reciente; si se quedó abierta, avisa cuando hay una nueva y se cambia con **Actualizar ahora**. También puedes tocar **Buscar actualización** en el inicio. Los récords se conservan. También puede encender el flash, si el teléfono y el navegador lo permiten.

## Privacidad

El video se procesa en el teléfono: no se graba ni se envía. Los resultados se guardan solo en ese navegador.

## Desarrollo

Sin dependencias. Requiere Node 22 o posterior.

```
npm test                          # pruebas
node scripts/serve.mjs --http     # http://localhost:8080
npm start                         # https en la red local, para probar con el teléfono
```
