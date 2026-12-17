/**
 * Comparisons for the item and ability modes.
 *
 * Same four-verdict scheme as the hero stats table, so the UI can colour both
 * with the same classes.
 */

export const V = {
  EXACT: 'exact',
  CLOSE: 'close',
  HIGHER: 'higher',
  LOWER: 'lower',
  NONE: 'none',
};

const round = (v) => (typeof v === 'number' ? Math.round(v) : v);

/** Relative closeness, treating anything within 8% as "almost". */
export function compareNumber(guess, answer) {
  if (guess == null || answer == null) return V.NONE;
  if (guess === answer) return V.EXACT;
  const diff = Math.abs(guess - answer) / Math.max(Math.abs(answer), 1);
  if (diff <= 0.08) return V.CLOSE;
  return guess > answer ? V.HIGHER : V.LOWER;
}

/* -------------------------------------------------------------------- item */

/** Stat keys worth treating as a shared set, e.g. "+30 Strength". */
function itemStatMap(item) {
  const map = new Map();
  for (const line of item.stats ?? []) {
    const match = String(line.text).match(/:\s*(.+)$/);
    if (!match) continue;
    const label = match[1].replace(/%$/, '').trim();
    map.set(label.toLowerCase(), Number(match[1].replace(/[^\d.-]/g, '')));
  }
  return map;
}

export function compareItems(guess, answer) {
  const rows = [];

  rows.push({
    key: 'cost',
    label: 'Цена',
    guess: guess.cost,
    answer: answer.cost,
    verdict: compareNumber(guess.cost, answer.cost),
    format: (v) => (v == null ? '—' : `${Math.round(v)} зол.`),
  });

  rows.push({
    key: 'category',
    label: 'Категория',
    guess: guess.category,
    answer: answer.category,
    verdict: guess.category === answer.category ? V.EXACT : V.NONE,
  });

  rows.push({
    key: 'hasActive',
    label: 'Активная',
    guess: guess.hasActive,
    answer: answer.hasActive,
    verdict: guess.hasActive === answer.hasActive ? V.EXACT : V.NONE,
  });

  // Shared stat lines are a partial-overlap set, like hero roles.
  const guessStats = itemStatMap(guess);
  const answerStats = itemStatMap(answer);
  const shared = [...guessStats.keys()].filter((k) => answerStats.has(k));
  rows.push({
    key: 'stats',
    label: 'Характеристики',
    guess: guess.stats?.length ?? 0,
    answer: answer.stats?.length ?? 0,
    verdict:
      guessStats.size === 0 && answerStats.size === 0
        ? V.EXACT
        : shared.length === guessStats.size && guessStats.size === answerStats.size
          ? V.EXACT
          : shared.length > 0
            ? V.CLOSE
            : V.NONE,
  });

  return rows;
}

export function itemAccuracy(rows) {
  const weight = { [V.EXACT]: 3, [V.CLOSE]: 1, [V.NONE]: 0 };
  const got = rows.reduce((n, r) => n + (weight[r.verdict] ?? 0), 0);
  return Math.round((got / (rows.length * 3)) * 100);
}

/* ---------------------------------------------------------------- ability */

/**
 * The value an ability has at its maximum level.
 *
 * Valve publishes these figures as one entry per upgrade level — Storm Hammer's
 * cooldown arrives as `[21, 18, 15, 12]` for levels 1–4. The level-1 number is
 * the one a new player sees on an unupgraded skill, which makes it a poor
 * riddle: it points at the ability but not at the level, and half the roster
 * shares it. The last entry is what the ability is actually worth once maxed,
 * so that is what the mode compares.
 *
 * Trailing zeros mean "no value at that level", and an all-zero array means the
 * ability has none at all (Blink's cooldown, for instance).
 */
export function maxLevelValue(arr) {
  if (!Array.isArray(arr)) return null;
  const values = arr.filter((n) => typeof n === 'number');
  let end = values.length;
  while (end > 0 && values[end - 1] === 0) end--;
  return end > 0 ? values[end - 1] : null;
}

/**
 * The five numbers a player can actually read off an ability tooltip, in the
 * order the game presents them, all taken at maximum level.
 */
export function abilityNumbers(ability) {
  return {
    damage: ability.damageValue ?? null,
    cooldown: maxLevelValue(ability.cooldowns),
    manaCost: maxLevelValue(ability.manaCosts),
    duration: maxLevelValue(ability.durations),
    castRange: maxLevelValue(ability.castRanges),
  };
}

const NUMBER_LABELS = {
  damage: 'Урон',
  cooldown: 'Перезарядка',
  manaCost: 'Потребление маны',
  duration: 'Длительность',
  castRange: 'Дальность',
};

export function compareAbilities(guess, answer) {
  const g = abilityNumbers(guess);
  const a = abilityNumbers(answer);
  const rows = [];

  for (const key of Object.keys(NUMBER_LABELS)) {
    const hasBoth = g[key] != null && a[key] != null;
    const hasNeither = g[key] == null && a[key] == null;
    rows.push({
      key,
      label: NUMBER_LABELS[key],
      guess: g[key],
      answer: a[key],
      // Both sides blank is a genuine match — an ability with no damage is
      // exactly as damage-less as another. When only the answer has a number
      // the player still learns something, so it counts as "close".
      verdict: hasNeither
        ? V.EXACT
        : hasBoth
          ? compareNumber(g[key], a[key])
          : a[key] == null
            ? V.NONE
            : V.CLOSE,
      format: (v) => (v == null ? '—' : `${round(v)}${key === 'cooldown' ? ' с' : ''}`),
    });
  }

  rows.push({
    key: 'isUltimate',
    label: 'Ульта',
    guess: guess.isUltimate,
    answer: answer.isUltimate,
    verdict: guess.isUltimate === answer.isUltimate ? V.EXACT : V.NONE,
  });

  rows.push({
    key: 'isPassive',
    label: 'Пассивная',
    guess: guess.isPassive,
    answer: answer.isPassive,
    verdict: guess.isPassive === answer.isPassive ? V.EXACT : V.NONE,
  });

  rows.push({
    key: 'upgradedByScepter',
    label: 'Улучшается Аганимом',
    guess: guess.upgradedByScepter,
    answer: answer.upgradedByScepter,
    verdict: guess.upgradedByScepter === answer.upgradedByScepter ? V.EXACT : V.NONE,
  });

  rows.push({
    key: 'upgradedByShard',
    label: 'Улучшается осколком Аганима',
    guess: guess.upgradedByShard,
    answer: answer.upgradedByShard,
    verdict: guess.upgradedByShard === answer.upgradedByShard ? V.EXACT : V.NONE,
  });

  return rows;
}

export function abilityAccuracy(rows) {
  const weight = { [V.EXACT]: 3, [V.CLOSE]: 1, [V.NONE]: 0 };
  const got = rows.reduce((n, r) => n + (weight[r.verdict] ?? 0), 0);
  return Math.round((got / (rows.length * 3)) * 100);
}

/* ---------------------------------------------------------------- profile */

/** The five numeric tooltip figures, in the order the game presents them. */
const ABILITY_NUMBER_KEYS = new Set(['damage', 'cooldown', 'manaCost', 'duration', 'castRange']);

/**
 * The comparable properties of an ability, in display order, each with the
 * glyph it shows. The answer profile and the attempt cards both read from here.
 */
export const ABILITY_FIELDS = [
  { key: 'damage', label: 'Урон', icon: 'damage' },
  { key: 'cooldown', label: 'Перезарядка', icon: 'cooldown' },
  { key: 'manaCost', label: 'Мана', icon: 'mana' },
  { key: 'duration', label: 'Длительность', icon: 'duration' },
  { key: 'castRange', label: 'Дальность', icon: 'castRange' },
  { key: 'isUltimate', label: 'Ульта', icon: 'ultimate' },
  { key: 'isPassive', label: 'Пассивная', icon: 'passive' },
  { key: 'upgradedByScepter', label: 'Аганим', icon: 'scepter' },
  { key: 'upgradedByShard', label: 'Осколок', icon: 'shard' },
];

const ABILITY_SUFFIX = { cooldown: ' с', duration: ' с' };

function abilityValueText(key, value) {
  if (value == null) return '—';
  return `${Math.round(value)}${ABILITY_SUFFIX[key] ?? ''}`;
}

/** Display text for one field of a concrete ability. */
export function abilityCellText(field, ability) {
  if (!ability) return '—';
  if (field.key === 'isUltimate' || field.key === 'isPassive') {
    return ability[field.key] ? 'да' : 'нет';
  }
  if (field.key === 'upgradedByScepter') return ability.upgradedByScepter ? 'Аганим' : '—';
  if (field.key === 'upgradedByShard') return ability.upgradedByShard ? 'Осколок' : '—';
  return abilityValueText(field.key, abilityNumbers(ability)[field.key]);
}

/** An ability's own values paired with their verdict against the answer, for a card. */
export function abilityCells(ability, rows) {
  const byKey = new Map((rows ?? []).map((r) => [r.key, r]));
  return ABILITY_FIELDS.map((field) => ({
    key: field.key,
    label: field.label,
    icon: field.icon,
    text: abilityCellText(field, ability),
    verdict: byKey.get(field.key)?.verdict ?? V.NONE,
  }));
}

/**
 * Collapses a numeric field's verdicts into one deduced expression: an exact
 * value, a narrowed range, a single bound, or a tilde approximation.
 */
function deduceAbilityNumber(key, rows, answerValue) {
  if (rows.some((r) => r.verdict === V.EXACT)) {
    return { text: abilityValueText(key, answerValue), state: 'exact' };
  }

  let lo = null;
  let hi = null;
  const close = [];
  for (const r of rows) {
    // "lower" means the answer sits above the guess, and vice versa.
    if (r.verdict === V.LOWER) lo = lo == null ? r.guess : Math.max(lo, r.guess);
    else if (r.verdict === V.HIGHER) hi = hi == null ? r.guess : Math.min(hi, r.guess);
    else if (r.verdict === V.CLOSE) close.push(r.guess);
  }

  // Two adjacent integer bounds pin the answer down to a single value.
  if (lo != null && hi != null && hi - lo === 1 && Number.isInteger(lo) && Number.isInteger(hi)) {
    return { text: abilityValueText(key, lo + 1), state: 'exact' };
  }
  if (lo != null && hi != null) {
    return { text: `${abilityValueText(key, lo)}–${abilityValueText(key, hi)}`, state: 'range' };
  }
  if (close.length) {
    const avg = close.reduce((n, v) => n + v, 0) / close.length;
    return { text: `~${abilityValueText(key, Math.round(avg))}`, state: 'approx' };
  }
  if (lo != null) return { text: `>${abilityValueText(key, lo)}`, state: 'bound' };
  if (hi != null) return { text: `<${abilityValueText(key, hi)}`, state: 'bound' };
  return null;
}

/**
 * What the player can deduce about the answer ability from every guess so far.
 * Mirrors the hero profile: numbers collapse into ranges or bounds, booleans
 * read off the answer once matched and list what has been ruled out until then.
 */
export function deduceAbilityProfile(abilityRows, answer, solved = false) {
  if (!answer) return [];

  if (solved) {
    return ABILITY_FIELDS.map((field) => ({
      key: field.key,
      label: field.label,
      icon: field.icon,
      text: abilityCellText(field, answer),
      state: 'exact',
    }));
  }

  const byKey = new Map();
  for (const { rows } of abilityRows ?? []) {
    for (const r of rows) {
      if (!byKey.has(r.key)) byKey.set(r.key, []);
      byKey.get(r.key).push(r);
    }
  }

  const out = [];
  for (const field of ABILITY_FIELDS) {
    const rows = byKey.get(field.key);
    if (!rows?.length) continue;

    if (ABILITY_NUMBER_KEYS.has(field.key)) {
      const deduced = deduceAbilityNumber(field.key, rows, abilityNumbers(answer)[field.key]);
      if (deduced) out.push({ key: field.key, label: field.label, icon: field.icon, ...deduced });
      continue;
    }

    const hit = rows.some((r) => r.verdict === V.EXACT);
    if (hit) {
      out.push({
        key: field.key,
        label: field.label,
        icon: field.icon,
        text: abilityCellText(field, answer),
        state: 'exact',
      });
    } else {
      /**
       * Only the yes/no flags are worth reporting as ruled out. For the two
       * Aghanim upgrades a mismatch just means "the answer has no such upgrade",
       * which the blank in the answer's own row already says — listing "не
       * Аганим" for every one of them would fill the profile with noise.
       */
      if (field.key === 'upgradedByScepter' || field.key === 'upgradedByShard') continue;
      const ruled = [...new Set(rows.map((r) => (r.guess ? 'да' : 'нет')))];
      out.push({
        key: field.key,
        label: field.label,
        icon: field.icon,
        text: 'не ' + ruled.join(', '),
        state: 'eliminated',
      });
    }
  }

  return out;
}