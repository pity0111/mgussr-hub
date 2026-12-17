/**
 * Exercises the build mode's draw logic directly, with the store's own module.
 *
 * Navigating the browser can't test this: a page load rebuilds the Pinia store,
 * so every round would start with an empty memory and pass trivially. Importing
 * the module and driving start() directly is what actually exercises the
 * no-repeat rule.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', 'src');

const heroes = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'heroes.json'), 'utf8'));
const builds = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'hero-builds.json'), 'utf8'));
const items = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'items.json'), 'utf8'));
const itemName = new Map(items.items.map((i) => [i.id, i.name]));

const { pickFresh, pickBuild, hasFreshBuild, remember, BUILD_RECENT_MEMORY } = await import(
  '../src/lib/draw.js'
);

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed++;
  else {
    failed++;
    console.error(`✗ ${name}${detail ? ' — ' + detail : ''}`);
  }
};

/* The pool the store builds: every hero that has candidate builds. */
const pool = heroes
  .filter((h) => builds[h.internal]?.builds?.length)
  .map((h) => ({ hero: h, ...builds[h.internal] }));

/** One round of the store's draw, using the real functions. */
function draw(recent) {
  const entry = pickFresh(
    pool,
    (recent ?? []).map((k) => k.split(':')[0]),
    (e) => hasFreshBuild(e, recent)
  );
  const build = pickBuild(entry, recent);
  const key = `${entry.hero.internal}:${build.key}`;
  return { entry, build, key, next: remember(recent, key, BUILD_RECENT_MEMORY) };
}

function run(rounds) {
  let recent = [];
  const pairs = [];
  const names = [];
  for (let i = 0; i < rounds; i++) {
    const r = draw(recent);
    pairs.push(r.key);
    names.push(r.entry.hero.name);
    recent = r.next;
  }
  return { pairs, names };
}

/**
 * The pool is what `withBuilds` deals from, and it only contains heroes with at
 * least three builds — fewer would repeat despite the recent-draw memory. The
 * harvest grows this list over time, so coverage is checked as a floor rather
 * than against all 127.
 */
check('pool has heroes to deal from', pool.length >= 20, `${pool.length} heroes`);
check(
  'every pooled hero has enough builds to avoid repeating',
  pool.every((e) => e.builds.length >= 3),
  pool.filter((e) => e.builds.length < 3).length + ' heroes with too few'
);

/* Within the memory window nothing already seen may come back. Running past it
 * is allowed to repeat — that is what the window means — but a repeat has to
 * be at least BUILD_RECENT_MEMORY rounds away. */
const within = run(BUILD_RECENT_MEMORY);
check(
  `nothing repeats within ${BUILD_RECENT_MEMORY} rounds`,
  new Set(within.pairs).size === within.pairs.length,
  `${within.pairs.length - new Set(within.pairs).size} repeats`
);

const long = run(120);
let tooSoon = 0;
let worstGap = Infinity;
for (let i = 0; i < long.pairs.length; i++) {
  // The nearest earlier occurrence, scanning backwards — lastIndexOf would
  // find the most recent one, which is the nearest by definition.
  for (let j = i - 1; j >= 0; j--) {
    if (long.pairs[j] !== long.pairs[i]) continue;
    const gap = i - j;
    worstGap = Math.min(worstGap, gap);
    if (gap < BUILD_RECENT_MEMORY) tooSoon++;
    break;
  }
}
check(
  'a repeat only ever comes back after the whole pool has been seen',
  tooSoon === 0,
  `${tooSoon} came back too soon, closest gap ${worstGap}`
);

/* Back-to-back rounds must never repeat. */
let adjacent = 0;
for (let trial = 0; trial < 500; trial++) {
  const r = run(3);
  if (r.pairs[0] === r.pairs[1] || r.pairs[1] === r.pairs[2]) adjacent++;
}
check('consecutive rounds never repeat', adjacent === 0, `${adjacent}/500 trials`);

/* Heroes should rotate too, not stick on one hero. */
check(
  'heroes rotate across rounds',
  new Set(long.names).size >= 45,
  `only ${new Set(long.names).size} distinct heroes in 120 rounds`
);

/* Every drawn build is well formed. Five or six slots is right: a player who
 * dies with an empty inventory is dropped, but one holding five is a real
 * end-game board. */
let malformed = 0;
for (const entry of pool) {
  for (const build of entry.builds) {
    if (build.items.length < 5 || build.items.length > 6) malformed++;
    if (new Set(build.items).size !== build.items.length) malformed++;
    if (build.items.some((id) => !itemName.has(id))) malformed++;
    if (typeof build.won !== 'boolean') malformed++;
    if (!(build.duration > 300 && build.duration < 7200)) malformed++;
    if (!(build.match > 0)) malformed++;
  }
}
check('every drawn build is a real, distinct, quotable game', malformed === 0, `${malformed} problems`);

/* Builds are ordered cheapest first, the way an inventory fills. */
let misordered = 0;
for (const entry of pool) {
  for (const build of entry.builds) {
    const costs = build.items.map((id) => items.items.find((i) => i.id === id)?.cost ?? 0);
    for (let i = 1; i < costs.length; i++) if (costs[i] < costs[i - 1]) misordered++;
  }
}
check('build items are ordered by cost', misordered === 0, `${misordered} out of order`);

console.log(`\n${passed} checks passed${failed ? `, ${failed} failed` : ''} in test-builds.mjs`);
// A failure must stop the chain in package.json, or a broken check reads green.
process.exit(failed ? 1 : 0);