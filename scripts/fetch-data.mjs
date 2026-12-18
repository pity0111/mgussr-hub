/**
 * Build-time data fetcher.
 *
 * Pulls hero stats + abilities from the community-maintained mirror of Valve's
 * game files, then enriches each hero with its release date from the Dota 2
 * wiki. Results are cached in src/data/heroes.json so the app never needs
 * network access at runtime.
 *
 * Voice lines are handled separately by scripts/fetch-quotes.mjs (Russian wiki,
 * with addressees). This script preserves whatever quotes are already cached.
 *
 *   node scripts/fetch-data.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'heroes.json');

const CONSTANTS_BASE = 'https://raw.githubusercontent.com/odota/dotaconstants/master/build';
const WIKI_API = 'https://dota2.fandom.com/api.php';
const VALVE_FEED = 'https://www.dota2.com/datafeed/herodata';
/**
 * Image host. The paths in the constants already begin with /apps/dota2/..., so
 * the base must stop at the host вЂ” appending /apps/dota2 here produces doubled
 * paths like /apps/dota2/apps/dota2/images/... and every icon 404s.
 */
const CDN = 'https://cdn.cloudflare.steamstatic.com';


/** Cached dump of Valve's own hero feed; see syncValveStats(). */
const VALVE_STATS_FILE = path.join(ROOT, 'src', 'data', 'valve-stats.json');
/** Icon URLs that were requested and came back 404; see scripts/verify-images.mjs. */
const BROKEN_IMAGES_FILE = path.join(ROOT, 'src', 'data', 'broken-images.json');
/** Wide hero artwork for the loading-screen clue; see scripts/fetch-wide-art.mjs. */
const WIDE_ART_FILE = path.join(ROOT, 'src', 'data', 'wide-art.json');
/** Loading-screen URLs collected from the Dota 2 wiki; see fetch-loadingscreens.mjs. */
const LOADING_SCREENS_FILE = path.join(ROOT, 'src', 'data', 'loadingscreens.json');
/**
 * Hero race, keyed by hero internal name.
 *
 * Not fetchable: the Dota 2 wiki carries races on lore articles rather than on
 * the hero infobox, so this table was assembled from `Category:Races` plus the
 * per-hero lore infoboxes and is maintained by hand. Heroes the wiki does not
 * place in any race article are left as "Unknown".
 */
const RACES_FILE = path.join(ROOT, 'src', 'data', 'hero-races.json');

/**
 * Real in-game loading screens, keyed by hero internal name.
 *
 * Valve publishes these nowhere; they come from the Dota 2 wiki, which is also
 * where the Referer-free image host is required from (nocookie serves a
 * placeholder to outside referrers). Only heroes with a screen exclusive to
 * them are collected вЂ” a screen shared by a group of heroes would be identical
 * for every one of them and useless as a clue.
 */
async function loadLoadingScreens() {
  try {
    const map = JSON.parse(await fs.readFile(LOADING_SCREENS_FILE, 'utf8'));
    const count = Object.keys(map).length;
    console.log(`В· loading screens: ${count} heroes`);
    return map;
  } catch {
    return {};
  }
}

/** Wide artwork keyed by hero internal name, for the loading-screen clue. */
async function loadWideArt() {
  try {
    const art = JSON.parse(await fs.readFile(WIDE_ART_FILE, 'utf8'));
    console.log(`В· wide artwork available for ${Object.keys(art).length} heroes`);
    return art;
  } catch {
    return {};
  }
}

/**
 * Some reworked abilities reference icon paths Valve never published. Loading the
 * list of known-bad URLs lets the build drop those references so nothing renders
 * as an empty box, and so the icon-based ability mode only deals from abilities
 * that actually have an icon.
 */
async function loadBrokenImages() {
  try {
    const { broken } = JSON.parse(await fs.readFile(BROKEN_IMAGES_FILE, 'utf8'));
    const set = new Set(broken);
    console.log(`В· ${set.size} known-bad icon URLs will be dropped`);
    return set;
  } catch {
    return new Set();
  }
}

const UA = 'dota-guesser/1.0 (personal quiz; data sync script)';

const args = process.argv.slice(2);
const has = (f) => args.includes(f);

/**
 * Voice lines are owned by scripts/fetch-quotes.mjs (Russian wiki, with
 * addressees). This script only refreshes stats and release dates, leaving the
 * quotes already on disk untouched.
 */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(url, { tries = 4, headers = {} } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, ...headers } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      await sleep(400 * 2 ** i);
    }
  }
  throw new Error(`GET ${url} failed: ${lastErr?.message}`);
}

/* ---------------------------------------------------------- Valve overlay */

/**
 * Duration of an ability, from whichever of Valve's two fields carries it.
 *
 * `durations` is authoritative but only populated for a minority of abilities;
 * the rest publish it as a named special value labelled with the "DURATION:"
 * tooltip heading. A bare `duration` name without the heading is preferred
 * over suffixed variants like `duration_illusion`, which describe a related
 * effect rather than the spell's own.
 *
 * Returns null when neither field has a non-zero figure, which is correct: many
 * abilities are instantaneous and genuinely have no duration.
 */
function readDuration(ability) {
  const flatValues = (ability.durations ?? []).filter((n) => typeof n === 'number' && n > 0);
  if (flatValues.length) return flatValues;

  const named = (ability.special_values ?? []).filter(
    (s) =>
      s &&
      Array.isArray(s.values_float) &&
      s.values_float.some((n) => typeof n === 'number' && n > 0) &&
      /duration/i.test(s.name ?? '')
  );
  if (!named.length) return null;

  const exact = named.find((s) => s.name === 'duration');
  const chosen = exact ?? named.find((s) => /DURATION/i.test(s.heading_loc ?? '')) ?? named[0];
  const values = chosen.values_float.filter((n) => typeof n === 'number' && n > 0);
  return values.length ? values : null;
}

/**
 * Valve serves authoritative hero stats from its own site, which beats any
 * third-party mirror. It also exposes max_health directly, so the level-1
 * health figure doesn't have to be derived from a formula at all.
 *
 * The feed is rate-limited and the numbers only change with patches, so results
 * are cached in src/data/valve-stats.json and re-fetched only on demand:
 *
 *   node scripts/fetch-data.mjs --refresh-valve
 *
 * Fields Valve doesn't provide cleanly (armor in particular is published as a
 * rounded average, not a base value) stay on the constants.
 */
async function syncValveStats(heroesRaw, { refresh }) {
  if (!refresh) {
    try {
      const cached = JSON.parse(await fs.readFile(VALVE_STATS_FILE, 'utf8'));
      console.log(`В· using cached Valve stats for ${Object.keys(cached).length} heroes`);
      return cached;
    } catch {
      console.log('В· no cached Valve stats, fetchingвЂ¦');
    }
  }

  console.log('В· fetching Valve hero feed (www.dota2.com)вЂ¦');
  const out = {};
  let done = 0;

  // heroes.json arrives keyed by hero id, not as an array.
  for (const raw of Object.values(heroesRaw)) {
    const name = raw.localized_name;
    if (!name) continue;
    try {
      // Russian feed: the only difference that matters is `desc_loc`, which is
      // localized here while the numeric fields and `name_loc` (ability names)
      // stay as Valve publishes them. Ability and item names in Dota's own
      // localization remain English, so the clue text is Russian without
      // handing over the answer's name. See cleanAbilityText in lib/prose.js.
      const json = await getJson(
        `${VALVE_FEED}?language=russian&hero_id=${raw.id}`,
        { tries: 4, headers: { Referer: 'https://www.dota2.com/heroes' } }
      );
      const d = json?.result?.data?.heroes?.[0];
      if (d) {
        out[name] = {
          id: d.id,
          strBase: d.str_base,
          agiBase: d.agi_base,
          intBase: d.int_base,
          strGain: d.str_gain,
          moveSpeed: d.movement_speed,
          maxHealth: d.max_health,
          damageMin: d.damage_min,
          damageMax: d.damage_max,
          attackRange: d.attack_range,
          attackRate: d.attack_rate,
          /**
           * Per-ability numbers, keyed by the ability's internal name so they
           * can be joined onto the constants' ability list.
           *
           * `type` is 1 for ultimates and 0 for everything else, which is the
           * only reliable ultimate marker available вЂ” the constants' `behavior`
           * describes targeting, not active/passive/ultimate.
           */
          abilities: Object.fromEntries(
            (d.abilities ?? []).map((a) => [
              a.name,
              {
                name: a.name_loc,
                /**
                 * Russian rules text, HTML with `%placeholders%`.
                 *
                 * Valve's Russian feed keeps ability names in English but
                 * translates the descriptions, which is exactly what the
                 * "name the mechanics" mode needs: readable Russian with the
                 * answer still struck out by cleanAbilityText().
                 */
                description: a.desc_loc || null,
                isUltimate: a.type === 1,
                maxLevel: a.max_level ?? null,
                cooldowns: a.cooldowns ?? [],
                manaCosts: a.mana_costs ?? [],
                damages: a.damages ?? [],
                /**
                 * How long the effect lasts.
                 *
                 * The flat `durations` array is `[0]` for the great majority of
                 * abilities вЂ” Valve only fills it for a handful (Luna's Eclipse,
                 * Sand King's Epicenter). The real figure is a named value
                 * carrying the "DURATION:" tooltip heading, so both are read and
                 * the named one is the fallback. Without this the duration column
                 * was blank for all but 52 of 931 abilities.
                 */
                durations: readDuration(a),
                castRanges: a.cast_ranges ?? [],
                castPoints: a.cast_points ?? [],
                channelTimes: a.channel_times ?? [],
                upgradedByScepter: a.ability_has_scepter ?? false,
                upgradedByShard: a.ability_has_shard ?? false,
                /**
                 * Named values carry the real numbers for spells whose damage
                 * isn't in the flat `damages` array вЂ” Mana Void reports 0 there
                 * but has a named `damage` value. Taking the first named
                 * damage-ish value gives every ability a usable figure.
                 */
                specialValues: (a.special_values ?? [])
                  .filter((s) => s && Array.isArray(s.values_float) && s.values_float.length)
                  .map((s) => ({
                    name: s.name,
                    heading: s.heading_loc ?? '',
                    values: s.values_float,
                    isPercentage: !!s.is_percentage,
                  })),
              },
            ])
          ),
        };
      }
    } catch {
      /* keep going; constants act as the fallback */
    }
    done++;
    if (done % 25 === 0) process.stdout.write(`\r  вЂ¦${done}`);
    await sleep(300);
  }
  process.stdout.write('\r');

  await fs.mkdir(path.dirname(VALVE_STATS_FILE), { recursive: true });
  await fs.writeFile(VALVE_STATS_FILE, JSON.stringify(out, null, 1));
  console.log(`  вњ“ Valve stats for ${Object.keys(out).length} heroes`);
  return out;
}

/* ------------------------------------------------------------------ heroes */

function stripNpcPrefix(npcName) {
  return npcName.replace(/^npc_dota_hero_/, '');
}

/**
 * Merges Valve's authoritative numbers over the constants.
 * Valve wins wherever it publishes a clean value; anything it omits or reports
 * as an average (armor) keeps the constants value.
 */
function buildStats(raw, valve = {}) {
  const pick = (valveValue, constantValue) =>
    valveValue == null || Number.isNaN(valveValue) ? constantValue : valveValue;

  const primaryAttribute = raw.primary_attr; // 'str' | 'agi' | 'int' | 'all'
  const isUniversal = primaryAttribute === 'all';

  const baseStr = pick(valve.strBase, raw.base_str);
  const baseAgi = pick(valve.agiBase, raw.base_agi);
  const baseInt = pick(valve.intBase, raw.base_int);
  const strGain = pick(valve.strGain, raw.str_gain);
  const agiGain = raw.agi_gain;
  const intGain = raw.int_gain;

  // Universal heroes ('all') grow in all three attributes, so their headline
  // numbers are the average of the three.
  const avg3 = (a, b, c) => Math.round(((a + b + c) / 3) * 10) / 10;
  const attrOf = (base) =>
    primaryAttribute === 'str'
      ? baseStr
      : primaryAttribute === 'agi'
        ? baseAgi
        : primaryAttribute === 'int'
          ? baseInt
          : avg3(baseStr, baseAgi, baseInt);

  const primaryAttributeValue = attrOf(baseStr);
  const primaryAttributeGrowth = attrOf(strGain);

  // Valve publishes attack damage as weapon damage plus the hero's primary
  // attribute, which is what players see in game. Universal heroes get no such
  // bonus, and Valve's damage for them is the bare weapon figure.
  const weaponDamage = raw.base_attack_min != null
    ? Math.round((raw.base_attack_min + raw.base_attack_max) / 2)
    : null;
  const attackDamage = isUniversal
    ? weaponDamage
    : weaponDamage == null
      ? null
      : weaponDamage + primaryAttributeValue;

  return {
    primaryAttribute, // 'str' | 'agi' | 'int' | 'all'
    attackType: raw.attack_type, // 'Melee' | 'Ranged'
    roles: raw.roles ?? [],
    baseHealth: raw.base_health,
    baseArmor: raw.base_armor, // Valve publishes an average here; constants win.
    baseMana: raw.base_mana,
    baseStr,
    baseAgi,
    baseInt,
    strGain,
    agiGain,
    intGain: raw.int_gain,
    attackDamage,
    weaponDamage,
    attackRange: pick(valve.attackRange, raw.attack_range),
    attackRate: pick(valve.attackRate, raw.attack_rate),
    moveSpeed: pick(valve.moveSpeed, raw.move_speed),
    legs: raw.legs,
    projectileSpeed: raw.projectile_speed,
    primaryAttributeValue,
    primaryAttributeGrowth,
    /**
     * Level-1 health pool, i.e. the number a player sees on a fresh hero.
     *
     * Valve publishes it directly as max_health, which is what we prefer. The
     * fallback is base_health + 20 * base_str: since the 7.40-era health rework
     * base_health is 200 for every hero and strength is worth a fixed 20 HP, so
     * that expression reproduces Valve's max_health for the current roster.
     *
     * Strength can legitimately be 0 (Medusa is agility-based), which yields
     * the flat base health pool.
     */
    health: pick(valve.maxHealth, raw.base_health + 20 * baseStr),
    /**
     * Level-1 armor, i.e. the number on a fresh hero's stat sheet.
     *
     * `base_armor` on its own is a negative figure for 17 heroes (Mirana, Viper,
     * Centaur Warrunner, Skywrath Mage and others), which looks like a bug in
     * the quiz but is Valve's raw constant: the game adds the primary
     * attribute's contribution on top of it, and never displays the base alone.
     * So the constant stays for reference and this derived value is what the
     * game shows and what the stats mode compares.
     *
     * Strength and agility each grant 0.7 armor per point; intelligence grants
     * none. Universal heroes grow in all three, so only their two relevant
     * attributes count.
     */
    armor: Math.round(
      (raw.base_armor +
        0.7 * (isUniversal ? baseStr + baseAgi : primaryAttributeValue)) * 10
    ) / 10,
  };
}

/**
 * Picks the damage figure a player would actually see for an ability.
 *
 * The flat `damages` array is authoritative when it is non-zero. Otherwise the
 * number lives in a named value.
 *
 * "Per" values are deliberately skipped: `mana_void_damage_per_mana` is 1, but
 * it is a rate, not the damage. Mana Void's real damage scales with whatever
 * mana the target has left, so it has no static figure and is reported as null
 * rather than a misleading 1.
 */
function extractDamage(v) {
  const flat = (v.damages ?? []).filter((n) => typeof n === 'number' && n !== 0);
  if (flat.length) return flat[flat.length - 1];

  const named = (v.specialValues ?? []).find((s) => {
    if (!/damage/i.test(s.name)) return false;
    if (/_per_|per_|_rate|_percent/.test(s.name)) return false;
    return s.values.some((n) => typeof n === 'number' && n !== 0);
  });
  if (!named) return null;

  const values = named.values.filter((n) => typeof n === 'number' && n !== 0);
  return values.length ? values[values.length - 1] : null;
}

/**
 * The constants report an ability's targeting as either a bare string
 * ("Passive", "Point Target") or an array (["No Target","Instant Cast"],
 * "Passive,Hidden"). Only the passive marking matters here.
 */
function isPassiveBehavior(behavior) {
  if (behavior == null) return false;
  const parts = Array.isArray(behavior) ? behavior : String(behavior).split(',');
  return parts.some((p) => p.trim().toLowerCase() === 'passive');
}

async function fetchHeroes() {
  console.log('В· fetching constants (heroes.json, abilities.json)вЂ¦');
  const [heroesRaw, abilitiesRaw] = await Promise.all([
    getJson(`${CONSTANTS_BASE}/heroes.json`),
    getJson(`${CONSTANTS_BASE}/abilities.json`),
  ]);

  const valveStats = await syncValveStats(heroesRaw, { refresh: has('--refresh-valve') });
  const brokenImages = await loadBrokenImages();
  const wideArt = await loadWideArt();
  const loadingScreens = await loadLoadingScreens();
  // Hand-maintained race table; see RACES_FILE.
  const races = JSON.parse(await fs.readFile(RACES_FILE, 'utf8'));

// Group abilities by the hero they belong to. An ability id is always
  // `<hero_internal_name>_<rest>`, and the hero part may itself contain
  // underscores (phantom_lancer_in_ja) or be a single word (antimage_blur),
  // so ownership has to be resolved by prefix match against the known heroes
  // rather than by counting words.
  //
  // A few heroes don't follow their own npc suffix: Sand King is
  // `npc_dota_hero_sand_king` but every one of his abilities is `sandking_*`.
  const ABILITY_PREFIX_ALIASES = {
    sand_king: 'sandking',
  };

  /** Maps an ability-id prefix back to the hero key used in the output. */
  const ownerAliases = new Map(
    Object.entries(ABILITY_PREFIX_ALIASES).map(([heroKey, prefix]) => [prefix, heroKey])
  );

  const abilityPrefixes = Object.values(heroesRaw)
    .filter((h) => h.localized_name)
    .map((h) => stripNpcPrefix(h.name))
    .flatMap((h) => [h, ABILITY_PREFIX_ALIASES[h]].filter(Boolean))
    .sort((a, b) => b.length - a.length); // longest first so prefixes don't overlap

  const abilitiesByHero = new Map();
  const unattributed = [];

  for (const [id, ability] of Object.entries(abilitiesRaw)) {
    // Innate/ability-granted variants (countershield_ally, antimage_mana_thirst,
    // вЂ¦) are noise for a "name this hero's ability" clue.
    if (/(^|_)(ally|hidden|boss|creep|summon)/.test(id)) continue;
    if (!ability.dname) continue;

    const prefix = abilityPrefixes.find((h) => id === h || id.startsWith(`${h}_`));
    const owner = prefix ? (ownerAliases.get(prefix) ?? prefix) : null;
    if (!owner) {
      unattributed.push(id);
      continue;
    }

    if (!abilitiesByHero.has(owner)) abilitiesByHero.set(owner, []);
    const image = ability.img ? `${CDN}${ability.img.split('?')[0]}` : null;
    abilitiesByHero.get(owner).push({
      id,
      name: ability.dname,
      description: ability.desc ?? null,
      behavior: ability.behavior ?? null,
      damageType: ability.dmg_type ?? null,
      isPassive: ability.behavior === 'Passive',
      isUltimate: ability.behavior === 'Ultimate',
      image,
    });
  }

  const heroes = Object.values(heroesRaw)
    .filter((h) => h.localized_name)
.map((h) => {
      const internal = stripNpcPrefix(h.name);
      const valve = valveStats[h.localized_name] ?? {};
      const valveAbilities = valve.abilities ?? {};

      // Join Valve's per-level numbers onto each ability from the constants.
      // Valve is authoritative for ultimates, Aghanim's upgrades and the
      // numeric values, so it wins wherever it has data.
      const abilities = (abilitiesByHero.get(internal) ?? []).map((ability) => {
        const v = valveAbilities[ability.id] ?? {};
        const pickArr = (arr) => (Array.isArray(arr) && arr.length ? arr : null);
        const isPassive = isPassiveBehavior(ability.behavior);
        const isUltimate = v.isUltimate ?? false;
        return {
          ...ability,
          // Drop icon references that are known to 404, so the UI renders a
          // fallback instead of an empty box.
          image: ability.image && brokenImages.has(ability.image) ? null : ability.image,
          /**
           * Russian rules text owned by the Valve feed, not the constants'
           * English `desc`. When Valve has none the ability is left without a
           * description rather than falling back to English, so the two prose
           * modes stay entirely in Russian (they drop it from their pools).
           */
          description: v.description ?? null,
          // `behavior` in the constants is the targeting type ("Point Target",
          // ["Unit Target","AOE"], вЂ¦), which means nothing to a player. The
          // three states below are what the game itself labels an ability.
          kind: isUltimate ? 'ultimate' : isPassive ? 'passive' : 'active',
          isPassive,
          isUltimate,
          displayName: v.name ?? ability.name,
          maxLevel: v.maxLevel ?? null,
          cooldowns: pickArr(v.cooldowns),
          manaCosts: pickArr(v.manaCosts),
          damages: pickArr(v.damages),
          durations: pickArr(v.durations),
          castRanges: pickArr(v.castRanges),
          upgradedByScepter: v.upgradedByScepter ?? false,
          upgradedByShard: v.upgradedByShard ?? false,
          damageValue: extractDamage(v),
          specialValues: v.specialValues ?? null,
        };
      });

      return {
        id: h.id,
        internal,
        name: h.localized_name,
        // Fandom page title is the localized name for virtually every hero;
        // the few that differ are patched in via PAGE_ALIASES.
        wikiPage: h.localized_name,
        image: `${CDN}${h.img.split('?')[0]}`,
        icon: `${CDN}${h.icon.split('?')[0]}`,
// Wide artwork Valve publishes, kept as a clue for the portrait-style mode
        // and as a fallback when a hero has no loading screen at all.
        wideImage: wideArt[internal] ?? null,
        // Real in-game loading screen from the Dota 2 wiki, hotlinked. Absent
        // for 14 heroes who only have screens shared with other heroes, or none
        // of their own; the mode skips them rather than showing a substitute.
        loadingScreen: loadingScreens[internal]?.url ?? null,
        loadingScreenWidth: loadingScreens[internal]?.width ?? null,
        loadingScreenHeight: loadingScreens[internal]?.height ?? null,
        stats: { ...buildStats(h, valve), race: races[internal] ?? 'Unknown' },
        abilities,
        quotes: [],
        releasedDate: null,
        releaseYear: null,
        addedInPatch: null,
      };
    })
    .sort((a, b) => a.id - b.id);

  console.log(`  вњ“ ${heroes.length} heroes, ${heroes.reduce((n, h) => n + h.abilities.length, 0)} abilities`);
  const withNone = heroes.filter((h) => h.abilities.length === 0).map((h) => h.name);
  if (withNone.length) console.log(`  ! no abilities matched for: ${withNone.join(', ')}`);
  if (unattributed.length) console.log(`  В· ${unattributed.length} ability ids matched no hero`);
  const numbered = heroes.reduce(
    (n, h) => n + h.abilities.filter((a) => a.cooldowns || a.damages || a.manaCosts).length,
    0
  );
  const ults = heroes.reduce((n, h) => n + h.abilities.filter((a) => a.isUltimate).length, 0);
  console.log(`  вњ“ ${numbered} abilities with numbers, ${ults} ultimates identified`);
  return heroes;
}

/* ------------------------------------------------------------------ quotes */

/**
 * Wiki page titles that don't match localized_name. Keys are compared
 * lowercased + stripped of punctuation.
 */
const PAGE_ALIASES = {
  natureprophet: 'NatureвЂ™s Prophet',
  'queenofpain': 'Queen of Pain',
  'wraithking': 'Wraith King',
  'outworlddestroyer': 'Outworld Destroyer',
  'antimage': 'Anti-Mage',
  'naturesprophet': 'NatureвЂ™s Prophet',
  'magnataur': 'Magnus',
  'outworlddevourer': 'Outworld Destroyer',
  'treantprotector': 'Treant Protector',
  'centaurwarrunner': 'Centaur Warrunner',
  'shadowfiend': 'Shadow Fiend',
  'nevermore': 'Shadow Fiend',
};

function wikiPageFor(hero) {
  const alias = PAGE_ALIASES[hero.internal];
  if (alias) return alias;
  return hero.name;
}

/** Fandom's current title normalization ("Anti Mage" -> "Anti-Mage"). */
function toTitleCase(name) {
  return name
    .split(/\s+/)
    .map((w) =>
      w
        .split('-')
        .map((p) => (p.length <= 2 ? p.toUpperCase() : p[0].toUpperCase() + p.slice(1).toLowerCase()))
        .join('-')
    )
    .join(' ');
}

async function wikiApi(params) {
  const url = `${WIKI_API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  return getJson(url);
}

/** Pulls `| releasedate = 2010-11-01;Alpha` out of the hero infobox. */
function parseReleaseDate(wikitext) {
  const m = wikitext.match(/\|\s*releasedate\s*=\s*([^\n|}]+)/i);
  if (!m) return null;
  const datePart = m[1].split(';')[0].trim();
  const iso = datePart.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const loose = datePart.match(/^(\d{4})/);
  if (iso) return { iso: iso[0], year: Number(iso[1]) };
  if (loose) return { iso: null, year: Number(loose[1]) };
  return null;
}

async function fetchReleaseDates(heroes, { concurrency = 6 } = {}) {
  console.log(`В· fetching release dates for ${heroes.length} heroes (concurrency ${concurrency})вЂ¦`);
  let done = 0;
  let withDate = 0;
  const failures = [];

  const queue = [...heroes];

  async function worker() {
    while (queue.length) {
      const hero = queue.shift();
      const page = toTitleCase(wikiPageFor(hero));

      try {
        const res = await wikiApi({ action: 'parse', page, prop: 'wikitext' });
        const date = parseReleaseDate(res?.parse?.wikitext ?? '');
        if (date) {
          hero.releasedDate = date.iso;
          hero.releaseYear = date.year;
          withDate++;
        }
      } catch (err) {
        failures.push(`${hero.name}: ${err.message}`);
      }

      done++;
      if (done % 10 === 0 || done === heroes.length) {
        process.stdout.write(`\r  вЂ¦${done}/${heroes.length}`);
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, worker));
  process.stdout.write('\n');

  console.log(`  вњ“ release dates: ${withDate}/${heroes.length}`);
  if (failures.length) {
    console.log(`  ! ${failures.length} failures:`);
    for (const f of failures.slice(0, 12)) console.log(`    - ${f}`);
  }
  return heroes;
}

/* -------------------------------------------------------------------- main */

async function main() {
  let heroes;

  try {
    heroes = await fs.readFile(OUT_FILE, 'utf8').then(JSON.parse);
    console.log(`В· reusing cached stats for ${heroes.length} heroes`);
  } catch {
    heroes = null;
  }

  const fetched = await fetchHeroes();
  if (heroes) {
    // Preserve data owned by the other scripts (quotes) and the last-known
    // release date, so a stats refresh doesn't wipe them.
    const old = new Map(heroes.map((h) => [h.internal, h]));
    for (const h of fetched) {
      const prev = old.get(h.internal);
      if (prev) {
        h.quotes = prev.quotes ?? [];
        h.releasedDate = prev.releasedDate;
        h.releaseYear = prev.releaseYear;
      }
    }
  }
  heroes = fetched;

  await fetchReleaseDates(heroes);

  heroes.sort((a, b) => a.id - b.id);
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(heroes));

  const stats = await fs.stat(OUT_FILE);
  console.log(`\nвњ“ wrote ${heroes.length} heroes в†’ ${path.relative(ROOT, OUT_FILE)} (${(stats.size / 1024).toFixed(0)} KB)`);
}

main().catch((err) => {
  console.error(`\nвњ— ${err.message}`);
  process.exit(1);
});
