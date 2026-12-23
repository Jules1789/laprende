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
