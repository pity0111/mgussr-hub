/**
 * Collects Russian voice lines for every hero from the Russian Dota 2 wiki.
 *
 * The English wiki's `/Responses` pages are already used by fetch-data.mjs, but
 * they only yield English text and the first section (the spawn "Loadout"
 * barks). This script targets the Russian wiki instead, where the same pages
 * exist at `<Hero>/Реплики` and carry:
 *
 *   - the line text in Russian;
 *   - the context as a Russian section heading (Передвижение, Атака, …), which
 *     is what the mode shows as a caption;
 *   - for lines aimed at a specific hero, a `{{Hero icon|Name|16px}}` marker,
 *     which becomes `target` (the hero the line is spoken *to*).
 *
 * The result is written back into src/data/heroes.json, replacing `quotes`.
 * Everything else in that file is left untouched.
 *
 * Usage:
 *   node scripts/fetch-quotes.mjs            # fetch and write
 *   node scripts/fetch-quotes.mjs --dry      # fetch, report, don't write
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const HEROES_FILE = path.join(ROOT, 'src', 'data', 'heroes.json');
/** English -> Russian map for the heroes the RU wiki left untranslated. */
const TRANSLATIONS_FILE = path.join(ROOT, 'src', 'data', 'quote-en-ru.json');

const RU_API = 'https://dota2.fandom.com/ru/api.php';
const CATEGORY = 'Категория:Реплики';
const UA = 'dota-guesser/1.0 (personal quiz; russian voice lines)';

/** The quiz test asserts every line fits this; multi-sentence barks are dropped. */
const MAX_LEN = 120;
/** Lines kept per hero. Only the first few are ever revealed. */
const MAX_QUOTES = 12;
const CONCURRENCY = 6;
const PAUSE_MS = 120;

const dry = process.argv.includes('--dry');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Case/punctuation/space-insensitive key, matching the app's hero store. */
const flat = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Heroes whose Russian page uses a different title than `localized_name`.
 * Keys are hero internal names.
 */
const PAGE_ALIASES = {
  obsidian_destroyer: 'Outworld Destroyer',
};

const heroes = JSON.parse(await fs.readFile(HEROES_FILE, 'utf8'));
const translations = JSON.parse(await fs.readFile(TRANSLATIONS_FILE, 'utf8'));

/* ------------------------------------------------------------------ wiki */

async function api(params, tries = 4) {
  const url = `${RU_API}?${new URLSearchParams({ format: 'json', formatversion: '2', ...params })}`;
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
      await sleep(700 * 2 ** i);
    }
  }
  throw new Error('unreachable');
}

/* --------------------------------------------------------------- parsing */

/**
 * The RU wiki translated only ~74 of the 127 heroes, leaving the rest with
 * English barks under Russian headings. Anything without a Cyrillic letter is
 * run through the hand-written EN->RU map; untranslatable proper nouns pass
 * through untouched.
 */
function translate(text) {
  if (/[а-яА-ЯёЁ]/.test(text)) return text;
  return translations[text] ?? text;
}

/** Strips wiki markup down to the human-readable text. */
function cleanText(raw) {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
    .replace(/'''?/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Reads the bullet lines of a Responses page.
 *
 * Each bullet is `* <sm2>file.mp3</sm2> … optional {{Hero icon|Name}} … text`.
 * Any number of leading <sm2> groups may appear, so they are skipped as a run.
 */
function parsePage(wikitext) {
  const out = [];
  let section = '';
  for (const line of wikitext.split('\n')) {
    const heading = line.match(/^==+\s*(.+?)\s*==+$/);
    if (heading) {
      section = cleanText(heading[1]);
      continue;
    }
    // The audio filename sits in a leading run of <sm2> (usually) or <ab> (a
    // few pages, e.g. Ringmaster) tags; skip any number of them.
    const m = line.match(/^\*\s*(?:<(?:sm2|ab)>[^<]*<\/(?:sm2|ab)>\s*)*(.+?)\s*$/i);
    if (!m) continue;

    let body = m[1];
    // A few pages list the file as plain text rather than in a tag, which leaks
    // the filename ("vo_ringmaster_..._01.mp3 Go on, show me a trick").
    body = body.replace(/^[\w.\-]+\.mp3\s*/i, '');
    const targetMatch = body.match(/\{\{\s*Hero icon\s*\|\s*([^|}]+)/i);
    const targetName = targetMatch ? targetMatch[1].trim() : null;
    body = body.replace(/\{\{\s*Hero icon\s*\|[^}]*\}\}/gi, '');

    const text = translate(cleanText(body));
    if (!text) continue;
    out.push({ text, section: section || 'Реплики', targetName });
  }
  return out;
}

/**
 * Barks shared by so many heroes they identify nobody.
 *
 * The wiki records each hero's whole line list, and a handful of stock lines —
 * "Charge!", "Bloody idiot!" — sit in dozens of pages. They are the first thing
 * the mode would otherwise show for almost any answer, which is exactly what
 * makes a quote guess feel arbitrary. Matching is on the punctuation-stripped,
 * case-folded text, so "Паршивый маг." and "Паршивый маг!" are one entry.
 *
 * Lines aimed at a specific hero are exempt: those are specific by construction.
 */
const STOCK_LINES = new Set(
  [
    'в атаку',
    'сраный волшебник',
    'хренов маг',
    'паршивый маг',
    'паршивый волшебник',
    'поганый колдун',
    'проклятый маг',
    'ублюдок',
    'тупое чудовище',
    'идиот',
    'глупый',
    'полный идиот',
    'назад',
    'вперед',
    'получайте',
    'время',
    'в атаку уже',
    'за мной',
    'в мою пользу',
    'смотрите',
    'кто там',
    'сюда',
    'что за шум',
    'уходим',
    'бей',
    'руби',
    'вперед враг',
  ].map((s) => s.toLowerCase())
);

/** True for a line shared by enough heroes that it says nothing about which. */
function isStock(text, sharedCount) {
  if (sharedCount >= 3) return true;
  const bare = text.replace(/[.!?,;:—–-]+$/g, '').trim().toLowerCase();
  return STOCK_LINES.has(bare);
}

/**
 * Drops lines that would spoil the answer or read as noise.
 *
 * A one-word line ("Да.") can't be masked gradually, a hero's own name hands
 * over the answer, and laughter/screams carry no clue.
 */
function isUseful(text, heroName) {
  if (/\.mp3$/i.test(text) || /File:|Image:|\{\{/.test(text)) return false;
  if (text.length < 6 || text.length > MAX_LEN) return false;

  const bare = text.replace(/[.!?,;:—–-]+$/g, '').trim();
  if (!bare) return false;
  // The hero's own name, on its own, is the answer spelled out.
  if (flat(bare) === flat(heroName)) return false;
  // Needs two words so masking has something to hide.
  if (!/\s/.test(bare)) return false;
  // Screams and laughter: little text, mostly punctuation.
  if (text.replace(/[^a-zA-Zа-яА-ЯёЁ]/g, '').length < 6) return false;

  return true;
}

/**
 * Picks the lines the mode will actually show: a spread of generic barks
 * (walking, attacking, …) interleaved with the lines aimed at a rival or ally,
 * so a directed line with its target icon is guaranteed to surface early.
 */
function curate(lines, hero, heroByFlat) {
  const seen = new Set();
  const usable = [];
  for (const line of lines) {
    const key = line.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isUseful(line.text, hero.name)) continue;
    let target = line.targetName ? heroByFlat.get(flat(line.targetName)) ?? null : null;
    // Some pages mark the hero's own icon (e.g. select barks); that is not an
    // addressee, so treat it as a plain line.
    if (target === hero.internal) target = null;
    usable.push({ text: line.text, section: line.section, target });
  }

  const generic = new Map(); // section -> lines without a target
  const directed = [];
  for (const q of usable) {
    if (q.target) directed.push(q);
    else {
      if (!generic.has(q.section)) generic.set(q.section, []);
      generic.get(q.section).push(q);
    }
  }

  const chosen = [];
  const picked = new Set();
  const take = (q) => {
    if (!q || picked.has(q.text)) return;
    picked.add(q.text);
    chosen.push(q);
  };
  const takeGeneric = (sections) => {
    for (const s of sections) {
      const arr = generic.get(s);
      while (arr?.length) {
        const q = arr.shift();
        if (!picked.has(q.text)) return take(q);
      }
    }
  };
  let di = 0;
  const takeDirected = () => {
    while (di < directed.length) {
      const q = directed[di++];
      if (!picked.has(q.text)) return take(q);
    }
  };

  takeGeneric(['Передвижение']);
  takeDirected();
  takeGeneric(['Атака']);
  takeDirected();
  takeGeneric(['Снаряжение', 'Появление']);
  takeGeneric(['Убийство врага']);
  takeGeneric(['Начало битвы', 'Стадия планирования']);
  takeGeneric(['Смерть', 'Возрождение']);
  takeDirected();
  takeGeneric(['Разное', 'Редкие фразы', 'Реплики в чате']);

  // Pad with whatever is left, generic first so directed lines stay a minority.
  for (const q of usable) {
    if (chosen.length >= MAX_QUOTES) break;
    if (!q.target) take(q);
  }
  for (const q of usable) {
    if (chosen.length >= MAX_QUOTES) break;
    take(q);
  }

  return chosen;
}

/* ------------------------------------------------------------------ main */

const cat = await api({ action: 'query', list: 'categorymembers', cmtitle: CATEGORY, cmlimit: '500' });
const allTitles = (cat.query?.categorymembers ?? []).map((m) => m.title);
/**
 * The category also holds announcer packs, couriers and event pages whose
 * titles start with Russian words ("Набор комментаторов: Lina"). `flat()` drops
 * Cyrillic, which would make such a title collide with the hero of the same
 * Latin name — so only pages whose title before "/Реплики" is pure ASCII (an
 * actual hero name) are treated as hero pages.
 */
const heroTitles = allTitles.filter((t) => /^[\x20-\x7e]+\/Реплики$/.test(t));
const titleByFlat = new Map(heroTitles.map((t) => [flat(t.replace(/\/Реплики$/, '')), t]));
console.log(`· RU pages in category: ${allTitles.length} (${heroTitles.length} hero pages)`);

const heroByFlat = new Map(heroes.map((h) => [flat(h.name), h.internal]));

function titleFor(hero) {
  for (const name of [hero.name, PAGE_ALIASES[hero.internal]].filter(Boolean)) {
    const title = titleByFlat.get(flat(name));
    if (title) return title;
  }
  return null;
}

const targets = heroes
  .map((hero) => ({ hero, title: titleFor(hero) }))
  .filter((t) => t.title);
console.log(`· matched ${targets.length}/${heroes.length} heroes to a RU page\n`);

let done = 0;
let withQuotes = 0;
let withDirected = 0;
let total = 0;
const failures = [];

/**
 * Two passes, because the stock-line filter needs the whole roster.
 *
 * Deciding whether a bark is generic means knowing how many other heroes say it
 * too, which can't be known while pages are still being fetched. So the first
 * pass only fetches and parses, the second curates once every page is in hand.
 */
const parsed = new Map();

const queue = [...targets];
async function worker() {
  while (queue.length) {
    const { hero, title } = queue.shift();
    try {
      const res = await api({ action: 'parse', page: title, prop: 'wikitext' });
      parsed.set(hero.internal, parsePage(res?.parse?.wikitext ?? ''));
    } catch (err) {
      failures.push(`${hero.name}: ${err.message}`);
      parsed.set(hero.internal, []);
    }
    done++;
    if (done % 10 === 0 || done === targets.length) process.stdout.write(`\r  …${done}/${targets.length}`);
    await sleep(PAUSE_MS);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
process.stdout.write('\n');

/** How many heroes say each line, keyed by the punctuation-stripped text. */
const shareCount = new Map();
for (const lines of parsed.values()) {
  for (const key of new Set(lines.map((l) => l.text.toLowerCase()))) {
    shareCount.set(key, (shareCount.get(key) ?? 0) + 1);
  }
}

for (const { hero } of targets) {
  const lines = parsed.get(hero.internal) ?? [];
  const quotes = curate(
    lines.filter((l) => !isStock(l.text, shareCount.get(l.text.toLowerCase()) ?? 0)),
    hero,
    heroByFlat
  );
  hero.quotes = quotes;
  if (quotes.length) withQuotes++;
  if (quotes.some((q) => q.target)) withDirected++;
  total += quotes.length;
}

const noPage = heroes.filter((h) => !targets.some((t) => t.hero === h));
console.log(`✓ quotes: ${withQuotes}/${heroes.length} heroes, ${total} lines`);
console.log(`  with directed lines: ${withDirected}`);
if (noPage.length) console.log(`  no RU page (${noPage.length}): ${noPage.map((h) => h.name).join(', ')}`);
if (failures.length) {
  console.log(`  ! ${failures.length} failures:`);
  for (const f of failures.slice(0, 10)) console.log(`    - ${f}`);
}

if (dry) {
  console.log('\n· --dry: not writing heroes.json');
  const sample = heroes.find((h) => h.internal === 'lina');
  if (sample) console.log(JSON.stringify(sample.quotes.slice(0, 5), null, 1));
} else {
  await fs.writeFile(HEROES_FILE, JSON.stringify(heroes));
  console.log(`\n✓ wrote quotes into ${path.relative(ROOT, HEROES_FILE)}`);
}
