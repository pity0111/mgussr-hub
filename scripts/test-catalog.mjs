/**
 * Checks for the item and ability modes. Run with: node scripts/test-catalog.mjs
 * Dependency-free so it works without a test runner.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => JSON.parse(fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8'));

const payload = read('src/data/items.json');
const items = payload.items;
const heroes = read('src/data/heroes.json');

const { V, compareItems, compareAbilities, abilityNumbers, maxLevelValue, itemAccuracy, deduceAbilityProfile, abilityCells, ABILITY_FIELDS } = await import(
  '../src/lib/compare-catalog.js'
);
const { normalize } = await import('../src/lib/text.js');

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

/* ------------------------------------------------------------------ items */

test('every item is usable as a clue', () => {
  assert.ok(items.length >= 150, `only ${items.length} items`);
  for (const item of items) {
    assert.ok(item.name, 'name');
    assert.ok(item.cost > 0, `${item.name} has no price`);
    assert.equal(typeof item.cost, 'number', `${item.name} price type`);
    assert.ok(item.category, `${item.name} has no category`);
    assert.ok(Array.isArray(item.stats), `${item.name} stats`);
  }
});

test('prices are plausible game values', () => {
  for (const item of items) {
    assert.ok(item.cost >= 2 && item.cost <= 10000, `${item.name} price ${item.cost}`);
  }
  // Sanity-check a few well-known items against their real in-game cost.
  const byName = new Map(items.map((i) => [i.name, i]));
  const known = [
    ['Blink Dagger', 2250],
    ['Tango', 90],
    ['Divine Rapier', 5600],
    ["Aghanim's Scepter", 4200],
  ];
  for (const [name, cost] of known) {
    const item = byName.get(name);
    assert.ok(item, `${name} missing`);
    assert.equal(item.cost, cost, `${name} price`);
  }
});

test('an item always scores 100 against itself', () => {
  for (const item of items.slice(0, 40)) {
    assert.equal(itemAccuracy(compareItems(item, item)), 100, item.name);
  }
});

test('different items cannot both be 100 percent', () => {
  const byName = new Map(items.map((i) => [i.name, i]));
  const a = byName.get('Blink Dagger');
  const b = byName.get('Divine Rapier');
  assert.ok(itemAccuracy(compareItems(b, a)) < 100);
});

test('price comparison is directional', () => {
  const cheap = items.find((i) => i.cost < 500);
  const dear = items.find((i) => i.cost > 5000);
  const rows = compareItems(cheap, dear);
  assert.equal(rows.find((r) => r.key === 'cost').verdict, V.LOWER);
  assert.equal(compareItems(dear, cheap).find((r) => r.key === 'cost').verdict, V.HIGHER);
});

test('item names normalise for lookup', () => {
  const blink = items.find((i) => i.name === 'Blink Dagger');
  assert.equal(normalize(blink.name), 'blinkdagger');
  assert.equal(normalize("aghanim's scepter"), 'aghanimsscepter');
  const sceptre = items.find((i) => i.name === "Aghanim's Scepter");
  assert.ok(sceptre, 'scepter present');
});

/* -------------------------------------------------------------- abilities */

const abilities = heroes.flatMap((h) =>
  h.abilities.map((a) => ({ ...a, heroName: h.name, label: `${a.name} (${h.name})` }))
);
const guessable = abilities.filter(
  (a) =>
    a.damageValue != null ||
    maxLevelValue(a.cooldowns) != null ||
    maxLevelValue(a.manaCosts) != null ||
    maxLevelValue(a.durations) != null ||
    maxLevelValue(a.castRanges) != null
);

test('abilities carry usable numbers', () => {
  assert.ok(guessable.length >= 300, `only ${guessable.length} guessable abilities`);
  for (const a of guessable) {
    const nums = abilityNumbers(a);
    assert.ok(
      Object.values(nums).some((v) => v != null),
      `${a.name} (${a.heroName}) has no numbers`
    );
  }
});

test('ultimates are identified and each hero has one', () => {
  const ults = abilities.filter((a) => a.isUltimate);
  assert.ok(ults.length >= 120, `only ${ults.length} ultimates found`);
  const withUlt = heroes.filter((h) => h.abilities.some((a) => a.isUltimate));
  assert.ok(withUlt.length >= 120, `only ${withUlt.length} heroes with an ultimate`);
});

test('Aghanim upgrades match known abilities', () => {
  // Anti-Mage's Blink and Mana Break are upgraded by Aghanim's Scepter.
  const am = heroes.find((h) => h.name === 'Anti-Mage');
  const blink = am.abilities.find((a) => a.id === 'antimage_blink');
  const break_ = am.abilities.find((a) => a.id === 'antimage_mana_break');
  assert.equal(blink.upgradedByScepter, true, 'Blink upgraded by scepter');
  assert.equal(break_.upgradedByScepter, true, 'Mana Break upgraded by scepter');
  // Counterspell is not.
  const cs = am.abilities.find((a) => a.id === 'antimage_counterspell');
  assert.equal(cs.upgradedByScepter, false, 'Counterspell not upgraded');
});

test('known ability numbers match the game at maximum level', () => {
  const sven = heroes.find((h) => h.name === 'Sven');
  // The internal id is storm_bolt even though the ability is called Storm Hammer.
  const hammer = sven.abilities.find((a) => a.id === 'sven_storm_bolt');
  assert.ok(hammer, 'Storm Hammer present');
  const nums = abilityNumbers(hammer);
  // Storm Hammer is maxed at level 4: 320 damage on a 12s cooldown.
  assert.equal(nums.damage, 320, 'Storm Hammer damage at max level');
  assert.equal(nums.cooldown, 12, 'Storm Hammer cooldown at max level');
  // Mana is a flat 110 at every level, so max level is the same number.
  assert.equal(nums.manaCost, 110, 'Storm Hammer mana cost');
  assert.equal(nums.duration, 1.75, 'Storm Hammer stun duration at max level');
  assert.equal(hammer.isUltimate, false);
});

test('every reported figure is the maxed one, not the first', () => {
  // A per-level array must never report its level-1 entry.
  const FIELD = { cooldown: 'cooldowns', manaCost: 'manaCosts', duration: 'durations', castRange: 'castRanges' };
  for (const a of guessable) {
    const nums = abilityNumbers(a);
    for (const key of Object.keys(FIELD)) {
      const arr = a[FIELD[key]];
      if (!Array.isArray(arr) || arr.length < 2) continue;
      const first = arr.find((n) => typeof n === 'number' && n > 0);
      const max = maxLevelValue(arr);
      // An all-zero array means the ability has no such figure at any level.
      if (first == null) {
        assert.equal(nums[key], null, `${a.name} ${key} should be absent`);
        continue;
      }
      assert.ok(max != null, `${a.name} ${key} max`);
      if (first === max) continue;
      assert.equal(nums[key], max, `${a.name} ${key}: ${nums[key]} is not the max level`);
    }
  }
});

test('an ability always scores 100 against itself', () => {
  for (const a of guessable.slice(0, 40)) {
    const rows = compareAbilities(a, a);
    for (const r of rows) assert.equal(r.verdict, V.EXACT, `${a.name}/${r.key}`);
  }
});

test('two different abilities cannot both be 100 percent', () => {
  const a = abilities.find((x) => x.id === 'sven_storm_bolt');
  const b = abilities.find((x) => x.id === 'antimage_mana_void');
  const rows = compareAbilities(b, a);
  assert.ok(rows.some((r) => r.verdict !== V.EXACT), 'should differ somewhere');
});

test('maxLevelValue takes the top upgrade, not the first one', () => {
  // These arrays are indexed by upgrade level; the mode wants the maxed value.
  assert.equal(maxLevelValue([15, 11, 7, 3]), 3, 'decreasing cooldown');
  assert.equal(maxLevelValue([80, 160, 240, 320]), 320, 'increasing damage');
  assert.equal(maxLevelValue([100, 125, 150]), 150, 'rising mana cost');
  assert.equal(maxLevelValue([110]), 110, 'a single value is already the max');
  assert.equal(maxLevelValue([0, 30, 60]), 60);
  // Trailing and all-zero arrays mean "nothing at that level".
  assert.equal(maxLevelValue([30, 60, 0]), 60, 'trailing zero is ignored');
  assert.equal(maxLevelValue([0, 0, 0]), null);
  assert.equal(maxLevelValue([]), null);
  assert.equal(maxLevelValue(null), null);
});

test('damage is never a "per unit" rate', () => {
  // Mana Void's damage scales with the target's mana, so it has no static
  // figure. It must not report the mana_void_damage_per_mana rate of 1.
  const am = heroes.find((h) => h.name === 'Anti-Mage');
  const mv = am.abilities.find((a) => a.id === 'antimage_mana_void');
  assert.notEqual(mv.damageValue, 1, 'Mana Void must not report 1 damage');
});

test('the ability profile reads exact values from a matching guess', () => {
  const hammer = abilities.find((a) => a.id === 'sven_storm_bolt');
  const rows = compareAbilities(hammer, hammer);
  const profile = deduceAbilityProfile([{ entity: hammer, rows }], hammer, false);
  const dmg = profile.find((p) => p.key === 'damage');
  assert.equal(dmg.state, 'exact');
  assert.equal(dmg.text, String(abilityNumbers(hammer).damage));
  // Booleans match too, since every property of the answer compares exactly.
  assert.equal(profile.find((p) => p.key === 'isUltimate').state, 'exact');
});

test('a mismatched ability bool is ruled out in the profile', () => {
  const ult = abilities.find((a) => a.isUltimate);
  const plain = abilities.find((a) => !a.isUltimate && !a.isPassive);
  const profile = deduceAbilityProfile(
    [{ entity: plain, rows: compareAbilities(plain, ult) }],
    ult,
    false
  );
  const bool = profile.find((p) => p.key === 'isUltimate');
  assert.equal(bool.state, 'eliminated');
  assert.equal(bool.text, 'не нет', 'a non-ultimate guess rules out "нет"');
});

test('a solved ability profile reveals every field of the answer', () => {
  const hammer = abilities.find((a) => a.id === 'sven_storm_bolt');
  const profile = deduceAbilityProfile([], hammer, true);
  assert.equal(profile.length, ABILITY_FIELDS.length);
  assert.ok(profile.every((p) => p.state === 'exact'));
});

test('ability cards carry one cell per field, tinted by verdict', () => {
  const hammer = abilities.find((a) => a.id === 'sven_storm_bolt');
  const cells = abilityCells(hammer, compareAbilities(hammer, hammer));
  assert.equal(cells.length, ABILITY_FIELDS.length);
  assert.ok(cells.every((c) => c.verdict === V.EXACT), 'self-comparison is all exact');
  assert.ok(cells.every((c) => c.label && typeof c.text === 'string'), 'every cell has a label');
  assert.equal(cells.find((c) => c.key === 'damage').text, '320', 'damage reads its number');
});

test('durations are available for a real share of abilities', () => {
  // Valve's flat `durations` field is [0] for most abilities, so the value has
  // to come from the named special value too. Without that fallback the column
  // was blank for all but 52 of 931 abilities.
  const withDuration = guessable.filter((a) => maxLevelValue(a.durations) != null);
  assert.ok(
    withDuration.length >= 250,
    `only ${withDuration.length}/${guessable.length} abilities carry a duration`
  );
  // Known spot checks against the game, at maximum level.
  const axe = heroes.find((h) => h.name === 'Axe');
  const call = axe.abilities.find((a) => a.id === 'axe_berserkers_call');
  // Berserker's Call runs 2.1s at level 1 and 3s once maxed.
  assert.equal(maxLevelValue(call.durations), 3, "Berserker's Call duration at max level");
  const hunger = axe.abilities.find((a) => a.id === 'axe_battle_hunger');
  assert.equal(maxLevelValue(hunger.durations), 12, 'Battle Hunger duration');
  // An instantaneous ability legitimately has none.
  const am = heroes.find((h) => h.name === 'Anti-Mage');
  const blink = am.abilities.find((a) => a.id === 'antimage_blink');
  assert.equal(maxLevelValue(blink.durations), null, 'Blink is instantaneous');
});

test('Aghanim shard upgrades are compared like the scepter', () => {
  const am = heroes.find((h) => h.name === 'Anti-Mage');
  const blink = am.abilities.find((a) => a.id === 'antimage_blink');
  const rows = compareAbilities(blink, blink);
  const shard = rows.find((r) => r.key === 'upgradedByShard');
  assert.ok(shard, 'shard row missing');
  assert.equal(shard.verdict, V.EXACT);

  // A scepter ability that the shard does not upgrade still reports false.
  const cs = am.abilities.find((a) => a.id === 'antimage_counterspell');
  assert.equal(cs.upgradedByShard, true, 'Counterspell takes a shard');

  const shardCells = abilityCells(cs, compareAbilities(cs, cs));
  assert.equal(shardCells.find((c) => c.key === 'upgradedByShard').text, 'Осколок');
});

console.log(`\n${passed} checks passed`);
console.log(`pool: ${items.length} items, ${guessable.length} guessable abilities`);