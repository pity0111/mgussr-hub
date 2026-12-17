/**
 * Generates the "one of these isn't like the others" round.
 *
 * Four heroes share a hidden trait and a fifth breaks it — the answer. The trait
 * is deliberately something you have to know rather than see: primary attribute,
 * attack type, leg count or race. Every candidate is checked so the four really
 * do agree and the odd hero really does differ, otherwise the round would have
 * more than one right answer.
 */
const PROPERTIES = [
  { key: 'primaryAttribute', label: 'Основной атрибут' },
  { key: 'attackType', label: 'Тип атаки' },
  { key: 'legs', label: 'Число ног' },
  { key: 'race', label: 'Раса' },
];

const GROUP = 4;

/** The trait value of a hero, or null when it can't be used as a clue. */
function valueOf(hero, key) {
  const value = hero?.stats?.[key];
  if (value === undefined || value === null) return null;
  // "Unknown" is a real bucket of 35 heroes, but grouping by it would just say
  // "we don't know" — that's not a trait you can be right or wrong about.
  if (key === 'race' && value === 'Unknown') return null;
  return value;
}

export function shuffle(list, random = Math.random) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * How many distinct "questions" the mode can pose: one per trait value that has
 * enough heroes to make a group. A trait value that can't build a board of four
 * is never used, so it isn't counted.
 */
export function traitVariantCount(heroes, group = GROUP) {
  let total = 0;
  for (const property of PROPERTIES) {
    const buckets = new Map();
    for (const hero of heroes) {
      const value = valueOf(hero, property.key);
      if (value === null) continue;
      buckets.set(value, (buckets.get(value) ?? 0) + 1);
    }
    total += [...buckets.values()].filter((n) => n >= group).length;
  }
  return total;
}

/**
 * One round: `{ propertyKey, propertyLabel, value, members }`, where `members`
 * is five `{ internal, shared }` records in presentation order. Returns null if
 * no trait has a group of four (should never happen with the current roster).
 */
export function makeOddRound(heroes, random = Math.random) {
  const candidates = PROPERTIES.filter((p) =>
    heroes.filter((h) => valueOf(h, p.key) !== null).length >= GROUP + 1
  );

  for (const property of shuffle(candidates, random)) {
    const buckets = new Map();
    for (const hero of heroes) {
      const value = valueOf(hero, property.key);
      if (value === null) continue;
      if (!buckets.has(value)) buckets.set(value, []);
      buckets.get(value).push(hero);
    }

    const sharedValues = [...buckets.keys()].filter((v) => buckets.get(v).length >= GROUP);
    if (!sharedValues.length) continue;

    const value = sharedValues[Math.floor(random() * sharedValues.length)];
    const group = shuffle(buckets.get(value), random).slice(0, GROUP);

    const groupIds = new Set(group.map((h) => h.internal));
    const outsiders = heroes.filter(
      (h) => valueOf(h, property.key) !== null && !groupIds.has(h.internal) && valueOf(h, property.key) !== value
    );
    if (!outsiders.length) continue;

    const odd = outsiders[Math.floor(random() * outsiders.length)];
    const members = shuffle(
      [
        ...group.map((h) => ({ internal: h.internal, shared: true })),
        { internal: odd.internal, shared: false },
      ],
      random
    );

    return {
      propertyKey: property.key,
      propertyLabel: property.label,
      value,
      members,
    };
  }

  return null;
}
