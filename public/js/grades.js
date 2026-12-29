/** Niveles que tiene cada ejercicio y cada minijuego. */
export const GRADES = 10;
export const EVERY_GRADE = Array.from({ length: GRADES }, (_, i) => i + 1);

/** Del primer valor (nivel 1) al último (nivel 10), en pasos parejos. */
export const ramp = (from, to, grade, unit = 1) => Math.round((from + ((to - from) * (grade - 1)) / (GRADES - 1)) / unit) * unit;
