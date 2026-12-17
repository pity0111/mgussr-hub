/**
 * Icon registry for the comparison tables.
 *
 * Three sources, because no single one covers what the tables need:
 *
 *  - Valve's own attribute glyphs, served from the Steam CDN. These are the
 *    four on dota2.com/hero/<name>, and they're the only ones Valve ships as
 *    files — everything else on that site is an inline SVG in the bundle.
 *  - Six glyphs taken from the Dota 2 wiki and copied into public/icons/, so
 *    the page doesn't depend on the wiki's Referer filtering (its nocookie host
 *    answers outside referrers with a placeholder image).
 *  - A handful drawn here for rows Valve and the wiki have no icon for:
 *    health, roles, growth, attack rate, release year.
 *
 * Every entry resolves to either `{ src }` or `{ vb, d }`, and StatIcon.vue
 * renders the matching form.
 */

const STEAM = 'https://cdn.steamstatic.com/apps/dota2/images/dota_react/icons/';

/** Attribute glyphs by hero attribute code (`str` | `agi` | `int` | `all`). */
const ATTRIBUTE = {
  str: { src: `${STEAM}hero_strength.png` },
  agi: { src: `${STEAM}hero_agility.png` },
  int: { src: `${STEAM}hero_intelligence.png` },
  all: { src: `${STEAM}hero_universal.png` },
};

const BASE = import.meta.env.BASE_URL ?? '/';

/** Glyphs downloaded from the wiki into public/icons/. */
const LOCAL = (file) => ({ src: `${BASE}icons/${file}` });

/** Stroke paths in a 24×24 box, drawn to match the wiki glyphs' weight. */
const SVG = (d) => ({ vb: '0 0 24 24', d });

const DRAWN = {
  health: SVG('M12 20.7C6.8 17.3 3.5 14 3.5 10.2A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 8.5 3.2c0 3.8-3.3 7.1-8.5 10.5z'),
  roles: SVG('M4.5 4.5h7.2l7.8 7.8-7.2 7.2-7.8-7.8zM8.6 8.6h.01'),
  growth: SVG('M3.8 16.6l5-5 3.4 3.4 7-7M14.6 8H20v5.4'),
  attackRate: SVG('M12 21a9 9 0 1 1 0-18 9 9 0 0 1 0 18zM12 7.4V12l3.3 2.1'),
  year: SVG('M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4'),
  value: SVG('M4.5 19.5h15M7.2 16.6V10M11.6 16.6V5.6M16 16.6v-4.2'),
  // A race glyph: two figures reading as "kindred".
  race: SVG('M9 4.8a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zM3.6 19.6c0-3 2.4-5.2 5.4-5.2s5.4 2.2 5.4 5.2M16.4 6.2a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2zM15 12.9c3 0 5.4 2 5.4 4.7'),
  // Ability-number glyphs: drawn here since Valve and the wiki have no icons
  // for these tooltip figures.
  cooldown: SVG('M19.5 12a7.5 7.5 0 1 1-2.3-5.4M19.5 3.6v3.6h-3.6'),
  mana: SVG('M12 3.4c3.3 3.9 5.5 6.5 5.5 9.2a5.5 5.5 0 1 1-11 0c0-2.7 2.2-5.3 5.5-9.2z'),
  duration: SVG('M7.5 3.5h9M7.5 20.5h9M8.6 3.5v3.2c0 2.1 3.4 3.4 3.4 5.3s-3.4 3.2-3.4 5.3v3.2M15.4 3.5v3.2c0 2.1-3.4 3.4-3.4 5.3s3.4 3.2 3.4 5.3v3.2'),
  castRange: SVG('M12 3.4v3.1M12 17.5v3.1M3.4 12h3.1M17.5 12h3.1M12 5.3a6.7 6.7 0 1 0 0 13.4 6.7 6.7 0 0 0 0-13.4zM12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2z'),
  ultimate: SVG('M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z'),
  passive: SVG('M2.6 12S6.1 5.6 12 5.6 21.4 12 21.4 12 17.9 18.4 12 18.4 2.6 12 2.6 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'),
  scepter: SVG('M5 19.8l8.3-8.3M13.6 3.6l.9 1.9 1.9.9-1.9.9-.9 1.9-.9-1.9-1.9-.9 1.9-.9z'),
  // Aghanim's Shard: a faceted stone, distinct from the scepter's wand.
  shard: SVG('M12 3.2l6.4 6.1-2.4 9.1H8L5.6 9.3zM12 3.2L8 18.4M12 3.2l4 15.2M5.6 9.3h12.8'),
  melee: LOCAL('melee.png'),
  ranged: LOCAL('ranged.png'),
  damage: LOCAL('damage.png'),
  armor: LOCAL('armor.png'),
  moveSpeed: LOCAL('movespeed.png'),
  attribute: LOCAL('attribute.png'),
};

const ICONS = { ...ATTRIBUTE, ...DRAWN };

/** Icon entry by name; unknown names simply render nothing. */
export function iconDef(name) {
  return name ? ICONS[name] ?? null : null;
}
