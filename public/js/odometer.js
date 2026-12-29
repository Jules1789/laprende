const LEASH = 4;      // el temblor de la punta detectada cabe aquí
const JITTER = 1.5;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Mide recorrido sin contar el temblor de la imagen: un punto sigue a la punta como atado
 * con un hilo, y solo avanza cuando el hilo se tensa. Al leerlo se suma lo que falta.
 */
export function createOdometer() {
  let anchor = null, last = null, length = 0;
  return {
    /** Vuelve a cero desde aquí. */
    restart(p) { anchor = last = p; length = 0; },
    /** Reapareció en otro lado: lo que no se vio no se suma. */
    jump(p) {
      if (anchor) length = this.length();
      anchor = last = p;
    },
    add(p) {
      if (!anchor) return this.restart(p);
      last = p;
      const d = distance(anchor, p);
      if (d <= LEASH) return undefined;
      const k = (d - LEASH) / d;
      anchor = { x: anchor.x + (p.x - anchor.x) * k, y: anchor.y + (p.y - anchor.y) * k };
      length += d - LEASH;
      return undefined;
    },
    length() {
      const rest = anchor ? distance(anchor, last) : 0;
      return length + (rest >= JITTER ? rest : 0);
    },
  };
}
