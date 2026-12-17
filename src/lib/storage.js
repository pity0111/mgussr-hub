/**
 * Tiny localStorage wrapper for the numbers worth keeping between visits.
 *
 * There is no backend, so the only place a player's tally can outlive a reload
 * is the browser. Every call is wrapped because storage can be unavailable or
 * full (private mode, cookies off, quota) — a quiz must never crash over a stat
 * it cannot save, so a failed write is silently dropped.
 */
const PREFIX = 'dota-guesser:';

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: keep playing, just without persistence */
  }
}

/** A stored array, or an empty one if it is missing or the wrong shape. */
export function loadList(key) {
  const value = load(key, []);
  return Array.isArray(value) ? value : [];
}

export function wipe(key) {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* nothing to do */
  }
}
