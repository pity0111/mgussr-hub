/**
 * Finds unusual item builds for every hero in real, ranked Dota 2 games.
 *
 * Where the data comes from, and why it took this route:
 *
 *   OpenDota's Explorer (the SQL mirror) was the first choice and is unusable.
 *   Every All Pick match in it has `lobby_type = 1` — practice games against
 *   bots — so its inventories describe bots, not players. That is checkable in
 *   one query and worth stating here so nobody reintroduces it.
 *
 *   What does work is OpenDota's REST API. `/parsedMatches` lists games that are
 *   parsed (so their item slots are known) and its `less_than_match_id` cursor
 *   pages cleanly through history; `/matches/{id}` then carries each player's
 *   final six slots. The list mixes every lobby type — ranked games are only
 *   about a quarter of it — so the ranked ones (`lobby_type = 7`) are picked out
 *   after the detail call, and already-paid ids are skipped before it.
 *
 * The catch is volume: the anonymous tier allows 60 requests a minute and
 * roughly 3,000 a day, and one match costs one request. So this script does not
 * try to analyse a year of games in a single run — it *accumulates*. Every run
 * walks a fresh slice of match history, appends what it finds to a local pool,
 * and rebuilds the quiz data from everything gathered so far. Coverage therefore
 * grows with use, and a free OpenDota key (OPEN_DOTA_KEY) raises the daily
 * ceiling for anyone who wants to fill it faster.
 *
 * Each build the quiz ships is one actual match: the six items are what a
 * player really held, and the facts quoted come from that same match — its real
 * outcome and its real length — rather than an average over many.
 *
 * Usage:
 *   node scripts/fetch-builds.mjs              # harvest a slice, rebuild, write
 *   node scripts/fetch-builds.mjs --dry        # report without writing
 *   node scripts/fetch-builds.mjs --matches=600  # harvest more this run
 *   node scripts/fetch-builds.mjs --rebuild     # rebuild from the pool only
 *   node scripts/fetch-builds.mjs --hero=axe    # rebuild one hero, for looking
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HEROES_FILE = path.join(ROOT, 'src', 'data', 'heroes.json');
const ITEMS_FILE = path.join(ROOT, 'src', 'data', 'items.json');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'hero-builds.json');
/**
 * Harvested rows, kept outside src/ because nothing in the app imports them —
 * it is a working cache that grows, and it should never reach the bundle.
 */
const POOL_FILE = path.join(ROOT, '.cache', 'build-pool.json');

const OPENDOTA = 'https://api.opendota.com';
const VALVE_ITEMS = 'https://www.dota2.com/datafeed/itemlist?language=english&item_id=1&hero_id=1';
const UA = 'dota-guesser/1.0 (personal quiz; item builds)';

/**
 * Matches to pull in one run. Each costs a request, and the anonymous tier
 * allows 60 a minute, so this is deliberately modest — the point is to call
 * this often enough to accumulate rather than to win in one go.
 */
const DEFAULT_HARVEST = 400;

/**
 * A slot must hold at least this many real items to count as a build. Six is the
 * usual end-game board; five happens when a player dies with one slot empty and
 * is still a build worth showing.
 */
const MIN_ITEMS = 5;

/** Rarity band that defines "off the standard path", as a share of hero games. */
const RARE_MIN_SHARE = 0.005;
const RARE_MAX_SHARE = 0.05;

/** The share above which an item is simply the meta and scores nothing. */
const META_SHARE = 0.12;

/** A game must hold this many rare items to be a candidate at all. */
const RARE_SLOTS_REQUIRED = 2;

const RARE_ITEMS_PER_HERO = 20;
const BUILDS_PER_HERO = 5;

const dry = process.argv.includes('--dry');
const rebuildOnly = process.argv.includes('--rebuild');
const only = process.argv.find((a) => a.startsWith('--hero='))?.slice(7);
const harvestTarget = Number(
  process.argv.find((a) => a.startsWith('--matches='))?.slice(10) ?? DEFAULT_HARVEST
);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const POSITIONS = { 1: 'carry', 2: 'mid', 3: 'offlane', 4: 'jungle' };

const heroes = JSON.parse(await fs.readFile(HEROES_FILE, 'utf8'));
const itemPayload = JSON.parse(await fs.readFile(ITEMS_FILE, 'utf8'));
const itemById = new Map(itemPayload.items.map((i) => [i.id, i]));
const heroById = new Map(heroes.map((h) => [h.id, h]));

/** Russian community nicknames are irrelevant here; we key on internals. */
const heroByInternal = new Map(heroes.map((h) => [h.internal, h]));

const IGNORED_CATEGORIES = new Set(['Расходник']);
const MIN_ITEM_COST = 400;

function isRealItem(id) {
  const item = itemById.get(id);
  if (!item) return false;
  if (IGNORED_CATEGORIES.has(item.category)) return false;
  return item.cost >= MIN_ITEM_COST;
}

/* ------------------------------------------------------------------- http */

/**
 * OpenDota is the only source that both lists ranked matches and returns item
 * inventories. Its anonymous tier allows 60 requests a minute and 3,000 a day;
 * a key lifts both and is read from the environment:
 *
 *   $env:OPEN_DOTA_KEY = '...'   # https://www.opendota.com/api-keys (paid)
 *
 * **Valve's Steam Web API is not a substitute, despite a free key.** It was
 * tested on real ranked match ids and `IDOTA2Match_570/GetMatchDetails` — the
 * only method carrying `item_0..item_5` — answers `500 {}` for every id, fresh
 * or a month old, on `/v1` and `/v0001` alike, while `GetMatchHistory` works
 * fine and returns match ids with `lobby_type`. Valve keeps the listing and
 * dropped the details, so ids alone buy nothing. Do not add this path back.
 */
const OPEN_DOTA_KEY = process.env.OPEN_DOTA_KEY || '';

/**
 * Raised when OpenDota says the day's allowance is gone. Distinct from a
 * per-minute throttle: waiting will not help, so the run stops at once and
 * keeps everything already paid for instead of burning an hour on retries.
 */
class DailyLimitError extends Error {}

let lastCall = 0;
const MIN_GAP_MS = 1400;

async function getJson(url, headers = {}, attempt = 0) {
  const gap = Date.now() - lastCall;
  if (gap < MIN_GAP_MS) await sleep(MIN_GAP_MS - gap);
  lastCall = Date.now();

  const res = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(60000),
  });

  if (res.status === 429) {
    const dayLeft = Number(res.headers.get('x-rate-limit-remaining-day'));
    const body = await res.text().catch(() => '');
    if (dayLeft === 0 || /daily api limit/i.test(body)) {
      throw new DailyLimitError('OpenDota daily limit exhausted');
    }
    // Being throttled for the minute is not a failure: wait it out and carry on.
    // A run that aborts here would throw away everything it had already harvested.
    if (attempt < 3) {
      const wait = 65_000;
      console.log(`\n  … throttled, waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      return getJson(url, headers, attempt + 1);
    }
  }
  if (!res.ok) {
    const remaining = res.headers.get('x-rate-limit-remaining-minute');
    throw new Error(`HTTP ${res.status}${remaining != null ? ` (осталось ${remaining}/мин)` : ''}`);
  }
  return res.json();
}

/**
 * One match, one request.
 *
 * A match id that will not come back is not worth losing the run over: it is
 * usually the daily quota or a game Valve has since dropped. The caller counts
 * these and stops once too many fail in a row.
 */
async function fetchMatch(matchId) {
  const url = OPEN_DOTA_KEY
    ? `${OPENDOTA}/api/matches/${matchId}?api_key=${OPEN_DOTA_KEY}`
    : `${OPENDOTA}/api/matches/${matchId}`;
  try {
    const match = await getJson(url);
    return match?.players ? match : null;
  } catch (err) {
    if (err instanceof DailyLimitError) throw err;
    return null;
  }
}

/* ---------------------------------------------------------------- harvest */

/**
 * Items currently in the game, by Valve's id.
 *
 * The project catalogue is built from the wiki and still lists a few entries
 * that Valve has since dropped (Diffusal Blade's old id, for one). Matching
 * against Valve's own item list keeps a build from quoting gear nobody can buy.
 */
async function loadLiveItems() {
  const data = await getJson(VALVE_ITEMS, { Referer: 'https://www.dota2.com/items' });
  const abilities = data?.result?.data?.itemabilities ?? [];
  const live = new Set(abilities.map((a) => a.id).filter((id) => id != null));
  if (live.size < 100) throw new Error(`Valve item list looks wrong (${live.size} entries)`);
  return live;
}

/**
 * Walks ranked match history and appends one row per player worth remembering.
 *
 * The pool is a list, not a set of aggregates: rarity has to be judged against
 * the whole pool, and keeping the raw rows means a later run with a better
 * scoring rule can be rebuilt from data already paid for.
 */
async function harvest(live, budget, known = new Set(), onCheckpoint = null) {
  const rows = [];
  const seenMatches = new Set();
  let cursor = null;
  let failed = 0;
  let fetched = 0;
  let skippedLobby = 0;
  let skippedKnown = 0;
  let halted = '';
  let lastCp = -1;

  process.stdout.write(`· harvesting up to ${budget} ranked matches`);

  while (fetched < budget) {
    const url = cursor
      ? `${OPENDOTA}/api/parsedMatches?limit=100&less_than_match_id=${cursor}`
      : `${OPENDOTA}/api/parsedMatches?limit=100`;
    let page;
    try {
      page = await getJson(url);
    } catch (err) {
      if (!(err instanceof DailyLimitError)) throw err;
      halted = err.message;
      break;
    }
    if (!Array.isArray(page) || !page.length) break;

    // The cursor has to advance or the same page comes back forever.
    const oldest = Math.min(...page.map((m) => m.match_id));
    if (cursor !== null && oldest >= cursor) break;
    cursor = oldest;

    const ids = page.map((m) => m.match_id);
    // Matches already in the pool (or already bought this run) cost nothing to
    // skip: the budget is spent on /matches/{id} calls, so filtering known ids
    // first turns a repeat run into pure forward progress.
    const fresh = ids.filter((id) => !seenMatches.has(id) && !known.has(id));
    skippedKnown += ids.length - fresh.length;
    const wanted = fresh.slice(0, budget - fetched);

    for (const id of wanted) {
      let match;
      try {
        match = await fetchMatch(id);
      } catch (err) {
        if (!(err instanceof DailyLimitError)) throw err;
        halted = err.message;
        break;
      }
      if (!match) {
        // Neither source could serve it: a spent quota, or a match Valve has
        // since dropped. Not worth aborting — whatever was gathered still lands
        // in the pool and the next run continues past this point.
        failed++;
        continue;
      }
      seenMatches.add(id);
      fetched++;

      // Only ranked All Pick. Practice, tournament and custom games describe a
      // different game and would poison the rarity baseline.
      if (match?.lobby_type !== 7) {
        skippedLobby++;
        continue;
      }
      if (!Array.isArray(match.players)) continue;

      for (const p of match.players) {
        if (!p?.hero_id || p.personaname === undefined && !p.hero_id) continue;
        const hero = heroById.get(p.hero_id);
        if (!hero) continue;
        const items = [...new Set(
          [p.item_0, p.item_1, p.item_2, p.item_3, p.item_4, p.item_5]
            .map(Number)
            .filter((id) => live.has(id) && isRealItem(id))
        )];
        if (items.length < MIN_ITEMS) continue;
        const radiant = p.player_slot < 128;
        rows.push({
          hero: hero.internal,
          items,
          won: radiant === match.radiant_win,
          duration: Number(match.duration),
          playedAt: Number(match.start_time),
          match: Number(match.id ?? match.match_id),
          position: POSITIONS[Number(p.lane_role)] ?? null,
        });
      }
    }
    // Save the page's haul before moving on, so a cancelled run keeps whatever
    // it already paid for instead of losing the whole slice.
    if (onCheckpoint && fetched !== lastCp) {
      lastCp = fetched;
      await onCheckpoint(rows, seenMatches, fetched);
    }
    process.stdout.write(`\r  …${fetched} матчей, ${rows.length} строк`);
    // Nothing left to gain if the sources cannot serve matches any more.
    if (fetched >= budget || failed > 25 || halted) break;
  }

  if (halted) {
    console.log(
      `\n  ! ${halted} — остановлено на ${fetched} матчах. Что уже собрано, сохраняется.`
    );
  }
  console.log(
    `\n  ✓ ${fetched} матчей, ${rows.length} игроков` +
    ` (не-рейтинговых: ${skippedLobby}, уже в пуле: ${skippedKnown}, недоступных: ${failed})`
  );
  if (failed > 0 && fetched === 0) {
    console.log(
      '  ! ни один матч не удалось получить — скорее всего, дневной лимит OpenDota\n' +
      '    исчерпан. Это не поломка: собери позже, в другой день, или добавь\n' +
      '    OPEN_DOTA_KEY, см. шапку этого файла.'
    );
  }
  return { rows, fetched, skippedLobby, seen: seenMatches };
}

/** The saved pool file, or null if there is not one yet. */
async function readPool() {
  return fs
    .readFile(POOL_FILE, 'utf8')
    .then(JSON.parse)
    .catch(() => null);
}

/** Previously harvested rows, minus anything the match list just handed us. */
async function loadPool(exclude) {
  const saved = await readPool();
  if (!saved?.rows) return [];
  return saved.rows.filter((r) => !exclude.has(r.match));
}

/** Every match id already paid for, so a run never buys the same one twice. */
async function poolMatchIds() {
  const saved = await readPool();
  if (!saved) return new Set();
  const ids = new Set(saved.rows?.map((r) => r.match) ?? []);
  for (const id of saved.seen ?? []) ids.add(id);
  return ids;
}

/* -------------------------------------------------------------- derivation */

/** How often each item shows up on each hero across the whole pool. */
function itemCounts(rows) {
  const counts = new Map();
  const heroTotals = new Map();
  for (const row of rows) {
    heroTotals.set(row.hero, (heroTotals.get(row.hero) ?? 0) + 1);
    if (!counts.has(row.hero)) counts.set(row.hero, new Map());
    const map = counts.get(row.hero);
    for (const id of row.items) map.set(id, (map.get(id) ?? 0) + 1);
  }
  return { counts, heroTotals };
}

/** Item share per hero: id -> 0..1. */
function sharesOf(counts, heroTotals, internal) {
  const map = counts.get(internal);
  const total = heroTotals.get(internal) || 0;
  const out = new Map();
  if (!map || !total) return out;
  for (const [id, n] of map) out.set(id, n / total);
  return out;
}

/**
 * How strange a whole build is.
 *
 * Each slot scores how many log steps below the meta share its item sits, and
 * the build sums them. Meta items score exactly zero, so a build cannot buy
 * strangeness by rearranging ordinary picks — everything has to be carried by
 * the rare slots, and two unusual picks count for more than one.
 */
function strangeness(items, shares) {
  let score = 0;
  for (const id of items) {
    const share = shares.get(id);
    if (share == null || share >= META_SHARE) continue;
    score += Math.log10(META_SHARE / share);
  }
  return score;
}

function overlap(a, b) {
  const set = new Set(a);
  let shared = 0;
  for (const id of b) if (set.has(id)) shared++;
  return shared;
}

function buildFor(hero, rows) {
  const internal = hero.internal;
  const mine = rows.filter((r) => r.hero === internal);
  if (mine.length < 3) return null;

  const { counts, heroTotals } = buildFor.index ?? (buildFor.index = itemCounts(rows));
  const shares = sharesOf(counts, heroTotals, internal);

  // The three items this hero is most often seen with, which the quiz quotes as
  // the "usual" answer a player has to think past.
  const top = [...shares.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, share]) => ({ id, share: Math.round(share * 1000) / 10 }));

  const ranked = mine
    .map((r) => ({ ...r, score: strangeness(r.items, shares) }))
    .sort((a, b) => b.score - a.score);

  const chosen = [];
  const seen = new Set();
  /**
   * Slot order in the replay is whatever the player was holding in which slot,
   * and it is not reliably cheapest-first — a single swap leaves a Divine Rapier
   * before a Quelling Blade. The quiz shows the board as a build, so it is
   * sorted by cost here, the way the inventory reads after a game.
   */
  const byCost = (build) => ({
    ...build,
    items: [...build.items].sort(
      (a, b) => (itemById.get(a)?.cost ?? 0) - (itemById.get(b)?.cost ?? 0)
    ),
  });

  // Two passes. The first keeps builds that differ from each other; when a hero
  // simply has few odd games, the second tops the list up with whatever is left
  // — but it must still refuse a build already chosen, or the shortlist ends up
  // holding the same inventory twice and the quiz can draw it twice in a row.
  for (const candidate of ranked) {
    if (chosen.length >= BUILDS_PER_HERO) break;
    const key = [...candidate.items].sort((a, b) => a - b).join('-');
    if (seen.has(key)) continue;
    // Two builds sharing four slots are the same puzzle with a swap.
    if (chosen.some((b) => overlap(b.items, candidate.items) >= 4)) continue;
    seen.add(key);
    const { score, ...rest } = candidate;
    chosen.push(byCost(rest));
  }
  for (const candidate of ranked) {
    if (chosen.length >= BUILDS_PER_HERO) break;
    const key = [...candidate.items].sort((a, b) => a - b).join('-');
    if (seen.has(key)) continue;
    seen.add(key);
    const { score, ...rest } = candidate;
    chosen.push(byCost(rest));
  }
  if (!chosen.length) return null;

  return {
    games: heroTotals.get(internal) ?? 0,
    top,
    builds: chosen.map((b) => ({
      ...b,
      // The key is what the store uses to find the build again and to remember
      // it, so it has to be the canonical sorted form — slot order is present
      // in the game but must not make two identical boards look distinct.
      key: [...b.items].sort((a, b) => a - b).join('-'),
    })),
  };
}

/* ------------------------------------------------------------------- main */

let pool = [];
let seen = new Set();

if (!rebuildOnly) {
  console.log('· loading Valve item list…');
  const live = await loadLiveItems();
  console.log(`  ✓ ${live.size} items currently in the game`);

  console.log('· harvesting ranked matches from OpenDota…');
  const saved = await readPool();
  const baseRows = saved?.rows ?? [];
  const known = new Set(baseRows.map((r) => r.match));
  for (const id of saved?.seen ?? []) known.add(id);
  if (known.size) console.log(`  ✓ ${known.size} матчей уже оплачено — пропускаем их`);

  // Persist after every page: an interrupted run (a killed shell, a closed
  // laptop) must not throw away matches already bought from the daily quota.
  const checkpoint = async (freshRows, seenThisRun, done) => {
    const ids = new Set(known);
    for (const id of seenThisRun) ids.add(id);
    const uniq = new Map();
    for (const r of baseRows) uniq.set(`${r.match}:${r.hero}`, r);
    for (const r of freshRows) uniq.set(`${r.match}:${r.hero}`, r);
    await fs.mkdir(path.dirname(POOL_FILE), { recursive: true });
    await fs.writeFile(POOL_FILE, JSON.stringify({ rows: [...uniq.values()], seen: [...ids] }));
    process.stdout.write(` [чекпоинт ${done}]`);
  };

  const { rows: fresh, seen: freshSeen } = await harvest(live, harvestTarget, known, checkpoint);
  seen = known;
  for (const id of freshSeen) seen.add(id);
  const freshMatches = new Set(fresh.map((r) => r.match));
  const kept = await loadPool(freshMatches);
  pool = [...kept, ...fresh];
  console.log(`  пул: ${kept.length} сохранённых + ${fresh.length} новых = ${pool.length}`);
} else {
  pool = await loadPool(new Set());
  seen = await poolMatchIds();
  console.log(`· --rebuild: ${pool.length} строк в пуле`);
}

/** Deduplicate on match+hero so repeated runs cannot inflate the counts. */
const unique = new Map();
for (const row of pool) unique.set(`${row.match}:${row.hero}`, row);
pool = [...unique.values()];

if (!pool.length) {
  console.log('\n! пул пуст — нечего строить. Запусти без --rebuild, чтобы собрать данные.');
  process.exit(1);
}

const out = {};
for (const hero of heroes) {
  if (only && hero.name.toLowerCase() !== only.toLowerCase() && hero.internal !== only) continue;
  const entry = buildFor(hero, pool);
  if (entry) out[hero.internal] = entry;
}

const buildCount = Object.values(out).reduce((n, e) => n + e.builds.length, 0);
const coverage = Object.entries(out).filter(([, e]) => e.games >= 12);
console.log(`✓ ${Object.keys(out).length} героев, ${buildCount} сборок`);
console.log(`  достаточно данных (≥12 игр): ${coverage.length}`);
const thin = heroes.filter((h) => !out[h.internal] || out[h.internal].games < 12).map((h) => h.name);
if (thin.length) console.log(`  пока мало данных (${thin.length}): ${thin.join(', ')}`);

const names = (ids) => ids.map((id) => itemById.get(id)?.name ?? id).join(' + ');

if (dry) {
  console.log('\n· --dry: nothing written');
  for (const internal of ['antimage', 'axe', 'nevermore']) {
    const entry = out[internal];
    if (!entry) continue;
    console.log(`\n  ${internal} (${entry.games} игр)`);
    console.log(`    топ-3: ${entry.top.map((t) => `${itemById.get(t.id)?.name} ${t.share}%`).join(', ')}`);
    for (const b of entry.builds) {
      const m = Math.floor(b.duration / 60);
      const meta = new Set(entry.top.map((t) => t.id));
      const odd = b.items.filter((id) => !meta.has(id)).length;
      console.log(
        `    [${b.position ?? '—'}] ${odd}/6 вне топ-3 · ${b.won ? 'победа' : 'поражение'} ` +
        `${m}:${String(b.duration % 60).padStart(2, '0')} · ${names(b.items)}`
      );
    }
  }
} else {
  await fs.mkdir(path.dirname(POOL_FILE), { recursive: true });
  await fs.writeFile(POOL_FILE, JSON.stringify({ rows: pool, seen: [...seen] }));
  await fs.writeFile(OUT_FILE, JSON.stringify(out));
  const poolSize = (await fs.stat(POOL_FILE)).size;
  console.log(`\n✓ wrote ${path.relative(ROOT, OUT_FILE)}`);
  console.log(`✓ pool kept at ${path.relative(ROOT, POOL_FILE)} (${(poolSize / 1024).toFixed(0)} KB)`);
}