/**
 * Build the item dataset for the "guess the item by price" mode.
 *
 * Two sources are merged:
 *   - www.dota2.com datafeed  → authoritative cost, cooldowns, damage, and the
 *     active ability's real numbers. Same feed that already backs hero stats.
 *   - odota/dotaconstants     → display names, icons, and the stat bonus block
 *     (attrib), which Valve's feed does not carry in a structured form.
 *
 * Valve's feed is rate-limited and only changes with patches, so results are
 * cached in src/data/items.json and refreshed on demand.
 *
 * Usage:
 *   node scripts/fetch-items.mjs             # use cache, fetch if missing
 *   node scripts/fetch-items.mjs --refresh   # re-fetch from Valve
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'items.json');
const VALVE_ITEM_LIST = 'https://www.dota2.com/datafeed/itemlist';
const VALVE_ITEM_DATA = 'https://www.dota2.com/datafeed/itemdata';
const CONSTANTS = 'https://raw.githubusercontent.com/odota/dotaconstants/master/build/items.json';
// Paths in the constants already include /apps/dota2/..., so the host base must
// not repeat that segment or every icon resolves to a doubled path and 404s.
const CDN = 'https://cdn.cloudflare.steamstatic.com';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const REFERER = 'https://www.dota2.com/items';
const PAUSE_MS = 350;
const RETRIES = 4;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const refresh = process.argv.includes('--refresh');

async function getJson(url, { tries = RETRIES, headers = {} } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: REFERER, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 429) {
        if (i === tries - 1) throw new Error('429');
        await sleep(5000 * 2 ** i);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (i === tries - 1) break;
      await sleep(800 * 2 ** i);
    }
  }
  throw new Error(`${url} failed: ${lastErr?.message}`);
}

/* --------------------------------------------------------------- categories */

/**
 * dotaconstants' `qual` is a semicolon-joined list with a long tail of unset
 * values, so it is normalised into a short, stable set of categories that read
 * well as a mid-game hint.
 */
function normalizeCategory(item) {
  const qual = String(item.qual ?? '').toLowerCase();
  if (qual.includes('artifact')) return 'Артефакт';
  if (qual.includes('epic')) return 'Легендарный';
  if (qual.includes('rare')) return 'Улучшенный';
  if (qual.includes('consumable')) return 'Расходник';
  if (qual.includes('component')) return 'Компонент';
  if (qual.includes('common')) return 'Базовый';
  if (qual.includes('secret_shop')) return 'Тайный магазин';
  // Assembled items with no qualifier are the fully built gear.
  return 'Готовое снаряжение';
}

/** Neutral items are bought from the jungle, not the shop. */
function isNeutral(item, valve) {
  const tier = valve?.item_neutral_tier;
  return typeof tier === 'number' && tier > 0;
}

/**
 * Whether the item's rules text opens with an "active" heading.
 *
 * The heading is localized ("Активное:", "Использование:", "Переключаемое:"),
 * so matching the old literal `<h1>Active` would report every Russian item as
 * passive. Passive is the one case that rules an item out, so it is the only
 * heading matched for exclusion; anything else with a heading is usable.
 */
function activeHeading(desc) {
  const m = String(desc ?? '').match(/<h1[^>]*>(.*?)<\/h1>/i);
  if (!m) return false;
  const head = m[1].replace(/<[^>]+>/g, '').trim().toLowerCase();
  return !/^(пассивн|passive)/.test(head);
}

/* ------------------------------------------------------------------ stat bonus */

/**
 * Turns the constants' attrib block into readable stat lines. Values are per
 * level, so the top rank is shown, which is what the tooltip highlights.
 */
function statLines(attrib) {
  if (!Array.isArray(attrib)) return [];
  return attrib
    .map((a) => {
      const values = Array.isArray(a.value) ? a.value : [a.value];
      const top = values[values.length - 1];
      if (top == null || top === '' || Number(top) === 0) return null;
      return { key: a.key, text: `${a.header ?? a.key}: ${top}${a.is_percentage === 'y' ? '%' : ''}`.trim() };
    })
    .filter(Boolean);
}

/* --------------------------------------------------------------------- main */

async function main() {
  let cached = null;
  if (!refresh) {
    cached = await fs
      .readFile(OUT_FILE, 'utf8')
      .then(JSON.parse)
      .catch(() => null);
  }

  console.log('· fetching constants (items.json)…');
  const constants = await getJson(CONSTANTS, { headers: { Referer: undefined } });

  // Candidate items: real purchasable gear, not recipes or internal entries.
  const candidates = Object.entries(constants)
    .filter(([key, it]) => {
      if (key.startsWith('recipe_')) return false;
      if (!it.dname) return false;
      if (/^Recipe$/i.test(it.dname)) return false;
      // Recipes also appear as ordinary keys in a few places.
      if (/Recipe$/i.test(it.dname)) return false;
      return true;
    })
    .map(([key, it]) => ({ key, ...it }));

  console.log(`  ${candidates.length} candidate items`);

  // Valve ids, needed to ask for per-item details.
  console.log('· fetching Valve item list…');
  const listJson = await getJson(`${VALVE_ITEM_LIST}?language=english`);
  const valveList = listJson?.result?.data?.itemabilities ?? [];
  // The constants key an item by its short name (`blink`) while Valve's feed
  // uses the full entity name (`item_blink`), so index Valve by both forms.
  const idByName = new Map();
  for (const e of valveList) {
    if (e.id == null) continue;
    idByName.set(e.name, e.id);
    if (typeof e.name === 'string' && e.name.startsWith('item_')) {
      idByName.set(e.name.slice('item_'.length), e.id);
    }
  }
  console.log(`  ${valveList.length} entries in Valve list`);

  // Prices are the whole point of this mode, so only items Valve reports a cost
  // for can be dealt. Fetch those; skip the rest with a warning.
  let details = {};
  if (cached) {
    console.log('· using cached Valve item details…');
    details = cached.__valve ?? {};
  } else {
    console.log(`· fetching Valve item details…`);
    let done = 0;
    let failures = 0;
    for (const item of candidates) {
      // dotaconstants keys items by short name and gives the object no `name`
      // field, so the key is the only identity available.
      const key = item.key;
      const id = idByName.get(`item_${key}`) ?? idByName.get(key);
      if (id == null) {
        failures++;
      } else {
        try {
          const json = await getJson(`${VALVE_ITEM_DATA}?language=russian&item_id=${id}`);
          const d = json?.result?.data?.items?.[0];
          if (d) {
            details[key] = {
              itemCost: d.item_cost ?? null,
              cooldowns: d.cooldowns ?? [],
              durations: d.durations ?? [],
              damages: d.damages ?? [],
              manaCosts: d.mana_costs ?? [],
              isItem: d.is_item ?? null,
              neutralTier: d.item_neutral_tier ?? 0,
              hasScepter: d.ability_has_scepter ?? false,
              hasShard: d.ability_has_shard ?? false,
              // Russian rules text. Item names stay English in Valve's own
              // localization, so the clue is Russian without naming the item.
              desc: d.desc_loc ?? '',
              notes: Array.isArray(d.notes_loc) ? d.notes_loc : [],
            };
          }
        } catch (err) {
          failures++;
          if (failures <= 5) console.log(`    ! ${key}: ${err.message}`);
        }
      }
      done++;
      if (done % 25 === 0) process.stdout.write(`\r  …${done}/${candidates.length}`);
      await sleep(PAUSE_MS);
    }
    process.stdout.write('\r');
    console.log(`  ✓ Valve details for ${Object.keys(details).length} items (${failures} skipped)`);
  }

  const items = [];
  for (const c of candidates) {
    const key = c.key;
    const v = details[key] ?? {};
    const cost = v.itemCost ?? c.cost ?? 0;
    // Recipes, pure stat sticks and anything without a price make a broken clue.
    if (!cost || cost <= 0) continue;

    const stats = statLines(c.attrib);
    // Coerced: the constants omit `behavior` for many items, and `a || undefined`
    // would otherwise drop the key from the JSON entirely instead of saying false.
    const hasActive =
      activeHeading(v.desc) || !!(c.behavior && c.behavior !== '' && c.behavior !== 'Passive');

    items.push({
      id: c.id ?? null,
      internal: key,
      name: c.dname,
      cost,
      category: normalizeCategory(c),
      neutral: isNeutral(c, v),
      image: c.img ? `${CDN}${String(c.img).split('?')[0]}` : null,
      stats,
      hasActive,
      // Active cooldown in seconds, first rank. 0 means no cooldown.
      activeCooldown: (v.cooldowns ?? [])[0] ?? null,
      upgradedByScepter: v.hasScepter ?? false,
      upgradedByShard: v.hasShard ?? false,
      description: v.desc ?? '',
    });
  }

  items.sort((a, b) => a.cost - b.cost);

  const payload = { __valve: details, items };
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(payload));

  const withPrice = items.length;
  const withStats = items.filter((i) => i.stats.length).length;
  const withActive = items.filter((i) => i.hasActive).length;
  const prices = items.map((i) => i.cost);
  console.log(`\n✓ ${withPrice} items with a price → ${path.relative(ROOT, OUT_FILE)}`);
  console.log(
    `  price range ${Math.min(...prices)}..${Math.max(...prices)}, ` +
      `distinct prices ${new Set(prices).size}, ` +
      `distinct categories ${new Set(items.map((i) => i.category)).size}`
  );
  console.log(`  with stat bonus ${withStats}, with an active ${withActive}`);
}

main().catch((err) => {
  console.error(`\n✗ ${err.message}`);
  process.exit(1);
});