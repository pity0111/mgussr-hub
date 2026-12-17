/**
 * Turns the game's own rules text into something you can read as a clue.
 *
 * Valve ships ability and item descriptions as a single string of HTML with
 * `%placeholder%` tokens standing in for numbers and with the name of the thing
 * spelled out in prose. Both have to go before the text can be shown: a
 * placeholder is noise, and the name is the answer.
 */

/** Removes tags, drops the `<h1>` heading, and strips `%placeholders%`. */
function stripMarkup(raw) {
  return String(raw ?? '')
    // The heading names the active ("Active: Blink"), which is often the item's
    // own name, so it goes before anything else.
    .replace(/<h1[^>]*>.*?<\/h1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/%[^%]+%/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ESCAPE = /[.*+?^${}()|[\]\\]/g;

/** Case-insensitive, whole-word replace that also catches plurals/possessives. */
function replaceName(text, name, replacement) {
  if (!name) return text;
  const esc = name.replace(ESCAPE, '\\$&');
  // `Meepo` shows up as "Meepos" and "Meepo's", so the suffix is optional.
  const re = new RegExp(`(?<![A-Za-z])${esc}(?:'s|s)?(?![A-Za-z])`, 'gi');
  return text.replace(re, replacement);
}

/** A description is worth showing only once it is long enough to read. */
const MIN_TEXT = 45;

function scrub(text, names) {
  let out = text;
  for (const { name, replacement } of names) out = replaceName(out, name, replacement);
  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Ability rules text, with the ability and its hero's name removed.
 *
 * Both leaks are common: Axe's spells read "Axe taunts nearby enemies". The
 * hero becomes "the hero" and the spell "this ability", which keeps the
 * sentence readable without handing over either name.
 */
export function cleanAbilityText(ability) {
  const text = stripMarkup(ability?.description);
  if (text.length < MIN_TEXT) return null;
  const cleaned = scrub(text, [
    { name: ability.displayName, replacement: 'эта способность' },
    { name: ability.name, replacement: 'эта способность' },
    { name: ability.heroName, replacement: 'герой' },
  ]);
  return cleaned.length >= MIN_TEXT ? cleaned : null;
}

/** Item rules text, with the item's own name removed. */
export function cleanItemText(item) {
  const text = stripMarkup(item?.description);
  if (text.length < MIN_TEXT) return null;
  const cleaned = scrub(text, [{ name: item.name, replacement: 'этот предмет' }]);
  return cleaned.length >= MIN_TEXT ? cleaned : null;
}
