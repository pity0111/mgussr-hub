/**
 * "Intruder" round: four items a hero really buys, plus one he never does.
 *
 * The pool of plausible items comes from the same ranked-match harvest the
 * build mode uses. For a round, one hero is drawn and his most-bought items are
 * put on the table; a fifth item is borrowed from a different hero. The guess
 * is the borrowed item.
 *
 * The borrowed item has to be a genuine signature of somebody else, or the
 * puzzle collapses: Magic Wand, Boots and most cheap staples are bought by
 * almost the whole roster, so calling one of those the intruder would be wrong
 * more often than right. A candidate must be expensive, must be bought in at
 * least three of its owner's games, and must not be a staple of more than a
 * handful of heroes.
 */

/** How many items the board shows besides the intruder. */
export const OWN_ITEMS = 4;

/** An item needs this many appearances to count as one the hero buys. */
const MIN_OWN_GAMES = 2;

/** The intruder must be a real pick for its owner, not a one-off. */
const MIN_FOREIGN_GAMES = 3;

/** Cheap staples are shared by everyone and make a bad intruder. */
const MIN_FOREIGN_COST = 500;

/** At most this many heroes may buy the item before it stops being a signature. */
const MAX_FOREIGN_COVERAGE = 8;

/**
 * Per-hero item counts, in the shape the rest of the mode consumes.
 *
 * `n` is how many of the hero's stored builds contain the item, so a board
 * hint can honestly say "in four of six builds".
 */
function countsFor(entry) {
  const counts = new Map();
  for (const build of entry.builds) {
    for (const id of build.items) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** item id -> how many heroes buy it at least twice. */
function buildCoverage(entries) {
  const coverage = new Map();
  for (const entry of entries) {
    for (const [id, n] of countsFor(entry)) {
      if (n >= MIN_OWN_GAMES) coverage.set(id, (coverage.get(id) ?? 0) + 1);
    }
  }
  return coverage;
}

/** An item the given hero could legitimately be told he buys. */
function ownCandidates(counts, itemIdMap) {
  return [...counts]
    .filter(([id, n]) => n >= MIN_OWN_GAMES && itemIdMap[id])
    .map(([id, n]) => ({ id, n, cost: itemIdMap[id].cost ?? 0 }))
    .sort((a, b) => b.n - a.n || b.cost - a.cost);
}

/** Every item some other hero buys that this hero never touched. */
function foreignCandidates(entry, entries, itemIdMap, coverage) {
  const ownIds = new Set(countsFor(entry).keys());
  const out = [];
  for (const other of entries) {
    if (other === entry) continue;
    for (const [id, n] of countsFor(other)) {
      if (n < MIN_FOREIGN_GAMES) continue;
      if (ownIds.has(id)) continue;
      const item = itemIdMap[id];
      if (!item || (item.cost ?? 0) < MIN_FOREIGN_COST) continue;
      if ((coverage.get(id) ?? 0) > MAX_FOREIGN_COVERAGE) continue;
      out.push(id);
    }
  }
  return out;
}

/** Fisher-Yates, honouring the caller's RNG so tests can seed it. */
function shuffle(list, random) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Heroes that can host a fair intruder round.
 *
 * @param {Array} entries   build-store wrappers ({ games, builds, internal, hero })
 * @param {Record<number, object>} itemIdMap  Valve id -> item record
 */
export function intruderPool(entries, itemIdMap) {
  if (!entries?.length) return [];
  const coverage = buildCoverage(entries);
  return entries.filter((entry) => {
    const counts = countsFor(entry);
    if (ownCandidates(counts, itemIdMap).length < OWN_ITEMS) return false;
    return foreignCandidates(entry, entries, itemIdMap, coverage).length > 0;
  });
}

/**
 * Builds one round.
 *
 * @returns {{
 *   board: Array<{id: number, n: number, own: boolean}>,
 *   foreignId: number,
 *   games: number,
 *   builds: number,
 * }}
 */
export function makeIntruderRound(entry, entries, itemIdMap, random = Math.random) {
  const coverage = buildCoverage(entries);
  const counts = countsFor(entry);

  const own = shuffle(ownCandidates(counts, itemIdMap).slice(0, 8), random).slice(0, OWN_ITEMS);
  const foreign = foreignCandidates(entry, entries, itemIdMap, coverage);
  const foreignId = foreign[Math.floor(random() * foreign.length)];

  const board = shuffle(
    [
      ...own.map((e) => ({ id: e.id, n: e.n, own: true })),
      { id: foreignId, n: 0, own: false },
    ],
    random
  );

  return { board, foreignId, games: entry.games, builds: entry.builds.length };
}
