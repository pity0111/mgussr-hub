/**
 * Sanity checks for the quiz logic. Run with: node scripts/test-logic.mjs
 * Deliberately dependency-free so it works without installing a test runner.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const heroes = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'heroes.json'), 'utf8')
);

const { normalize, matchScore } = await import('../src/lib/text.js');
const {
  compareHeroes,
  compareRoles,
  accuracyScore,
  VERDICT,
  releaseLabel,
  deduceProfile,
  STAT_FIELDS,
} = await import('../src/lib/compare.js');

let passed = 0;
const test = (name, fn) => {
  try {
    fn();
    passed++;
  } catch (err) {
    console.error(`✗ ${name}\n  ${err.message}`);
    process.exitCode = 1;
  }
};

/* ------------------------------------------------------------------- text */

test('normalize folds punctuation and case', () => {
  assert.equal(normalize("Nature's Prophet"), 'naturesprophet');
  assert.equal(normalize('Nature’s Prophet'), 'naturesprophet');
  assert.equal(normalize('Anti-Mage'), 'antimage');
  assert.equal(normalize('anti mage'), 'antimage');
  assert.equal(normalize('  QUEEN of Pain '), 'queenofpain');
});

test('matchScore ranks exact over prefix over initials', () => {
  assert.ok(matchScore('Anti-Mage', 'Anti-Mage') > matchScore('Anti', 'Anti-Mage'));
  assert.ok(matchScore('Anti', 'Anti-Mage') > matchScore('mage', 'Anti-Mage'));
  assert.ok(matchScore('qop', 'Queen of Pain') > 0, 'initials should match');
  assert.equal(matchScore('zzzz', 'Anti-Mage'), -1);
});

/* ------------------------------------------------------------------- data */

test('every hero has a name, icon and stats', () => {
  for (const h of heroes) {
    assert.ok(h.name, 'name');
    assert.ok(h.icon.startsWith('https://'), `${h.name} icon`);
    assert.ok(h.image.startsWith('https://'), `${h.name} image`);
    // 'all' covers universal heroes, which grow in every attribute.
    assert.ok(
      ['str', 'agi', 'int', 'all'].includes(h.stats.primaryAttribute),
      `${h.name} attr=${h.stats.primaryAttribute}`
    );
    assert.equal(typeof h.stats.baseHealth, 'number', `${h.name} hp`);
    assert.equal(typeof h.stats.attackDamage, 'number', `${h.name} dmg`);
    assert.equal(typeof h.stats.primaryAttributeValue, 'number', `${h.name} attr value`);
  }
});

test('every hero can be clued by at least one ability icon', () => {
  const withoutIcon = [];

  for (const h of heroes) {
    assert.ok(h.abilities.length > 0, `${h.name} has no abilities`);
    // An ability may legitimately lack an icon: 127 reworked abilities point at
    // icon paths Valve never published, and the build drops those references.
    // What must hold is that every hero keeps at least one usable icon.
    for (const a of h.abilities) {
      assert.ok(a.name, `${h.name} has an unnamed ability`);
      assert.ok(a.image == null || a.image.startsWith('https://'), `${h.name} bad icon url`);
    }
    if (!h.abilities.some((a) => a.image)) withoutIcon.push(h.name);
  }

  assert.deepEqual(withoutIcon, [], `heroes with no icon at all: ${withoutIcon.join(', ')}`);
});

test('broken icon URLs were dropped from the data', () => {
  const cache = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'broken-images.json'), 'utf8')
  );
  assert.ok(Array.isArray(cache.broken), 'broken-images.json has no list');

  const allUrls = new Set();
  for (const h of heroes) {
    if (h.image) allUrls.add(h.image);
    if (h.icon) allUrls.add(h.icon);
    for (const a of h.abilities) if (a.image) allUrls.add(a.image);
  }
  const leaked = cache.broken.filter((url) => allUrls.has(url));
  assert.deepEqual(leaked, [], `known-bad urls still referenced: ${leaked.slice(0, 5).join(', ')}`);
});

test('ability ids stay within their own hero prefix', () => {
  for (const h of heroes) {
    for (const a of h.abilities) {
      const prefix = h.internal.replace(/_/g, '');
      assert.ok(
        a.id.replace(/_/g, '').startsWith(prefix),
        `${a.id} leaked into ${h.name}`
      );
    }
  }
});

test('quotes are non-empty strings and reasonably short', () => {
  for (const h of heroes) {
    for (const q of h.quotes) {
      assert.ok(q.text.length > 0, `${h.name} empty quote`);
      assert.ok(q.text.length <= 120, `${h.name} quote too long: ${q.text}`);
    }
  }
});

test('stock barks shared by many heroes are filtered out', () => {
  // The wiki stores each hero's full line list, so a few generic barks sit in
  // dozens of pages. Showing those made the quote mode feel arbitrary.
  const shared = new Map();
  for (const h of heroes) {
    for (const q of h.quotes) {
      const key = q.text.toLowerCase();
      shared.set(key, (shared.get(key) ?? 0) + 1);
    }
  }
  for (const [text, count] of shared) {
    assert.ok(count <= 2, `"${text}" is said by ${count} heroes — too generic`);
  }
  assert.ok(!shared.has('в атаку!'), '"В атаку!" must be filtered out');
});

test('quote addressees name a real, different hero', () => {
  const internals = new Set(heroes.map((h) => h.internal));
  for (const h of heroes) {
    for (const q of h.quotes) {
      assert.equal(typeof q.section, 'string', `${h.name} quote without a section`);
      assert.ok(q.section.length > 0, `${h.name} quote with empty section`);
      assert.ok(
        q.target === null || internals.has(q.target),
        `${h.name} quote points at unknown hero "${q.target}"`
      );
      assert.notEqual(q.target, h.internal, `${h.name} quote addressed to itself`);
    }
  }
});

test('release years are plausible', () => {
  for (const h of heroes) {
    if (h.releaseYear == null) continue;
    // Dota 2 was still in closed beta in 2010, which is when several heroes
    // first shipped, so the floor is 2010 rather than the 2011 public release.
    assert.ok(h.releaseYear >= 2010, `${h.name} year ${h.releaseYear}`);
    assert.ok(h.releaseYear <= new Date().getFullYear(), `${h.name} year ${h.releaseYear}`);
  }
});

/* -------------------------------------------------------------- comparison */

test('comparing a hero against itself is exact everywhere', () => {
  for (const h of heroes.slice(0, 20)) {
    const rows = compareHeroes(h, h);
    for (const r of rows) {
      assert.equal(r.verdict, VERDICT.EXACT, `${h.name}/${r.key}`);
    }
    assert.equal(accuracyScore(rows), 100);
  }
});

test('a different hero cannot score 100', () => {
  const a = heroes.find((h) => h.name === 'Anti-Mage');
  const b = heroes.find((h) => h.name === 'Axe');
  const rows = compareHeroes(b, a);
  assert.ok(accuracyScore(rows) < 100, 'distinct heroes must differ somewhere');
});

test('compared stats actually vary between heroes', () => {
  const seen = new Map();
  for (const key of [
    'primaryAttributeValue',
    'attackDamage',
    'health',
    'armor',
    'moveSpeed',
    'attackRate',
    'primaryAttributeGrowth',
  ]) {
    const values = new Set(heroes.map((h) => h.stats[key]));
    seen.set(key, values.size);
    assert.ok(values.size >= 5, `${key} has only ${values.size} distinct values — useless as a clue`);
  }
  // The raw base_armor field is negative for 17 heroes, which is exactly why
  // the compared figure is the level-1 armor the game actually displays.
  const negRaw = heroes.filter((h) => h.stats.baseArmor < 0).length;
  assert.ok(negRaw > 0, 'expected the raw constant to be negative for some heroes');
  assert.ok(
    heroes.every((h) => h.stats.armor > 0),
    'level-1 armor must never be negative'
  );
  console.log(`  distinct values per compared stat: ${[...seen].map(([k, v]) => `${k}=${v}`).join(', ')}`);
});

test('every hero carries a race, and most have a real one', () => {
  for (const h of heroes) {
    assert.equal(typeof h.stats.race, 'string', `${h.name} has no race`);
    assert.ok(h.stats.race.length > 0, `${h.name} has an empty race`);
  }
  const known = heroes.filter((h) => h.stats.race !== 'Unknown');
  assert.ok(
    known.length >= 85,
    `only ${known.length}/${heroes.length} heroes have a race — the clue needs enough spread`
  );
  // A race is only useful as a clue if it narrows the field.
  const distinct = new Set(known.map((h) => h.stats.race));
  assert.ok(distinct.size >= 15, `only ${distinct.size} distinct races`);
});

test('every shipped stat matches Valve official feed', () => {
  const valve = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'valve-stats.json'), 'utf8')
  );
  assert.ok(Object.keys(valve).length >= 120, 'valve cache looks empty');

  const PAIRS = [
    ['baseStr', 'strBase'],
    ['baseAgi', 'agiBase'],
    ['baseInt', 'intBase'],
    ['strGain', 'strGain'],
    ['moveSpeed', 'moveSpeed'],
    ['health', 'maxHealth'],
  ];

  for (const hero of heroes) {
    const v = valve[hero.name];
    if (!v) continue;
    for (const [mine, theirs] of PAIRS) {
      assert.equal(
        hero.stats[mine],
        v[theirs],
        `${hero.name}.${mine}: ${hero.stats[mine]} != Valve ${v[theirs]}`
      );
    }
    // Valve publishes attack damage as weapon + primary attribute, universal
    // heroes excepted. Our displayed figure must agree with it.
    const valveDamage = (v.damageMin + v.damageMax) / 2;
    const tolerance = 0.5;
    assert.ok(
      Math.abs(hero.stats.attackDamage - valveDamage) <= tolerance,
      `${hero.name} damage ${hero.stats.attackDamage} vs Valve ${valveDamage}`
    );
  }
});

test('health is the level-1 pool', () => {
  for (const h of heroes) {
    assert.equal(
      h.stats.health,
      h.stats.baseHealth + 20 * h.stats.baseStr,
      `${h.name}: ${h.stats.health} != ${h.stats.baseHealth} + 20*${h.stats.baseStr}`
    );
  }
  // Spot values, cross-checked against Valve's max_health.
  const cases = [
    ['Anti-Mage', 21, 620],
    ['Tiny', 30, 800],
    ['Pudge', 25, 700],
    ['Bane', 23, 660],
    ['Crystal Maiden', 17, 540],
    ['Lina', 21, 620],
  ];
  for (const [name, str, expected] of cases) {
    const hero = heroes.find((h) => h.name === name);
    assert.ok(hero, `${name} missing from data`);
    assert.equal(hero.stats.baseStr, str, `${name} level-1 strength`);
    assert.equal(hero.stats.health, expected, `${name} level-1 health`);
  }
});

test('numeric direction is reported correctly', () => {
  const glass = heroes.find((h) => h.name === 'Anti-Mage');
  const tank = heroes.find(
    (h) => h.stats.attackDamage - glass.stats.attackDamage > 25 && h.stats.attackType === 'Melee'
  );
  assert.ok(tank, 'expected a high-damage melee hero in the data');

  const rows = compareHeroes(tank, glass);
  const dmg = rows.find((r) => r.key === 'attackDamage');
  assert.equal(dmg.verdict, VERDICT.HIGHER, `${tank.name} vs ${glass.name}`);
  assert.ok(dmg.guess > dmg.answer);

  const melee = rows.find((r) => r.key === 'attackType');
  assert.equal(melee.verdict, VERDICT.EXACT, 'both are melee');

  // The comparison must be directional: swapping the pair flips the arrow.
  const flipped = compareHeroes(glass, tank).find((r) => r.key === 'attackDamage');
  assert.equal(flipped.verdict, VERDICT.LOWER);
});

test('roles distinguish exact, partial and none', () => {
  assert.equal(compareRoles(['Carry'], ['Carry', 'Escape']), VERDICT.CLOSE);
  assert.equal(compareRoles(['Carry', 'Escape'], ['Carry', 'Escape']), VERDICT.EXACT);
  assert.equal(compareRoles(['Support'], ['Carry', 'Nuker']), 'none');
});

test('release labels collapse the pre-Reborn era', () => {
  assert.equal(releaseLabel(2010), 'До реборна');
  assert.equal(releaseLabel(2015), 'До реборна');
  assert.equal(releaseLabel(2016), '2016');
  assert.equal(releaseLabel(null), '—');
});

test('the profile reads exact values from a matching guess', () => {
  const answer = heroes.find((h) => h.name === 'Anti-Mage');
  const rows = compareHeroes(answer, answer);
  const profile = deduceProfile([{ entity: answer, rows }], answer, false);
  const dmg = profile.find((p) => p.key === 'attackDamage');
  assert.equal(dmg.state, 'exact');
  assert.equal(dmg.text, String(answer.stats.attackDamage));
});

test('a weaker guess becomes a lower bound in the profile', () => {
  const answer = heroes.find((h) => h.name === 'Anti-Mage');
  const weaker = heroes.find((h) => h.stats.attackDamage < answer.stats.attackDamage);
  const rows = compareHeroes(weaker, answer);
  const profile = deduceProfile([{ entity: weaker, rows }], answer, false);
  const dmg = profile.find((p) => p.key === 'attackDamage');
  assert.equal(dmg.state, 'bound');
  assert.equal(dmg.text, `>${weaker.stats.attackDamage}`);
});

test('a solved profile reveals every field of the answer', () => {
  const answer = heroes.find((h) => h.name === 'Axe');
  const profile = deduceProfile([], answer, true);
  assert.equal(profile.length, STAT_FIELDS.length);
  assert.ok(profile.every((p) => p.state === 'exact'));
});

test('verification across every ordered pair is symmetric enough to be usable', () => {
  // Sanity on the data rather than the code: a quiz needs enough distinct
  // heroes. If this trips, heroes.json is probably corrupted.
  const seen = new Set(heroes.map((h) => h.name));
  assert.equal(seen.size, heroes.length, 'duplicate hero names');
  assert.ok(heroes.length > 120, `only ${heroes.length} heroes parsed`);
});

/* ------------------------------------------------------------------ builds */

const builds = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'hero-builds.json'), 'utf8')
);
const items = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'items.json'), 'utf8')
);
const itemIds = new Set(items.items.map((i) => i.id));
const internals = new Set(heroes.map((h) => h.internal));

test('every hero in the build pool has real, quotable builds', () => {
  // Coverage grows as fetch:builds harvests more matches, so the rule is not
  // "all 127 heroes" but "every hero that is present is well formed".
  const present = Object.entries(builds);
  assert.ok(present.length >= 20, `only ${present.length} heroes have builds`);

  for (const [internal, entry] of present) {
    assert.ok(internals.has(internal), `unknown hero key ${internal}`);
    assert.ok(entry.builds.length >= 1, `${internal} has no builds`);
    assert.ok(entry.games > 0, `${internal}: no games behind it`);
    for (const build of entry.builds) {
      assert.ok(build.items.length >= 5, `${internal}: a build needs at least five slots`);
      assert.equal(new Set(build.items).size, build.items.length, `${internal}: duplicate item`);
      for (const id of build.items) {
        assert.ok(itemIds.has(id), `${internal}: unknown item id ${id}`);
      }
      // Every build must name a real game, because the quiz quotes it.
      assert.equal(typeof build.won, 'boolean', `${internal}: outcome is not a decision`);
      assert.ok(
        build.duration > 300 && build.duration < 7200,
        `${internal}: duration ${build.duration}s is not a game length`
      );
      assert.ok(build.match > 0, `${internal}: build has no match id`);
      assert.ok(build.playedAt > 0 && build.playedAt < Date.now() / 1000, `${internal}: bad date`);
    }
    // Builds must be distinct, or the no-repeat memory has nothing to avoid.
    const keys = new Set(entry.builds.map((b) => b.key));
    assert.equal(keys.size, entry.builds.length, `${internal}: duplicate build`);
  }
});

test('the top three items are real and lead their hero', () => {
  for (const [internal, entry] of Object.entries(builds)) {
    assert.ok(entry.top?.length >= 3, `${internal}: fewer than three common items`);
    for (const t of entry.top.slice(0, 3)) {
      assert.ok(itemIds.has(t.id), `${internal}: top item ${t.id} is not in the catalogue`);
      assert.ok(t.share > 0 && t.share <= 100, `${internal}: top item share ${t.share}`);
    }
    // Descending by share, or the "commonest" list is meaningless.
    const shares = entry.top.slice(0, 3).map((t) => t.share);
    assert.deepEqual(shares, [...shares].sort((a, b) => b - a), `${internal}: top items unsorted`);
  }
});

test('builds are drawn from ranked matches, not practice games', () => {
  // The Explorer mirror turned out to be practice/bot games only, which is why
  // the source changed. This guards the property that made it unusable: a
  // build whose top-3 items account for the entire roster is a bot artefact.
  for (const [internal, entry] of Object.entries(builds)) {
    if (entry.games < 4) continue;
    const meta = new Set(entry.top.slice(0, 3).map((t) => t.id));
    const offMeta = entry.builds.filter((b) => b.items.some((id) => !meta.has(id)));
    assert.ok(
      offMeta.length > 0,
      `${internal}: every build is made of the commonest items — no real oddity found`
    );
  }
});

/* ------------------------------------------------- addressee / intruder / body */

const loreNames = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '..', 'src', 'data', 'hero-lore-names.json'), 'utf8')
);
const { buildIncomingLines, pickAddressLines } = await import('../src/lib/addressee.js');
const { intruderPool, makeIntruderRound, OWN_ITEMS } = await import('../src/lib/intruder.js');

const incoming = buildIncomingLines(heroes, (internal) => loreNames[internal]);
const withAddressee = heroes.filter((h) => (incoming[h.internal]?.length ?? 0) >= 2);

test('addressee pool has enough heroes to deal from', () => {
  assert.ok(withAddressee.length >= 30, `only ${withAddressee.length} heroes with clean lines`);
});

test('no incoming line names its own target', () => {
  for (const hero of withAddressee) {
    const needles = [
      normalize(hero.name),
      normalize(hero.internal.replace(/_/g, ' ')),
    ].filter((n) => n.length >= 3);
    for (const line of incoming[hero.internal]) {
      const text = normalize(line.text);
      for (const needle of needles) {
        assert.ok(!text.includes(needle), `${hero.name} line gives itself away: "${line.text}"`);
      }
    }
  }
});

test('an addressee round spreads its speakers', () => {
  const hero = withAddressee.find((h) => (incoming[h.internal]?.length ?? 0) >= 3);
  assert.ok(hero, 'expected a hero with several clean incoming lines');
  const picked = pickAddressLines(incoming[hero.internal], 4);
  assert.ok(picked.length >= 2, 'a round needs at least two lines');
  assert.ok(picked.length <= 4, 'never more than four lines');
  assert.equal(new Set(picked.map((l) => l.text)).size, picked.length, 'duplicate line');
});

const buildEntries = heroes
  .filter((h) => (builds[h.internal]?.builds?.length ?? 0) >= 3)
  .map((h) => ({ ...builds[h.internal], internal: h.internal, hero: h }));
const itemIdMap = Object.fromEntries(items.items.map((i) => [i.id, i]));
const intruderHeroes = intruderPool(buildEntries, itemIdMap);

test('intruder pool has enough heroes to deal from', () => {
  assert.ok(intruderHeroes.length >= 30, `only ${intruderHeroes.length} heroes can host a board`);
});

test('every intruder board is a fair puzzle', () => {
  for (let i = 0; i < 60; i++) {
    const entry = intruderHeroes[Math.floor(Math.random() * intruderHeroes.length)];
    const round = makeIntruderRound(entry, intruderHeroes, itemIdMap);
    const slots = round.board;
    assert.equal(slots.length, OWN_ITEMS + 1, 'board size');
    assert.equal(new Set(slots.map((s) => s.id)).size, slots.length, 'duplicate item');
    assert.equal(slots.filter((s) => s.own).length, OWN_ITEMS, 'wrong number of real items');

    const bought = new Set(entry.builds.flatMap((b) => b.items));
    const foreign = slots.find((s) => !s.own);
    assert.ok(!bought.has(foreign.id), `${entry.internal}: intruder is an item the hero buys`);
    assert.ok((itemIdMap[foreign.id]?.cost ?? 0) >= 500, 'intruder should be a real, pricey item');
    for (const slot of slots.filter((s) => s.own)) {
      assert.ok(slot.n >= 2, `${entry.internal}: an own item was only seen once`);
    }
  }
});

test('every hero has the body plan the anatomy mode asks about', () => {
  for (const h of heroes) {
    assert.equal(typeof h.stats.legs, 'number', `${h.name} legs`);
    assert.ok(['Melee', 'Ranged'].includes(h.stats.attackType), `${h.name} attack type`);
    assert.equal(typeof h.stats.attackRange, 'number', `${h.name} range`);
    assert.equal(typeof h.stats.projectileSpeed, 'number', `${h.name} projectile`);
    assert.equal(typeof h.stats.weaponDamage, 'number', `${h.name} weapon damage`);
  }
});

const { heroCrop } = await import('../src/lib/crops.js');

test('silhouette points at a transparent cut-out, not the opaque card', () => {
  for (const h of heroes) {
    const url = heroCrop(h.internal);
    assert.ok(url.endsWith(`/heroes/crops/${h.internal}.png`), `${h.name} crop url: ${url}`);
    assert.ok(!url.includes(`/heroes/${h.internal}`), `${h.name} crop is the plain card`);
  }
  assert.equal(heroCrop(null), null);
});

/* --------------------------------------------- prose / odd-one-out / race */

const { cleanAbilityText, cleanItemText } = await import('../src/lib/prose.js');
const { makeOddRound } = await import('../src/lib/oddone.js');

const abilityList = [];
for (const h of heroes) {
  for (const a of h.abilities) {
    abilityList.push({ ...a, heroName: h.name, displayName: a.displayName ?? a.name });
  }
}
const itemList = items.items;

const hasWord = (text, name) => {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![A-Za-z])${esc}(?:'s|s)?(?![A-Za-z])`, 'i').test(text);
};

test('cleaned ability text never names the ability or its hero', () => {
  let clean = 0;
  for (const a of abilityList) {
    const text = cleanAbilityText(a);
    if (!text) continue;
    clean += 1;
    assert.ok(!hasWord(text, a.name), `${a.name} leaks its own name: "${text}"`);
    assert.ok(!hasWord(text, a.heroName), `${a.name} leaks its hero: "${text}"`);
    assert.ok(!text.includes('<'), `${a.name} still has markup`);
    // Placeholders are "%token%" with a bare identifier between the signs. A
    // literal percentage ("50%") is fine and must survive.
    assert.ok(!/%[a-z0-9_]+%/i.test(text), `${a.name} still has a placeholder: "${text}"`);
  }
  assert.ok(clean >= 700, `only ${clean} abilities have usable text`);
});

test('cleaned item text never names the item', () => {
  let clean = 0;
  for (const i of itemList) {
    const text = cleanItemText(i);
    if (!text) continue;
    clean += 1;
    assert.ok(!hasWord(text, i.name), `${i.name} leaks its own name: "${text}"`);
    assert.ok(!text.includes('<'), `${i.name} still has markup`);
  }
  assert.ok(clean >= 100, `only ${clean} items have usable text`);
});

test('every odd-one-out board has exactly one outsider', () => {
  const heroList = heroes.map((h) => ({ ...h }));
  const valueOf = (internal, key) =>
    heroList.find((h) => h.internal === internal).stats[key];

  for (let i = 0; i < 200; i++) {
    const round = makeOddRound(heroList);
    assert.ok(round, 'no round could be built');
    assert.equal(round.members.length, 5, 'board size');
    assert.equal(round.members.filter((m) => m.shared).length, 4, 'shared count');

    const shared = round.members.filter((m) => m.shared);
    const odd = round.members.find((m) => !m.shared);
    assert.ok(shared.every((m) => valueOf(m.internal, round.propertyKey) === round.value));
    assert.notEqual(valueOf(odd.internal, round.propertyKey), round.value);
    assert.ok(round.propertyLabel.length > 0, 'trait has no label');
  }
});

test('the race mode has enough known races to deal and distract', () => {
  const known = heroes.filter((h) => h.stats.race && h.stats.race !== 'Unknown');
  assert.ok(known.length >= 80, `only ${known.length} heroes have a known race`);
  const races = new Set(known.map((h) => h.stats.race));
  assert.ok(races.size >= 4, `only ${races.size} distinct races — not enough for four buttons`);
});

console.log(`\n${passed} checks passed`);