const key = (level) => `lap.record.${level}`;

export function loadRecord(storage, level) {
  try {
    const { percent, stars } = JSON.parse(storage.getItem(key(level)));
    return Number.isFinite(percent) && Number.isFinite(stars) ? { percent, stars } : null;
  } catch {
    return null;
  }
}

/** Guarda solo si mejora. Devuelve true si es récord y quedó guardado. */
export function saveRecord(storage, level, { percent, stars }) {
  const previous = loadRecord(storage, level);
  if (previous && previous.percent >= percent) return false;
  try {
    storage.setItem(key(level), JSON.stringify({ percent, stars }));
    return true;
  } catch {
    return false;
  }
}

export function clearRecord(storage, level) {
  try { storage.removeItem(key(level)); } catch { /* sin almacenamiento no hay nada que borrar */ }
}

/** Récord de un minijuego, aparte del de los niveles. */
export function loadPoints(storage, game) {
  try {
    const saved = storage.getItem(`lap.points.${game}`), points = Number(saved);
    return saved !== null && Number.isFinite(points) ? points : null;
  } catch {
    return null;
  }
}

/** Guarda solo si mejora; 0 puntos no es un récord. */
export function savePoints(storage, game, points) {
  if (points <= (loadPoints(storage, game) ?? 0)) return false;
  try {
    storage.setItem(`lap.points.${game}`, String(points));
    return true;
  } catch {
    return false;
  }
}
