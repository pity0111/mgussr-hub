/**
 * Collects the wide hero artwork published on Valve's CDN and caches it.
 *
 * The real Dota 2 loading screens are in-game panoramas that Valve does not
 * publish, so a loading-screen clue is built from the wide illustration Valve
 * does publish for each hero at
 * /apps/dota2/images/dota_react/heroes/social/<name>.jpg.
 *
 * Coverage is measured rather than assumed: five heroes have no such artwork
 * and are recorded as missing, which keeps them out of the mode's pool.
 *
 * Usage: node scripts/fetch-wide-art.mjs [--refresh]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'wide-art.json');

const BASE = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/social';
const UA = 'Mozilla/5.0';
const CONCURRENCY = 12;
const refresh = process.argv.includes('--refresh');

const heroes = JSON.parse(
  await fs.readFile(path.join(ROOT, 'src', 'data', 'heroes.json'), 'utf8')
);

async function loadCache() {
  if (refresh) return null;
  try {
    const cached = JSON.parse(await fs.readFile(OUT_FILE, 'utf8'));
    console.log(`· using cached wide art for ${Object.keys(cached).length} heroes`);
    return cached;
  } catch {
    return null;
  }
}

async function check(hero) {
  const url = `${BASE}/${hero.internal}.jpg`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': UA, Range: 'bytes=0-1' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20000),
    });
    return res.ok ? [hero.internal, url] : null;
  } catch {
    return null;
  }
}

let art = await loadCache();

if (!art) {
  console.log(`· probing ${heroes.length} heroes for wide artwork…`);
  const entries = [];
  let done = 0;

  for (let i = 0; i < heroes.length; i += CONCURRENCY) {
    const results = await Promise.all(heroes.slice(i, i + CONCURRENCY).map(check));
    for (const r of results) if (r) entries.push(r);
    done += Math.min(CONCURRENCY, heroes.length - i);
    process.stdout.write(`\r  …${done}/${heroes.length}`);
  }
  process.stdout.write('\r');

  art = Object.fromEntries(entries);
  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, JSON.stringify(art, null, 1));
}

const missing = heroes.filter((h) => !art[h.internal]).map((h) => h.name);
const pct = Math.round((Object.keys(art).length / heroes.length) * 100);
console.log(`\n✓ широкий арт: ${Object.keys(art).length}/${heroes.length} (${pct}%)`);
if (missing.length) console.log(`  без арта: ${missing.join(', ')}`);