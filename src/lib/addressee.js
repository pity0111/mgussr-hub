/**
 * "Addressee" clue: a line that names no one, spoken at the hero to guess.
 *
 * Every targeted quote in the wiki carries the internal name of the hero it is
 * aimed at, which turns the quote table into a ready-made puzzle: show the line
 * with its speaker and ask who it was said to.
 *
 * The whole mode lives or dies on one rule — the line must not name its own
 * target. "Подчинись силе льда, Кристальная дева!" is not a clue, it is the
 * answer, so any line quoting the target's English name, Russian nickname or a
 * lore alias is dropped. Lines shorter than a handful of characters go too:
 * "Умри!" narrows nothing and just wastes a turn.
 */
import { normalize } from './text.js';
import { INTERNAL_NAMES, RUSSIAN_NAMES } from './names.js';

/** A line shorter than this can't carry a clue worth reading. */
const MIN_LINE = 8;

/**
 * Community aliases shorter than this match too eagerly to trust as a
 * giveaway. The hero's own name is exempt: "Axe" and "Io" are three and two
 * letters long, and a line spelling the answer out must always be dropped.
 */
const MIN_ALIAS = 4;

/**
 * Every name that must not appear in a line aimed at `hero`.
 *
 * Deliberately wider than the guess box's lookup: initials are left out because
 * a stray "sf" inside a Russian bark would be a false positive, but the spoken
 * forms the wiki translates to — the English name, the internal id and the
 * Russian nickname — all have to be caught.
 */
function giveawayNames(hero, loreFor) {
  const core = [
    hero.name,
    hero.internal.replace(/_/g, ' '),
    RUSSIAN_NAMES[normalize(hero.name)] ?? '',
  ];
  return [
    ...core.map(normalize).filter((n) => n.length >= 2),
    ...(loreFor(hero.internal) ?? []).map(normalize).filter((n) => n.length >= MIN_ALIAS),
  ];
}

/**
 * Builds the incoming-line table: internal name of the target -> clean lines.
 *
 * @param {Array} heroes       roster as in heroes.json
 * @param {(internal: string) => string[]} loreFor  lore-name lookup
 * @returns {Record<string, Array<{speaker: string, text: string, section: string}>>}
 */
export function buildIncomingLines(heroes, loreFor) {
  const byInternal = Object.fromEntries(heroes.map((h) => [h.internal, h]));
  const table = {};

  for (const speaker of heroes) {
    for (const q of speaker.quotes ?? []) {
      const target = q.target ? byInternal[q.target] : null;
      if (!target) continue;
      const text = normalize(q.text);
      if (text.length < MIN_LINE) continue;
      if (giveawayNames(target, loreFor).some((alias) => text.includes(alias))) continue;
      (table[target.internal] ??= []).push({
        speaker: speaker.internal,
        text: q.text,
        section: q.section,
      });
    }
  }

  // Two heroes can share the same translated bark; a repeat on the board reads
  // as a bug rather than a hint.
  for (const internal of Object.keys(table)) {
    const seen = new Set();
    table[internal] = table[internal].filter((l) => {
      if (seen.has(l.text)) return false;
      seen.add(l.text);
      return true;
    });
  }

  return table;
}

/**
 * The hero's own voice lines, cleaned for use as a clue about itself.
 *
 * Same giveaway rule as an incoming line, but aimed at the speaker: a line that
 * names the hero ("В Аксе нет команды!") is the answer, not a hint, so it is
 * dropped. Only Russian lines are kept — the hangman clue follows the rest of
 * the interface, and a handful of barks reached the table untranslated.
 *
 * @param {object} hero
 * @param {(internal: string) => string[]} loreFor  lore-name lookup
 * @returns {Array<{text: string, section: string, target: string|null}>}
 */
export function cleanSelfQuotes(hero, loreFor) {
  const banned = giveawayNames(hero, loreFor);
  const seen = new Set();
  const out = [];
  for (const q of hero.quotes ?? []) {
    const text = normalize(q.text);
    if (text.length < MIN_LINE) continue;
    if (!/[а-яё]/i.test(q.text)) continue;
    if (banned.some((alias) => text.includes(alias))) continue;
    if (seen.has(q.text)) continue;
    seen.add(q.text);
    out.push({ text: q.text, section: q.section, target: q.target ?? null });
  }
  return out;
}

/**
 * Picks up to `count` lines, preferring a spread of speakers.
 *
 * Several barks aimed at one hero often come from the same rival, and four
 * lines in the same voice feel like one line. The first pass takes one line per
 * speaker; the second fills any remaining slots from what is left.
 */
export function pickAddressLines(lines, count, random = Math.random) {
  const shuffled = [...lines].sort(() => random() - 0.5);
  const picked = [];
  const usedSpeakers = new Set();

  for (const line of shuffled) {
    if (picked.length >= count) break;
    if (usedSpeakers.has(line.speaker)) continue;
    usedSpeakers.add(line.speaker);
    picked.push(line);
  }
  for (const line of shuffled) {
    if (picked.length >= count) break;
    if (!picked.includes(line)) picked.push(line);
  }

  return picked;
}
