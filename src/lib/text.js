/**
 * Name normalization for the guess box.
 *
 * Heroes are referenced by their English names ("Nature's Prophet",
 * "Anti-Mage", "Queen of Pain") but players type them in every imaginable way:
 * "natures prophet", "nature's prophet", "NatureProphet", " Anti-Mage ".
 * Everything is folded to a single comparable key so matching is forgiving
 * without being sloppy about genuinely different heroes.
 */

/** Curly/straight apostrophes and dashes, plus anything non-alphanumeric. */
export function normalize(input) {
  return String(input ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc\u00b4]/g, "'")
    .replace(/[\u2010-\u2015]/g, '-')
    .normalize('NFKD')
    // Strip combining marks left behind by NFKD (Nature's → Natures).
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0451/g, '\u0435') // ё → е, so "Ёж" matches "Еж"
    // Latin, digits and Cyrillic survive; everything else is dropped. Cyrillic
    // has to stay so Russian nicknames can be matched.
    .replace(/[^a-z0-9\u0430-\u044f]+/g, '');
}

/**
 * ЙЦУКЕН layout: which Latin characters a Cyrillic key can carry.
 *
 * Three letters sit on two keys each, so a Cyrillic letter maps to a *set* of
 * Latin letters rather than one:
 *
 *   ш → i or j      щ → o or ;      ч → ' or x
 *
 * All other letters map to exactly one Latin character.
 */
const LAYOUT = {
  й: ['q'], ц: ['w'], у: ['e'], к: ['r'], е: ['t'], н: ['y'], г: ['u'],
  ш: ['i', 'j'], щ: ['o', ';'], з: ['p'], х: ['['], ъ: [']'],
  ф: ['a'], ы: ['s'], в: ['d'], а: ['f'], п: ['g'], р: ['h'], д: ['k'],
  ж: ['l'], э: [';'], ч: ["'", 'x'], я: ['z'], с: ['c'], м: ['v'], и: ['b'],
  т: ['n'], ь: ['m'], б: [','], ю: ['.'],
};

/** Guards against a pathological input producing an enormous candidate list. */
const MAX_CANDIDATES = 512;

/**
 * Latin strings a Cyrillic input could have been typed as on a Russian layout.
 *
 * Branching per character is what makes names like "Jakiro" work: it contains
 * two ш that come from different physical keys (j and i), so a single global
 * choice of layout cannot satisfy both at once.
 *
 * "Яугы" yields ["zeus"], which is what lets an English hero name be typed with
 * the Russian layout active.
 */
export function fromRussianLayout(input) {
  const text = String(input ?? '').toLowerCase();
  if (!/[\u0400-\u044f]/.test(text)) return [];

  let candidates = [''];
  for (const ch of text) {
    const options = LAYOUT[ch] ?? (ch === '\u0451' ? ['`'] : [ch]);
    if (options.length === 1) {
      candidates = candidates.map((c) => c + options[0]);
      continue;
    }
    // Only the first candidate gets branched fully; the rest are dropped once
    // the cap is hit, since extra variants rarely help.
    const next = [];
    for (const c of candidates) {
      for (const opt of options) {
        next.push(c + opt);
        if (next.length >= MAX_CANDIDATES) break;
      }
      if (next.length >= MAX_CANDIDATES) break;
    }
    candidates = next;
  }

  return candidates.filter((c) => /[a-z]/.test(c));
}

/**
 * The letters a player actually abbreviates a multi-word hero name to.
 *
 * "Shadow Fiend" is SF rather than S, "Nature's Prophet" is NP rather than N,
 * and both collide with nothing. Splitting is on spaces and hyphens only: the
 * apostrophe in "Nature's" is part of one word, not a boundary, so it must not
 * contribute an S of its own.
 *
 * Short forms like "sfu" for Shadow Fiend or "nf" are not derivable — they are
 * lore/community nicknames and live in the alias table instead.
 */
export function initials(heroName) {
  const starts = heroName
    .split(/[\s-]+/)
    .filter(Boolean)
    .map((w) => w[0].toLowerCase());
  if (starts.length < 2) return [];
  // Longest first: QOP before Q, so a two-letter query prefers the richer match.
  const out = [];
  for (let n = starts.length; n >= 2; n--) out.push(starts.slice(0, n).join(''));
  return out;
}

/**
 * Prefix/substring scoring used to order the autocomplete list.
 */
export function matchScore(query, heroName) {
  const q = normalize(query);
  if (!q) return 0;
  const n = normalize(heroName);
  if (n === q) return 1000;
  if (n.startsWith(q)) return 500 - (n.length - q.length);
  if (initials(heroName).includes(q)) return 400 - q.length;
  if (n.includes(q)) return 200 - n.indexOf(q);
  return -1;
}
