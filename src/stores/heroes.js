import { defineStore } from 'pinia';
import heroesData from '../data/heroes.json';
import heroBuilds from '../data/hero-builds.json';
import loreNames from '../data/hero-lore-names.json';
import { normalize, matchScore, fromRussianLayout, initials } from '../lib/text.js';
import { INTERNAL_NAMES, RUSSIAN_NAMES } from '../lib/names.js';
import { buildIncomingLines, cleanSelfQuotes } from '../lib/addressee.js';
import { STAT_FIELDS, cellText } from '../lib/compare.js';
import { ANATOMY_FIELDS } from '../lib/anatomy.js';
import { traitVariantCount } from '../lib/oddone.js';

/**
 * Every alternative name a hero answers to.
 *
 * Four sources, merged in one place so `find()` and the alias test agree:
 *
 *  - the hero's own English name, folded by normalize();
 *  - the game's internal id, which is what the wiki and the patch notes use
 *    ("outworld_devourer", "wisp" for Io, "furion" for Nature's Prophet);
 *  - lore and community names from data/hero-lore-names.json — character names
 *    (Balanar, Rotund'jere, Unc), competitive abbreviations and, most usefully,
 *    the Russian nicknames the audience actually types ("баратрум", "тень");
 *  - abbreviations derived from the English name itself ("sf" for Shadow Fiend,
 *    "qop" for Queen of Pain), which cover the long-tail without a table.
 *
 * Anything absent simply isn't recognised, so the table is allowed to be
 * incomplete — the derived forms carry the rest.
 */

/**
 * Best score for `q` against one alias, mirroring matchScore's shape.
 *
 * The alias list is a mix of Russian nicknames ("баратрум"), lore names
 * ("balanar") and abbreviations ("sf"), so a player can type the first half of
 * any of them and expect the hero to appear in the list.
 */
function aliasScore(q, alias) {
  const n = normalize(alias);
  if (!n) return -1;
  if (n === q) return 1000;
  if (n.startsWith(q)) return 500 - (n.length - q.length);
  if (n.includes(q)) return 200 - n.indexOf(q);
  return -1;
}

export const useHeroStore = defineStore('heroes', {
  state: () => ({
    heroes: heroesData,
    // Populated by init(); keeps suggestion lookup off the render path.
    byKey: {},
  }),

  getters: {
    /**
     * Heroes whose icon-based clue can actually be shown. This mode clues on an
     * ability icon, so a hero only qualifies if at least one of its abilities
     * has an icon Valve actually publishes — 127 abilities point at 404 paths.
     */
    withAbilities: (s) => s.heroes.filter((h) => h.abilities.some((a) => a.image)),

    /** Heroes with voice lines available. */
    withQuotes: (s) => s.heroes.filter((h) => h.quotes.length > 0),

    /**
     * The hero's own Russian lines that name neither itself nor an alias,
     * keyed by internal name. The hangman clue is one of these — a line that
     * spelled the answer out would give the round away.
     */
    selfQuotes: (s) =>
      Object.fromEntries(
        s.heroes.map((h) => [h.internal, cleanSelfQuotes(h, (internal) => loreNames[internal])])
      ),

    /** Heroes the hangman mode can deal: at least one clean line to show. */
    withSelfQuotes() {
      return this.heroes.filter((h) => (this.selfQuotes[h.internal]?.length ?? 0) > 0);
    },

    /**
     * Heroes keyed by game-internal name. Quote lines can name the hero they are
     * spoken *to* ("Lina → Crystal Maiden"), and the wiki stores only that
     * internal name, so the mode resolves it through this map.
     */
    byInternal: (s) => Object.fromEntries(s.heroes.map((h) => [h.internal, h])),

    /** Heroes with a known release year, for the "year of release" clue. */
    withYear: (s) => s.heroes.filter((h) => h.releaseYear != null),

    /**
     * Lines spoken *at* each hero by somebody else, with any line that names
     * its own target removed — those would hand the answer over. Keyed by the
     * target's internal name; the addressee mode asks who was addressed.
     */
    incomingLines: (s) => buildIncomingLines(s.heroes, (internal) => loreNames[internal]),

    /**
     * Heroes with enough clean incoming lines to deal a round. Two is the
     * floor: a single line would be the whole clue from the first guess.
     */
    withAddressee() {
      return this.heroes.filter((h) => (this.incomingLines[h.internal]?.length ?? 0) >= 2);
    },

    /**
     * Heroes keyed by game-internal name, each carrying the real item builds
     * measured from ranked games. The build mode deals from here.
     *
     * Three builds is the floor: the mode remembers recent draws so they do not
     * repeat, and a hero with one or two would come back round after round. The
     * pool fills in as `fetch:builds` harvests more matches, so this list grows
     * over time — a hero is simply absent until there is enough behind it.
     */
    withBuilds: (s) =>
      s.heroes
        .filter((h) => (heroBuilds[h.internal]?.builds?.length ?? 0) >= 3)
        // `internal` is what the draw logic compares against the list of recent
        // draws; the entry wraps the hero, so it has to be lifted to the top.
        .map((h) => ({ ...heroBuilds[h.internal], internal: h.internal, hero: h })),

    /**
     * Every build the build mode can deal, across all heroes. This is what the
     * menu card advertises: the number of real matches behind the mode, not the
     * number of heroes, so the figure grows as more games are harvested.
     */
    totalBuilds() {
      return this.withBuilds.reduce((n, e) => n + e.builds.length, 0);
    },

    /**
     * Heroes with a real in-game loading screen, extracted from a local Dota 2
     * install. Only these can be dealt in that mode — falling back to the wide
     * artwork would show a different picture than the mode promises.
     */
    withLoadingScreens: (s) => s.heroes.filter((h) => h.loadingScreen),

    /** Heroes with the wide artwork used as a fallback clue. */
    withWideArt: (s) => s.heroes.filter((h) => h.wideImage),

    /**
     * How many distinct questions each hero mode can actually pose, rather than
     * how many answers it holds.
     *
     * A mode that clues on a sub-entity (an ability icon, a voice line) has more
     * questions than heroes, and a mode that clues on a compared profile (stats,
     * anatomy) has as many as it has distinct values across its fields. The menu
     * advertises these so a card reflects the content, not the answer list.
     */

    /** Ability icons that can be shown — the Способность mode's clues. */
    abilityIconCount: (s) =>
      s.heroes.reduce((n, h) => n + h.abilities.filter((a) => a.image).length, 0),

    /** Distinct values across the twelve compared hero stats. */
    statVariants: (s) =>
      STAT_FIELDS.reduce(
        (n, field) => n + new Set(s.heroes.map((h) => cellText(field, h))).size,
        0
      ),

    /** Every voice line the Цитата mode can deal. */
    quoteLineCount: (s) => s.heroes.reduce((n, h) => n + h.quotes.length, 0),

    /** Every incoming line the Адресат mode can show. */
    incomingLineCount() {
      return Object.values(this.incomingLines).reduce((n, lines) => n + lines.length, 0);
    },

    /** Every clean self-quote the Виселица mode can spell out. */
    selfQuoteLineCount() {
      return Object.values(this.selfQuotes).reduce((n, lines) => n + lines.length, 0);
    },

    /** Distinct values across the five anatomy facts. */
    anatomyVariants: (s) =>
      ANATOMY_FIELDS.reduce(
        (n, field) => n + new Set(s.heroes.map((h) => field.text(h.stats))).size,
        0
      ),

    /** Distinct trait values the Пятый лишний mode can build a board around. */
    oddTraitVariants: (s) => traitVariantCount(s.heroes),

    names: (s) => s.heroes.map((h) => h.name),
  },

  actions: {
    init() {
      if (Object.keys(this.byKey).length) return;

      /**
       * Abbreviations two heroes both claim ("ss" for Storm Spirit and Shadow
       * Shaman, "es" for Ember Spirit and Earth Spirit) are dropped rather than
       * awarded to whichever the roster lists first — silently sending a typed
       * guess to the wrong hero is worse than not offering the shortcut at all.
       * An abbreviation written out in the alias file is explicit, so it still
       * wins: that is how "es" resolves to Earthshaker.
       */
      const claimed = new Map();
      for (const hero of this.heroes) {
        for (const ab of initials(hero.name)) {
          claimed.set(ab, (claimed.get(ab) ?? new Set()).add(hero.internal));
        }
      }
      const ambiguous = new Set(
        [...claimed].filter(([, heroes]) => heroes.size > 1).map(([ab]) => ab)
      );

      for (const hero of this.heroes) {
        const key = normalize(hero.name);
        this.byKey[key] = hero;

        const aliases = [
          ...(loreNames[hero.internal] ?? []),
          RUSSIAN_NAMES[key],
          INTERNAL_NAMES[key],
          // Valve's internal id, which is often the character's own name and is
          // what guides and mod files spell: nevermore, furion, wisp, magnoceroi.
          hero.internal,
          ...initials(hero.name).filter((ab) => !ambiguous.has(ab)),
        ];
        for (const alias of aliases) {
          const aliasKey = normalize(alias);
          // A key already claimed by a real hero name wins, so an alias can
          // never hijack the full name of somebody else.
          if (aliasKey && !this.byKey[aliasKey]) this.byKey[aliasKey] = hero;
        }
      }
    },

    /**
     * Autocomplete suggestions, best match first.
     *
     * Matches the English name and every alias alike, so "барат", "шторм" and
     * "баланар" all narrow the list the way typing part of the name does.
     */
    suggest(query, limit = 8) {
      const q = normalize(query);
      if (!q) return [];
      return this.heroes
        .map((h) => {
          const ru = RUSSIAN_NAMES[normalize(h.name)];
          return {
            hero: h,
            score: Math.max(
              matchScore(query, h.name),
              ...(loreNames[h.internal] ?? []).map((a) => aliasScore(q, a)),
              ru ? aliasScore(q, ru) : -1
            ),
          };
        })
        .filter((r) => r.score >= 0)
        .sort((a, b) => b.score - a.score || a.hero.name.localeCompare(b.hero.name))
        .slice(0, limit)
        .map((r) => r.hero);
    },

    /**
     * Resolves free text to a hero, or null.
     *
     * Three passes, because the same hero can be typed three ways: the English
     * name, a Russian nickname, or the English name produced by a Russian
     * keyboard layout ("Яугы" → "Zeus").
     */
    find(query) {
      const direct = this.byKey[normalize(query)];
      if (direct) return direct;

      for (const candidate of fromRussianLayout(query)) {
        const hit = this.byKey[normalize(candidate)];
        if (hit) return hit;
      }
      return null;
    },
  },
});