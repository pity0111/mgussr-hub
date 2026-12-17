/**
 * Verify hero stats against Valve's own hero feed (dota2.com).
 *
 * This is the most authoritative source available: it is Valve serving the
 * numbers straight out of the game, with no wiki curation in between. It also
 * exposes max_health directly, so the level-1 health figure no longer has to be
 * derived from a strength formula at all.
 *
 * Checks every hero we ship and reports where our constants disagree, so the
 * pipeline can be pointed at the better source.
 *
 * Usage: node scripts/verify-dota2com.mjs [resume]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, 'dota2com-audit.json');

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const REFERER = 'https://www.dota2.com/heroes';
const PAUSE_MS = 400;
const TIMEOUT_MS = 30000;
const RETRIES = 4;

const heroes = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'heroes.json'), 'utf8')
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': UA, Referer: REFERER, Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (res.status === 429) {
        if (attempt === RETRIES) throw new Error('429');
        await sleep(5000 * 2 ** attempt);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const first = json?.result?.data?.heroes?.[0];
      if (!first) throw new Error('empty payload');
      return first;
    } catch (err) {
      if (attempt === RETRIES) throw err;
      await sleep(2000 * 2 ** attempt);
    }
  }
  throw new Error('unreachable');
}

/** Rounds to the precision Valve publishes, so float noise doesn't trip checks. */
const round = (v, p = 3) => (v == null ? null : Number(Number(v).toFixed(p)));

let results = {};
if (process.argv.includes('resume') && fs.existsSync(OUT)) {
  results = JSON.parse(fs.readFileSync(OUT, 'utf8'));
  console.log(`resuming: ${Object.keys(results).length} already fetched`);
}
const save = () => fs.writeFileSync(OUT, JSON.stringify(results, null, 1));

const todo = heroes.filter((h) => !results[h.name]);
let done = 0;

for (const hero of todo) {
  try {
    const d = await fetchJson(
      `https://www.dota2.com/datafeed/herodata?language=english&hero_id=${hero.id}`
    );
    results[hero.name] = {
      id: d.id,
      name: d.name,
      str_base: d.str_base,
      agi_base: d.agi_base,
      int_base: d.int_base,
      str_gain: d.str_gain,
      armor: round(d.armor),
      movement_speed: d.movement_speed,
      max_health: d.max_health,
      max_mana: d.max_mana,
      attack_range: d.attack_range,
      damage_min: d.damage_min,
      damage_max: d.damage_max,
      attack_rate: round(d.attack_rate),
    };
  } catch (err) {
    results[hero.name] = { error: err.message };
  }

  done++;
  if (done % 20 === 0) process.stdout.write(`  ${done}/${todo.length}\n`);
  save();
  await sleep(PAUSE_MS);
}
save();

/* ---------------------------------------------------------------- summary */

const ok = Object.entries(results).filter(([, v]) => !v.error);
const failed = Object.entries(results).filter(([, v]) => v.error);

const CHECKS = [
  ['baseStr', 'str_base'],
  ['baseAgi', 'agi_base'],
  ['baseInt', 'int_base'],
  ['strGain', 'str_gain'],
  ['attackDamage', null], // composite, handled separately
  ['moveSpeed', 'movement_speed'],
  ['health', 'max_health'],
];

console.log(`\nfetched ${ok.length}/${heroes.length} (${failed.length} failed)`);

let totalDiff = 0;
for (const [mine, theirs] of CHECKS) {
  if (!theirs) continue;
  const diffs = [];
  for (const [name, v] of ok) {
    const hero = heroes.find((h) => h.name === name);
    const a = hero.stats[mine];
    const b = v[theirs];
    if (b == null || a == null) continue;
    if (Math.abs(a - b) > 0.001) diffs.push(`${name}(${a} vs ${b})`);
  }
  totalDiff += diffs.length;
  const label = `${mine} vs ${theirs}`.padEnd(28);
  console.log(
    `${diffs.length ? 'DIFF' : 'same'}  ${label} ${diffs.length ? diffs.slice(0, 8).join(', ') : ''}`
  );
}

// Average attack damage is derived from the min/max pair on Valve's side.
const dmgDiff = [];
for (const [name, v] of ok) {
  if (v.damage_min == null || v.damage_max == null) continue;
  const hero = heroes.find((h) => h.name === name);
  const avg = Math.round((v.damage_min + v.damage_max) / 2);
  if (avg !== hero.stats.attackDamage) dmgDiff.push(`${name}(${hero.stats.attackDamage} vs ${avg})`);
}
console.log(
  `${dmgDiff.length ? 'DIFF' : 'same'}  attackDamage vs avg(min,max) ${
    dmgDiff.length ? dmgDiff.slice(0, 8).join(', ') : ''
  }`
);

console.log(`\ntotal disagreements: ${totalDiff + dmgDiff.length}`);
if (failed.length) {
  console.log(`failed: ${failed.map(([n, v]) => `${n}(${v.error})`).join(', ')}`);
}
console.log(`report: ${path.relative(process.cwd(), OUT)}`);