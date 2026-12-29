# <img src="docs/logo/laprende-violeta.svg" alt="Laprende" height="64">

Simulador de laparoscopía.

Práctica de laparoscopía en realidad aumentada con un teléfono, tu propia caja de entrenamiento y tus pinzas. No necesita lentes ni equipo especial.

**[Abrir la app](https://jules1789.github.io/laprende/)** · [Ver la demostración](https://jules1789.github.io/laprende/?demo=1) · [Imprimir la hoja](https://jules1789.github.io/laprende/hoja.html)

> **Prototipo.** El reconocimiento de pinzas se midió con un video de una caja real; falta probar la app completa en un teléfono. Es una herramienta de práctica: no certifica competencia quirúrgica.

## Cómo funciona

1. Elige el tamaño de la hoja según tu caja (de 10 a 20 cm entre cruces), imprímela, recórtala y ponla en el piso.
2. Fija el teléfono en horizontal sobre la caja, con las cuatro cruces a la vista y luz pareja. Puedes encender el flash desde la app.
3. Marca las cruces y escanea tus pinzas: primero la caja vacía, luego cada pinza. Sirven de cualquier marca, sin cintas.
4. Haz la prueba de seguimiento y juega el Nivel 1.

La calidad vale 80 % y la velocidad 20 %. Las tres estrellas son solo para el 100 %.

## Instalarla en el teléfono

Toca **Instalar** en el inicio. Queda con su ícono, abre a pantalla completa y funciona sin internet. No pasa por ninguna tienda y se actualiza sola al abrirla con internet. También puede encender el flash, si el teléfono y el navegador lo permiten.

## Privacidad

El video se procesa en el teléfono: no se graba ni se envía. Los resultados se guardan solo en ese navegador.

## Desarrollo

Sin dependencias. Requiere Node 22 o posterior.

```
npm test                          # pruebas
node scripts/serve.mjs --http     # http://localhost:8080
npm start                         # https en la red local, para probar con el teléfono
```
