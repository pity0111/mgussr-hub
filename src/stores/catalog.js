import { defineStore } from 'pinia';
import itemsPayload from '../data/items.json';
import heroes from '../data/heroes.json';
import { normalize, matchScore } from '../lib/text.js';
import { cleanAbilityText, cleanItemText } from '../lib/prose.js';
import { ABILITY_FIELDS, abilityCellText } from '../lib/compare-catalog.js';

/**
 * Catalogue of the non-hero entities the quiz can deal: items and abilities.
 *
 * Abilities are flattened out of the hero records at load time, since they are
 * always answered together with the hero they belong to and there is no reason
 * to walk the hero tree on every lookup.
 */
function buildAbilities() {
  const out = [];
  for (const hero of heroes) {
    for (const ability of hero.abilities) {
      out.push({
        ...ability,
        id: `${hero.internal}:${ability.id}`,
        abilityId: ability.id,
        internal: ability.id,
        heroName: hero.name,
        heroInternal: hero.internal,
        heroImage: hero.icon,
        // A short label for the answer list: "Storm Hammer (Sven)".
        label: `${ability.displayName ?? ability.name} (${hero.name})`,
      });
    }
  }
  return out;
}

/** Abilities with at least one meaningful number, i.e. ones worth guessing. */
function isGuessable(ability) {
  return (
    ability.damageValue != null ||
    (Array.isArray(ability.cooldowns) && ability.cooldowns.some((n) => n > 0)) ||
    (Array.isArray(ability.manaCosts) && ability.manaCosts.some((n) => n > 0)) ||
    (Array.isArray(ability.durations) && ability.durations.some((n) => n > 0)) ||
    (Array.isArray(ability.castRanges) && ability.castRanges.some((n) => n > 0))
  );
}

export const useCatalogStore = defineStore('catalog', {
  state: () => ({
    items: itemsPayload.items,
    abilities: buildAbilities(),
    itemByKey: {},
    abilityByKey: {},
    /** Valve id -> item, for the build mode. See itemById. */
    itemIdMap: {},
    init: false,
  }),

  getters: {
    /** Items that carry a price, which is what this mode clues on. */
    priceableItems: (s) => s.items.filter((i) => i.cost > 0),

    /**
     * Item lookup by Valve's numeric id.
     *
     * The build data from OpenDota stores ids rather than names, because ids
     * are a third of the size of names in a file this one is loaded from. The
     * map is built once at setup rather than on every render.
     */
    itemById: (s) => s.itemIdMap,

    /** Abilities with enough numbers to be worth guessing. */
    guessableAbilities: (s) => s.abilities.filter(isGuessable),

    /** Items with an active, so the "reveal the active" hint has something. */
    activeItems: (s) => s.items.filter((i) => i.hasActive),

    /**
     * Abilities whose rules text can be read as a clue once the ability and its
     * hero are struck out of it. That filtering is the whole pool: an ability
     * with no description, or one too short to say anything, is unusable.
     */
    describedAbilities: (s) => s.abilities.filter((a) => cleanAbilityText(a)),

    /** Items whose rules text survives having their own name struck out. */
    describedItems: (s) => s.items.filter((i) => cleanItemText(i)),

    /**
     * Distinct questions the catalogue modes can pose, as opposed to how many
     * answers they hold. The item mode clues on a price, so two items that cost
     * the same open the round the same way; the numbers mode clues on a compared
     * profile, so its count is the distinct values across the ability fields.
     */
    priceVariantCount: (s) => new Set(s.items.filter((i) => i.cost > 0).map((i) => i.cost)).size,

    abilityNumberVariantCount: (s) => {
      const abilities = s.abilities.filter(isGuessable);
      return ABILITY_FIELDS.reduce(
        (n, field) => n + new Set(abilities.map((a) => abilityCellText(field, a))).size,
        0
      );
    },
  },

  actions: {
    setup() {
      if (this.init) return;
      this.init = true;
      for (const item of this.items) {
        this.itemByKey[normalize(item.name)] = item;
        this.itemIdMap[item.id] = item;
      }
      for (const ability of this.abilities) {
        // Abilities are keyed by their own name; several heroes share generic
        // names, so the first definition wins and the rest are reachable by
        // their "<ability> <hero>" form.
        const key = normalize(ability.name);
        if (!this.abilityByKey[key]) this.abilityByKey[key] = ability;
        this.abilityByKey[normalize(`${ability.name} ${ability.heroName}`)] = ability;
      }
    },

    findItem(query) {
      return this.itemByKey[normalize(query)] ?? null;
    },

    findAbility(query) {
      return this.abilityByKey[normalize(query)] ?? null;
    },

    suggestItems(query, limit = 8) {
      const q = query.trim();
      if (!q) return [];
      return this.items
        .map((i) => ({ item: i, score: matchScore(q, i.name) }))
        .filter((r) => r.score >= 0)
        .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
        .slice(0, limit)
        .map((r) => r.item);
    },

    suggestAbilities(query, limit = 8) {
      const q = query.trim();
      if (!q) return [];
      return this.abilities
        .filter(isGuessable)
        .map((a) => ({ a, score: Math.max(matchScore(q, a.name), matchScore(q, a.label) - 50) }))
        .filter((r) => r.score >= 0)
        .sort((x, y) => y.score - x.score || x.a.label.localeCompare(y.a.label))
        .slice(0, limit)
        .map((r) => r.a);
    },
  },
});