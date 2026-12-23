# <img src="docs/logo/laprende-violeta.svg" alt="Laprende" height="64">

Simulador de laparoscopía.

Práctica de laparoscopía en realidad aumentada con un teléfono, tu propia caja de entrenamiento y tus pinzas. No necesita lentes ni equipo especial.

**[Abrir la app](https://jules1789.github.io/laprende/)** · [Ver la demostración](https://jules1789.github.io/laprende/?demo=1) · [Imprimir la hoja](https://jules1789.github.io/laprende/hoja.html)

> **Prototipo.** Solo se ha probado con cámara y pinzas simuladas; falta la prueba en una caja real. Es una herramienta de práctica: no certifica competencia quirúrgica.

## Cómo funciona

1. Imprime la hoja al 100 % y ponla en el piso de la caja.
2. Pon cinta mate en la punta de cada pinza: verde en la izquierda y azul en la derecha.
3. Fija el teléfono en horizontal sobre la caja, con las cuatro cruces a la vista.
4. Calibra, haz la prueba de seguimiento y juega el Nivel 1.

La calidad vale 80 % y la velocidad 20 %. Las tres estrellas son solo para el 100 %.

## Privacidad

El video se procesa en el teléfono: no se graba ni se envía. Los resultados se guardan solo en ese navegador.

## Desarrollo

Sin dependencias. Requiere Node 22 o posterior.

```
npm test                          # pruebas
node scripts/serve.mjs --http     # http://localhost:8080
npm start                         # https en la red local, para probar con el teléfono
```
