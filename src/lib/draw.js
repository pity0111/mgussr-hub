/**
 * How a mode deals its answer.
 *
 * Pulled out of the store so the no-repeat rule can be tested directly: a
 * browser round-trip rebuilds Pinia from scratch, which would make any
 * "does it repeat?" test pass for the wrong reason.
 */

/** Draws remembered per mode, so consecutive rounds in one mode feel fresh. */
export const RECENT_MEMORY = 12;

/**
 * The build mode remembers much further.
 *
 * There a repeat means seeing the same six items twice, which is far more
 * noticeable than seeing the same hero twice — a player spots "that was the
 * Blink/Radiance/BKB Axe build" immediately. Each hero has six candidate
 * builds, so 40 covers a long session without exhausting the 762 on offer.
 */
export const BUILD_RECENT_MEMORY = 40;

/**
 * Picks from `pool` while avoiding the last few entities.
 *
 * Falls back to the full pool once the memory is longer than the pool itself,
 * which only matters for a pool of one or two.
 *
 * @param {Array} pool      candidates, each with `internal` or `id`
 * @param {string[]} recent  already-seen keys
 * @param {(entry: unknown) => boolean} [usable]  extra filter, e.g. "this
 *   candidate still has a build the player has not seen". Without it a hero can
 *   be chosen whose every build is spent, and the caller's fallback then hands
 *   back a repeat that could have been avoided.
 */
export function pickFresh(pool, recent, usable) {
  const banned = new Set(recent ?? []);
  let fresh = pool.filter((e) => !banned.has(e.internal ?? e.id));
  if (usable) {
    const withBuilds = fresh.filter(usable);
    if (withBuilds.length) fresh = withBuilds;
  }
  const from = fresh.length ? fresh : pool;
  return from[Math.floor(Math.random() * from.length)];
}

/**
 * Picks one build of `entry`, avoiding any pair the player has just seen.
 *
 * The build is part of the answer, so avoiding only the hero would still hand
 * back the same six items on a different hero. The memory keys on
 * `hero:build`, which covers exactly what was shown.
 *
 * @param {{hero: {internal: string}, builds: Array<{key: string}>}} entry
 * @param {string[]} recent keys of the form `hero:build`, newest first
 */
export function pickBuild(entry, recent) {
  const banned = new Set(recent ?? []);
  const fresh = entry.builds.filter(
    (b) => !banned.has(`${entry.hero.internal}:${b.key}`)
  );
  const pool = fresh.length ? fresh : entry.builds;
  return pool[Math.floor(Math.random() * pool.length)];
}

/** Whether `entry` still has a build that is not in `recent`. */
export function hasFreshBuild(entry, recent) {
  const banned = new Set(recent ?? []);
  return entry.builds.some(
    (b) => !banned.has(`${entry.hero.internal}:${b.key}`)
  );
}

/** Records a draw, newest first, capped at `limit`. */
export function remember(recent, key, limit) {
  return [key, ...(recent ?? [])].slice(0, limit);
}