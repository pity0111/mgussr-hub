/**
 * Attribute comparison for stats mode.
 *
 * Each guess is diffed against the answer and every comparable property gets
 * one of four verdicts, which drives both the arrows in the UI and the colour
 * of the shareable grid.
 */

export const VERDICT = {
  EXACT: 'exact',
  CLOSE: 'close',
  HIGHER: 'higher',
  LOWER: 'lower',
};

/**
 * Numeric stats worth comparing, in display order.
 *
 * Health and armor are the level-1 figures rather than the raw base constants:
 * base_health is a flat 120 for every hero, and base_armor is negative for 17
 * of them, so neither tells the player anything on its own. Armor adds the
 * primary attribute's 0.7/point on top, which is the number the game shows.
 */
export const NUMERIC_STATS = [
  { key: 'primaryAttributeValue', label: 'Осн. характеристика' },
  { key: 'attackDamage', label: 'Урон' },
  { key: 'health', label: 'Здоровье' },
  { key: 'armor', label: 'Броня' },
  { key: 'moveSpeed', label: 'Скорость' },
  { key: 'attackRate', label: 'Темп атаки' },
  { key: 'primaryAttributeGrowth', label: 'Прирост' },
];

/** Non-numeric properties compared for equality. */
export const CATEGORICAL_STATS = [
  { key: 'primaryAttribute', label: 'Атрибут' },
  { key: 'attackType', label: 'Тип атаки' },
  { key: 'releaseYear', label: 'Год выхода' },
  { key: 'race', label: 'Раса' },
];

const ATTRIBUTE_LABELS = {
  str: 'Сила',
  agi: 'Ловкость',
  int: 'Интеллект',
  // Universal heroes grow in all three attributes.
  all: 'Универсал',
};

export function attributeLabel(code) {
  return ATTRIBUTE_LABELS[code] ?? code;
}

/**
 * Races come straight from the wiki's lore taxonomy, which is English-only.
 * The interface is Russian, so each race gets its name here; an unmapped value
 * falls through unchanged rather than being dropped.
 */
const RACE_LABELS = {
  Human: 'Человек',
  Elementals: 'Стихийные',
  Demons: 'Демоны',
  Keen: 'Кены',
  Trolls: 'Тролли',
  Oglodi: 'Оглоды',
  Dragons: 'Драконы',
  'Lunar Dragons': 'Лунные драконы',
  'Faerie Dragons': 'Волшебные драконы',
  'Pyrexae Dragons': 'Пирексейские драконы',
  Netherdrakes: 'Нет драконы',
  Slithereen: 'Слитеры',
  Prowlers: 'Промоутеры',
  'Creatures of Darkness': 'Существа тьмы',
  Stars: 'Звёзды',
  Skywrath: 'Небесная ярость',
  Titans: 'Титаны',
  Treant: 'Треанты',
  'Zealot Scarabs': 'Реликвии-скарабы',
  Fae: 'Фэй',
  Angels: 'Ангелы',
  Ursine: 'Медвежьи',
  Weavers: 'Ткачи',
  Centaurs: 'Кентавры',
  Giants: 'Гиганты',
  Ogres: 'Огры',
  Greevils: 'Гривилы',
  Smeevils: 'Смивы',
  Djinn: 'Джинны',
  Meranths: 'Меранты',
  Levianth: 'Левиафаны',
  Drow: 'Дроу',
  'Masked Ones': 'Замаскированные',
  Angvols: 'Ангволы',
  Sangstrath: 'Сангстраты',
  Magnoceroi: 'Магноцерои',
  Frostbitten: 'Стылые',
  Wraiths: 'Призраки',
  Eldwurms: 'Древние драконы',
};

/** Russian name for a wiki race, or the raw value when it has no translation. */
export function raceLabel(race) {
  if (!race || race === 'Unknown') return '—';
  return RACE_LABELS[race] ?? race;
}

/** Roles are a set: partial overlap is a distinct outcome from exact match. */
export function compareRoles(guessRoles, answerRoles) {
  const guess = new Set(guessRoles ?? []);
  const answer = new Set(answerRoles ?? []);
  const shared = [...guess].filter((r) => answer.has(r));
  if (guess.size === answer.size && shared.length === guess.size) return VERDICT.EXACT;
  if (shared.length > 0) return VERDICT.CLOSE;
  return NONE;
}

function compareNumber(guessValue, answerValue) {
  if (guessValue == null || answerValue == null) return VERDICT.NONE;
  if (guessValue === answerValue) return VERDICT.EXACT;
  const diff = Math.abs(guessValue - answerValue) / Math.max(Math.abs(answerValue), 1);
  if (diff <= 0.08) return VERDICT.CLOSE;
  return guessValue > answerValue ? VERDICT.HIGHER : VERDICT.LOWER;
}

const NONE = 'none';

/** Per-stat display formatting. */
export function formatStat(key) {
  if (key === 'attackRate' || key === 'primaryAttributeGrowth') {
    return (v) => (v == null ? '—' : Number(v).toFixed(1));
  }
  return (v) => (v == null ? '—' : String(v));
}

/**
 * Builds one comparison row set.
 * @returns {{ key,label,guess,answer,verdict,format }[]}
 */
export function compareHeroes(guess, answer) {
  const rows = [];

  for (const { key, label } of CATEGORICAL_STATS) {
    const g = guess.stats[key];
    const a = answer.stats[key];
    rows.push({
      key,
      label,
      guess: key === 'primaryAttribute' ? attributeLabel(g) : g,
      answer: key === 'primaryAttribute' ? attributeLabel(a) : a,
      verdict: g === a ? VERDICT.EXACT : NONE,
    });
  }

  for (const { key, label } of NUMERIC_STATS) {
    const g = guess.stats[key];
    const a = answer.stats[key];
    rows.push({
      key,
      label,
      guess: g,
      answer: a,
      verdict: compareNumber(g, a),
      format: formatStat(key),
    });
  }

  rows.push({
    key: 'roles',
    label: 'Роли',
    guess: guess.stats.roles,
    answer: answer.stats.roles,
    verdict: compareRoles(guess.stats.roles, answer.stats.roles),
    format: (v) => (Array.isArray(v) && v.length ? v.join(', ') : '—'),
  });

  return rows;
}

/** How many guesses it took before this one landed exactly on every property. */
export function accuracyScore(rows) {
  const weight = { [VERDICT.EXACT]: 3, [VERDICT.CLOSE]: 1, NONE: 0 };
  const max = rows.length * 3;
  const got = rows.reduce((n, r) => n + (weight[r.verdict] ?? 0), 0);
  return Math.round((got / max) * 100);
}

/* --------------------------------------------------------------- profile */

const ATTACK_TYPE_LABELS = {
  melee: 'Ближний бой',
  ranged: 'Дальний бой',
};

export function attackTypeLabel(code) {
  if (!code) return '—';
  return ATTACK_TYPE_LABELS[String(code).toLowerCase()] ?? code;
}

/** Dota 2 Reborn shipped in 2015; everything at or before it reads as one era. */
const REBORN_YEAR = 2015;

export function releaseLabel(year) {
  if (year == null) return '—';
  return year <= REBORN_YEAR ? 'До реборна' : String(year);
}

/** Stats rendered with one decimal instead of rounded to a whole number. */
const DECIMAL_STATS = new Set(['attackRate', 'primaryAttributeGrowth']);

/**
 * The comparable properties in display order, each with the glyph it shows.
 * The answer profile, the attempt cards and the old table all read from here,
 * so a new property is added in a single place.
 */
export const STAT_FIELDS = [
  { key: 'primaryAttribute', label: 'Атрибут', icon: 'attribute' },
  { key: 'attackType', label: 'Тип атаки', icon: 'melee' },
  { key: 'race', label: 'Раса', icon: 'race' },
  { key: 'primaryAttributeValue', label: 'Осн. хар-ка', icon: 'value' },
  { key: 'attackDamage', label: 'Урон', icon: 'damage' },
  { key: 'health', label: 'Здоровье', icon: 'health' },
  { key: 'roles', label: 'Роли', icon: 'roles' },
  { key: 'armor', label: 'Броня', icon: 'armor' },
  { key: 'moveSpeed', label: 'Скорость', icon: 'moveSpeed' },
  { key: 'primaryAttributeGrowth', label: 'Прирост', icon: 'growth' },
  { key: 'attackRate', label: 'Темп атаки', icon: 'attackRate' },
  { key: 'releaseYear', label: 'Год выхода', icon: 'year' },
];

const NUMERIC_KEYS = new Set(NUMERIC_STATS.map((s) => s.key));

/** Display text for one field of a concrete hero. */
export function cellText(field, hero) {
  const stats = hero?.stats ?? {};
  switch (field.key) {
    case 'primaryAttribute':
      return attributeLabel(stats.primaryAttribute);
    case 'attackType':
      return attackTypeLabel(stats.attackType);
    case 'race':
      return raceLabel(stats.race);
    case 'roles':
      return Array.isArray(stats.roles) && stats.roles.length ? stats.roles.join(', ') : '—';
    case 'releaseYear':
      return releaseLabel(stats.releaseYear);
    default:
      return formatStat(field.key)(stats[field.key]);
  }
}

/** Icon name for one field of a concrete hero — attribute and type vary by hero. */
export function cellIconName(field, hero) {
  const stats = hero?.stats ?? {};
  if (field.key === 'primaryAttribute') return stats.primaryAttribute ?? 'attribute';
  if (field.key === 'attackType') return (stats.attackType ?? 'melee').toLowerCase();
  return field.icon;
}

/** A hero's own stats paired with their verdict against the answer, for a card. */
export function heroStatCells(hero, rows) {
  const byKey = new Map((rows ?? []).map((r) => [r.key, r]));
  return STAT_FIELDS.map((field) => ({
    key: field.key,
    label: field.label,
    icon: cellIconName(field, hero),
    text: cellText(field, hero),
    verdict: byKey.get(field.key)?.verdict ?? NONE,
  }));
}

/**
 * Collapses a numeric field's verdicts into one deduced expression:
 * an exact value, a narrowed range, a single bound, or a tilde approximation.
 */
function deduceNumber(key, rows, answer) {
  const f = formatStat(key);
  if (rows.some((r) => r.verdict === VERDICT.EXACT)) {
    return { icon: null, text: f(answer.stats[key]), state: 'exact' };
  }

  let lo = null;
  let hi = null;
  const close = [];
  for (const r of rows) {
    // "lower" means the answer sits above the guess, and vice versa.
    if (r.verdict === VERDICT.LOWER) lo = lo == null ? r.guess : Math.max(lo, r.guess);
    else if (r.verdict === VERDICT.HIGHER) hi = hi == null ? r.guess : Math.min(hi, r.guess);
    else if (r.verdict === VERDICT.CLOSE) close.push(r.guess);
  }

  // Two adjacent integer bounds pin the answer down to a single value.
  if (lo != null && hi != null && hi - lo === 1 && Number.isInteger(lo) && Number.isInteger(hi)) {
    return { icon: null, text: f(lo + 1), state: 'exact' };
  }
  if (lo != null && hi != null) return { icon: null, text: `${f(lo)}–${f(hi)}`, state: 'range' };
  if (close.length) {
    const avg = close.reduce((n, v) => n + v, 0) / close.length;
    const value = DECIMAL_STATS.has(key) ? Math.round(avg * 10) / 10 : Math.round(avg);
    return { icon: null, text: `~${f(value)}`, state: 'approx' };
  }
  if (lo != null) return { icon: null, text: `>${f(lo)}`, state: 'bound' };
  if (hi != null) return { icon: null, text: `<${f(hi)}`, state: 'bound' };
  return null;
}

/**
 * What the player can deduce about the answer from every guess so far.
 *
 * Exact matches read as values; comparisons collapse into ranges or bounds;
 * categorical fields list what has been ruled out. Once the round is over the
 * whole profile simply becomes the answer.
 */
export function deduceProfile(statRows, answer, solved = false) {
  if (!answer) return [];

  if (solved) {
    return STAT_FIELDS.map((field) => ({
      key: field.key,
      label: field.label,
      icon: cellIconName(field, answer),
      text: cellText(field, answer),
      state: 'exact',
    }));
  }

  const byKey = new Map();
  for (const { rows } of statRows ?? []) {
    for (const r of rows) {
      if (!byKey.has(r.key)) byKey.set(r.key, []);
      byKey.get(r.key).push(r);
    }
  }

  const out = [];
  for (const field of STAT_FIELDS) {
    const rows = byKey.get(field.key);
    if (!rows?.length) continue;

    if (field.key === 'primaryAttribute' || field.key === 'attackType' || field.key === 'race') {
      const hit = rows.some((r) => r.verdict === VERDICT.EXACT);
      const label = (v) =>
        field.key === 'race'
          ? raceLabel(v)
          : field.key === 'attackType'
            ? attackTypeLabel(v)
            : v;
      if (hit) {
        out.push({
          key: field.key,
          label: field.label,
          icon: cellIconName(field, answer),
          text: cellText(field, answer),
          state: 'exact',
        });
      } else {
        const ruled = [...new Set(rows.map((r) => label(r.guess)))].filter((x) => x && x !== '—');
        if (ruled.length) {
          out.push({
            key: field.key,
            label: field.label,
            icon: field.icon,
            text: 'не ' + ruled.join(', '),
            state: 'eliminated',
          });
        }
      }
      continue;
    }

    if (field.key === 'roles') {
      const present = new Set();
      const absent = new Set();
      for (const r of rows) {
        const guess = Array.isArray(r.guess) ? r.guess : [];
        const shared = guess.filter((x) => (r.answer ?? []).includes(x));
        for (const x of shared) present.add(x);
        for (const x of guess) if (!shared.includes(x)) absent.add(x);
      }
      const bits = [];
      if (present.size) bits.push('есть ' + [...present].join(', '));
      if (absent.size) bits.push('нет ' + [...absent].join(', '));
      if (bits.length) {
        out.push({
          key: field.key,
          label: field.label,
          icon: field.icon,
          text: bits.join(' · '),
          state: present.size ? 'known' : 'eliminated',
        });
      }
      continue;
    }

    if (field.key === 'releaseYear') {
      const a = answer.stats.releaseYear;
      let lo = null;
      let hi = null;
      let exact = false;
      for (const r of rows) {
        const year = r.guess;
        if (year == null || a == null) continue;
        if (year === a) exact = true;
        else if (year < a) lo = lo == null ? year : Math.max(lo, year);
        else hi = hi == null ? year : Math.min(hi, year);
      }
      let text = null;
      let state = 'bound';
      if (exact) {
        text = releaseLabel(a);
        state = 'exact';
      } else if (lo != null && hi != null) {
        text = `${lo}–${hi}`;
        state = 'range';
      } else if (lo != null) text = `>${lo}`;
      else if (hi != null) text = `<${hi}`;
      if (text) out.push({ key: field.key, label: field.label, icon: field.icon, text, state });
      continue;
    }

    if (NUMERIC_KEYS.has(field.key)) {
      const deduced = deduceNumber(field.key, rows, answer);
      if (deduced) {
        out.push({ key: field.key, label: field.label, icon: field.icon, text: deduced.text, state: deduced.state });
      }
    }
  }

  return out;
}

export { NONE as VERDICT_NONE };
