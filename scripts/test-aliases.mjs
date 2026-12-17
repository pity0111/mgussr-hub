/**
 * Checks the hero alias tables: the data file is well formed and every entry
 * resolves to a real hero, the derived abbreviations don't collide, and the
 * Russian nickname and keyboard-layout paths both find the right hero.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const { normalize, fromRussianLayout, matchScore, initials } = await import('../src/lib/text.js');
const heroes = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'heroes.json'), 'utf8')
);
const loreNames = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'hero-lore-names.json'), 'utf8')
);

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) passed++;
  else {
    failed++;
    console.error(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
};

const internals = new Set(heroes.map((h) => h.internal));
const heroNames = new Set(heroes.map((h) => normalize(h.name)));
const nameOf = new Map(heroes.map((h) => [h.internal, h.name]));
const byKey = new Map(heroes.map((h) => [normalize(h.name), h]));

/* ------------------------------------------------------------- data file */

check('lore-names file is an object', loreNames && typeof loreNames === 'object');

const unknownKeys = Object.keys(loreNames).filter((k) => !internals.has(k));
check('every lore-names key is a real hero', unknownKeys.length === 0, unknownKeys.join(', '));

const badValues = [];
for (const [hero, list] of Object.entries(loreNames)) {
  if (!Array.isArray(list)) {
    badValues.push(`${hero}: not an array`);
    continue;
  }
  for (const v of list) {
    if (typeof v !== 'string' || !v.trim()) badValues.push(`${hero}: empty value`);
    else if (v !== v.toLowerCase()) badValues.push(`${hero}: "${v}" is not lowercase`);
    // The hero's internal name is already the table key and is matched anyway,
    // so listing it again is redundant rather than wrong — only the display
    // name matters here.
    else if (normalize(v) === normalize(nameOf.get(hero))) badValues.push(`${hero}: value is its own name`);
  }
}
check('every lore-names value is a usable lowercase string', badValues.length === 0, badValues.join('; '));

// An alias that normalises onto a real hero's full name would be unreachable.
const shadowing = [];
for (const [hero, list] of Object.entries(loreNames)) {
  for (const v of list) {
    if (heroNames.has(normalize(v))) shadowing.push(`${hero}: "${v}"`);
  }
}
check('no alias shadows a real hero name', shadowing.length === 0, shadowing.join('; '));

/* --------------------------------------------------------------- lookup */

// Build the same map the store does, in the same order, so first-wins matches.
// The Russian fallback table is read out of its module rather than duplicated
// here, so the two can't drift apart.
const storeSource = fs.readFileSync(
  path.resolve(__dirname, '..', 'src', 'lib', 'names.js'),
  'utf8'
);
const readGroup = (name) => {
  const start = storeSource.indexOf(`const ${name} = {`);
  const end = storeSource.indexOf('\n};', start);
  const out = {};
  for (const line of storeSource.slice(start, end).split('\n')) {
    const m = line.match(/^\s{2}([a-zа-я_']+):\s*'([^']+)'/);
    if (m) out[m[1]] = m[2];
  }
  return out;
};
const RUSSIAN_NAMES = readGroup('RUSSIAN_NAMES');

const claimedBy = new Map();
for (const hero of heroes) {
  for (const ab of initials(hero.name)) {
    if (!claimedBy.has(ab)) claimedBy.set(ab, new Set());
    claimedBy.get(ab).add(hero.internal);
  }
}
const ambiguous = new Set([...claimedBy].filter(([, s]) => s.size > 1).map(([ab]) => ab));

for (const hero of heroes) {
  const key = normalize(hero.name);
  const aliases = [
    ...(loreNames[hero.internal] ?? []),
    RUSSIAN_NAMES[key],
    hero.internal,
    ...initials(hero.name).filter((a) => !ambiguous.has(a)),
  ];
  for (const alias of aliases) {
    const k = normalize(alias);
    if (k && !byKey.has(k)) byKey.set(k, hero);
  }
}

function find(query) {
  const direct = byKey.get(normalize(query));
  if (direct) return direct;
  for (const candidate of fromRussianLayout(query)) {
    const hit = byKey.get(normalize(candidate));
    if (hit) return hit;
  }
  return null;
}

const CASES = [
  // Russian community nicknames.
  ['баратрум', 'Spirit Breaker'],
  ['Баратрум', 'Spirit Breaker'],
  ['тень', 'Shadow Fiend'],
  ['щетинистый', 'Bristleback'],
  ['баланар', 'Night Stalker'],
  ['бучка', 'Pudge'],
  ['муэрте', 'Muerta'],
  // Lore names.
  ['balanar', 'Night Stalker'],
  ['rotundjere', 'Necrophos'],
  ['nevermore', 'Shadow Fiend'],
  // Abbreviations, listed or derived.
  ['qop', 'Queen of Pain'],
  ['sf', 'Shadow Fiend'],
  ['np', "Nature's Prophet"],
  ['wk', 'Wraith King'],
  ['dp', 'Death Prophet'],
  ['am', 'Anti-Mage'],
  ['cm', 'Crystal Maiden'],
  ['es', 'Earthshaker'],
  // Plain names and the keyboard layout.
  ['антимаг', 'Anti-Mage'],
  ['анти-маг', 'Anti-Mage'],
  ['песчаный король', 'Sand King'],
  ['Яугы', 'Zeus'],
  // Must not resolve to anything.
  ['дддд', null],
  ['zzzqqq', null],
];

for (const [input, expected] of CASES) {
  const got = find(input)?.name ?? null;
  check(`"${input}" → ${expected}`, got === expected, `got ${got}`);
}

// A contested abbreviation must not be *derived* for either hero. An abbreviation
// written out in the alias file is explicit and is expected to resolve.
const derivedOnly = new Set(ambiguous);
let derivedLeak = 0;
for (const ab of derivedOnly) {
  // Fine if the lore file names exactly one hero for it — that is the explicit case.
  const named = Object.entries(loreNames).filter(([, list]) =>
    list.some((v) => normalize(v) === ab)
  );
  if (named.length === 1) continue;
  const ownerHero = byKey.get(ab);
  if (ownerHero && !initials(ownerHero.name).includes(ab)) derivedLeak++;
  else if (ownerHero && derivedOnly.has(ab)) derivedLeak++;
}
check(
  'contested abbreviations resolve only when explicitly listed',
  derivedLeak === 0,
  `${derivedLeak} leaked`
);
check('es resolves to Earthshaker', find('es')?.name === 'Earthshaker', find('es')?.name ?? 'null');

const aliasCollisions = [];
for (const [hero, list] of Object.entries(loreNames)) {
  for (const v of list) {
    const k = normalize(v);
    const owner = byKey.get(k);
    if (owner && owner.internal !== hero) aliasCollisions.push(`${v}: ${owner.name} vs ${nameOf.get(hero)}`);
  }
}
check('no listed alias points at the wrong hero', aliasCollisions.length === 0, aliasCollisions.join('; '));

/* --------------------------------------------------------------- coverage */

// The whole point of the exercise: most heroes answer to a Russian name.
const withRussian = heroes.filter((h) =>
  (loreNames[h.internal] ?? []).some((v) => /[а-я]/.test(v))
).length;
check(
  `${withRussian}/${heroes.length} heroes answer to a Russian nickname`,
  withRussian >= 90,
  `only ${withRussian}`
);

const withLore = heroes.filter((h) =>
  (loreNames[h.internal] ?? []).some((v) => /^[a-z' -]+$/.test(v) && !initials(h.name).includes(v))
).length;
check('at least 90 heroes answer to a lore name', withLore >= 90, `only ${withLore}`);

/* ------------------------------------------------------------ layout test */

// Keyboard layout must cover the whole roster, not just Zeus: typing the Latin
// name with a Russian layout active produces this Cyrillic string.
function toCyrillicInput(latin) {
  const LAYOUT = {
    q: 'й', w: 'ц', e: 'у', r: 'к', t: 'е', y: 'н', u: 'г', i: 'ш', o: 'щ', p: 'з',
    a: 'ф', s: 'ы', d: 'в', f: 'а', g: 'п', h: 'р', j: 'ш', k: 'д', l: 'ж',
    z: 'я', x: 'ч', c: 'с', v: 'м', b: 'и', n: 'т', m: 'ь',
  };
  return [...latin.toLowerCase()].map((c) => LAYOUT[c] ?? c).join('');
}

let layoutOk = 0;
let layoutChecked = 0;
const layoutFails = [];
for (const hero of heroes) {
  const cyr = toCyrillicInput(hero.name);
  if (!/[а-я]/.test(cyr)) continue;
  layoutChecked++;
  if (find(cyr)?.internal === hero.internal) layoutOk++;
  else layoutFails.push(`${hero.name} -> "${cyr}"`);
}
check(
  `keyboard layout resolves ${layoutOk}/${layoutChecked} hero names`,
  layoutOk === layoutChecked,
  layoutFails.join('; ')
);

/* ------------------------------------------------------------- suggestions */

check('matchScore prefers an exact name', matchScore('axe', 'Axe') === 1000);
check('matchScore still accepts initials', matchScore('qop', 'Queen of Pain') > 0);
check('matchScore rejects nonsense', matchScore('zzzqqq', 'Axe') < 0);

console.log(`\n${passed} checks passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);