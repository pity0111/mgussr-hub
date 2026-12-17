/**
 * Collects one real loading-screen image URL per hero from the Dota 2 wiki.
 *
 * Valve publishes these images nowhere, and they are not one per hero in the
 * game files either — only 86 of 127 heroes have a personal screen there. The
 * wiki is the better source: 110 heroes have full-size 16:9 art.
 *
 * Enumeration walks the wiki's category tree, because the search API on this
 * wiki returns nothing for `insource:"Loading Screen"`.
 *
 * Two things this script is careful about:
 *
 * 1. Shared screens. Many heroes fall back to one screen showing several heroes
 *    at once ("Mini Heroes Loading Screen" covers 18 of them). For a quiz that
 *    image is useless as a clue — it would be identical for every hero in the
 *    group — so those heroes are recorded as unavailable instead.
 *
 * 2. Hotlinking. The wiki serves images from static.wikia.nocookie.net with a
 *    Referer filter: a request from an outside site gets back a 1.9 KB
 *    placeholder. images.wikia.com serves the same paths without that filter,
 *    so browser-side URLs are rewritten to it.
 *
 * Usage:
 *   node scripts/fetch-loadingscreens.mjs            # use cache
 *   node scripts/fetch-loadingscreens.mjs --refresh  # re-fetch from the wiki
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'loadingscreens.json');

const WIKI_API = 'https://dota2.fandom.com/api.php';
const HERO_CATEGORY = 'Category:Loading Screens with heroes';
const UA = 'dota-guesser/1.0 (personal quiz; loading-screen metadata fetch)';
const PAUSE_MS = 400;

const refresh = process.argv.includes('--refresh');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const heroes = JSON.parse(
  await fs.readFile(path.join(ROOT, 'src', 'data', 'heroes.json'), 'utf8')
);

/* ------------------------------------------------------------------ fetch */

async function api(params, tries = 4) {
  const url = `${WIKI_API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Accept: 'application/json' },
        signal: AbortSignal.timeout(30000),
      });
      if (res.status === 429) {
        if (i === tries - 1) throw new Error('429');
        await sleep(2000 * 2 ** i);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (i === tries - 1) throw err;
      await sleep(800 * 2 ** i);
    }
  }
  throw new Error('unreachable');
}

/** Normalises a hero name for comparison against the wiki's category naming. */
const flat = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/* ------------------------------------------------------------- enumeration */

/** Hero categories, e.g. "Category:Loading Screens with Zeus". */
async function heroCategories() {
  const res = await api({
    action: 'query',
    list: 'categorymembers',
    cmtitle: HERO_CATEGORY,
    cmlimit: 500,
  });
  return (res.query?.categorymembers ?? []).map((m) => m.title);
}

/** Pages inside one hero category. */
async function pagesInCategory(title) {
  const res = await api({
    action: 'query',
    list: 'categorymembers',
    cmtitle: title,
    cmlimit: 500,
  });
  return (res.query?.categorymembers ?? []).map((m) => m.title);
}

/** Wikitext of a page. */
async function wikitext(title) {
  const res = await api({ action: 'parse', page: title, prop: 'wikitext' });
  return res.parse?.wikitext ?? '';
}

/** Direct URLs for up to 50 File: titles at once. */
async function imageInfo(titles) {
  if (!titles.length) return {};
  const res = await api({
    action: 'query',
    titles: titles.join('|'),
    prop: 'imageinfo',
    iiprop: 'url|size|mime',
  });
  const out = {};
  for (const page of Object.values(res.query?.pages ?? {})) {
    if (page.missing) continue;
    const info = page.imageinfo?.[0];
    if (info?.url) out[page.title] = info;
  }
  return out;
}

/* --------------------------------------------------------------- parsing */

function fieldValue(wikitext, key) {
  const m = wikitext.match(new RegExp(`\\|\\s*${key}\\s*=\\s*([^\\n|}]+)`, 'i'));
  return m ? m[1].trim() : null;
}

/**
 * Heroes the screen is actually meant for, from `| based on =`.
 * The field is comma-separated and routinely lists a whole roster.
 */
function heroesOnPage(wikitext) {
  const raw = fieldValue(wikitext, 'based on');
  if (!raw) return [];
  return raw
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Normalises a file reference to a bare name with an image extension.
 *
 * The wiki is inconsistent: the `image` field holds `Cosmetic icon Some Name`
 * with no `File:` prefix and no extension, gallery blocks sometimes carry a
 * `File:` prefix, and explicit links carry both. Without this, the infobox
 * render is dropped entirely and `File:File:` lookups get built.
 */
function normaliseFileName(raw) {
  let name = String(raw ?? '').trim();
  name = name.replace(/^File:\s*/i, '');
  name = name.split('|')[0].trim();
  if (!name) return null;
  if (!/\.(png|jpe?g)$/i.test(name)) name += '.png';
  return name;
}

/**
 * Candidate File: titles on the page, best first.
 *
 * Images come from two places, and only one of them uses wiki link syntax:
 *
 *   <gallery>
 *   Elemental Realms Loading Screen 16x9.png|<center>16:9</center>
 *   </gallery>
 *
 * Full-width art in a known aspect ratio beats the infobox render, and 16:9 beats
 * the other ratios because it crops best for a wide clue. Many pages reference
 * 16x9/16x10/4x3 that do not exist as files (redlinks), which leaves only the
 * infobox render — still a real loading screen, just smaller, so it stays usable.
 */
function candidateFiles(wikitext) {
  const names = [];

  for (const block of wikitext.matchAll(/<gallery[^>]*>([\s\S]*?)<\/gallery>/gi)) {
    for (const line of block[1].split('\n')) {
      const name = normaliseFileName(line);
      if (name) names.push(name);
    }
  }

  for (const m of wikitext.matchAll(/\[\[File:([^\]|]+)/gi)) {
    const name = normaliseFileName(m[1]);
    if (name) names.push(name);
  }

  const infoboxImage = fieldValue(wikitext, 'image');
  if (infoboxImage) {
    const name = normaliseFileName(infoboxImage);
    if (name) names.push(name);
  }

  const score = (name) => {
    const n = name.toLowerCase();
    if (/_small\b/.test(n)) return -1;
    if (/16x9/.test(n)) return 5;
    if (/16x10/.test(n)) return 4;
    if (/4x3/.test(n)) return 3;
    if (/cosmetic_icon/.test(n)) return 1;
    return 2;
  };

  const seen = new Set();
  return names
    .filter((n) => {
      const key = n.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map((n) => ({ n, s: score(n) }))
    .filter((c) => c.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((c) => `File:${c.n}`);
}

/** nocookie filters by Referer; images.wikia.com does not. */
function hotlinkable(url) {
  return url.replace('https://static.wikia.nocookie.net/', 'https://images.wikia.com/');
}

/* ------------------------------------------------------------------ main */

async function main() {
  if (!refresh) {
    try {
      const cached = JSON.parse(await fs.readFile(OUT_FILE, 'utf8'));
      console.log(`· кэш: ${Object.keys(cached).length} героев`);
      return;
    } catch {
      console.log('· кэша нет, обхожу вики…');
    }
  }

  const categories = await heroCategories();
  console.log(`категорий героев: ${categories.length}\n`);

  // Category title -> hero(s). The category name is authoritative for which
  // hero the screens belong to.
  const categoryToHero = new Map();
  for (const title of categories) {
    const after = title.replace(/^Category:Loading Screens with /i, '').trim();
    if (!after) continue;
    for (const hero of heroes) {
      if (flat(after) === flat(hero.name)) categoryToHero.set(title, hero);
    }
  }
  console.log(`сопоставлено с ростером: ${categoryToHero.size}\n`);

  const result = {};
  let done = 0;
  let total = 0;
  const queue = [...categoryToHero.entries()];
  total = queue.length;

  for (const [category, hero] of queue) {
    let pages = [];
    try {
      pages = await pagesInCategory(category);
    } catch {
      /* category read failed; hero just gets skipped */
    }
    await sleep(PAUSE_MS);
    done++;
    if (done % 20 === 0) process.stdout.write(`\r  …${done}/${total} героев`);

    // Prefer a screen that is exclusive to this hero.
    let chosen = null;

    for (const page of pages) {
      let text;
      try {
        text = await wikitext(page);
      } catch {
        continue;
      }
      await sleep(PAUSE_MS);

      const onPage = heroesOnPage(text);
      const exclusive = onPage.length === 1 && flat(onPage[0]) === flat(hero.name);
      if (!exclusive) continue; // shared screen: useless as a clue

      const candidates = candidateFiles(text);
      if (!candidates.length) continue;

      let info;
      try {
        info = await imageInfo(candidates.slice(0, 4));
      } catch {
        continue;
      }
      await sleep(PAUSE_MS);

      for (const file of candidates.slice(0, 4)) {
        const meta = info[file];
        if (!meta) continue; // redlink
        chosen = {
          url: hotlinkable(meta.url),
          width: meta.width,
          height: meta.height,
          mime: meta.mime,
          page,
          file: file.slice(5),
          shared: false,
        };
        break;
      }
      if (chosen) break;
    }

    if (chosen) {
      result[hero.internal] = chosen;
      delete result[`${hero.internal}__shared`];
    }
  }
  process.stdout.write('\r');

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(result, null, 1));

  const got = Object.keys(result).length;
  const missing = heroes.filter((h) => !result[h.internal]);
  const pct = Math.round((got / heroes.length) * 100);
  console.log(`\n✓ экранов: ${got}/${heroes.length} (${pct}%)`);
  console.log(`  без экрана (${missing.length}): ${missing.map((h) => h.name).join(', ')}`);
  console.log(`  файл: ${path.relative(ROOT, OUT_FILE)}`);
}

main().catch((err) => {
  console.error(`\n✗ ${err.message}`);
  process.exit(1);
});
