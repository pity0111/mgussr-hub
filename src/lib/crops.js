/**
 * Hero art URLs that aren't shipped in `heroes.json`.
 *
 * The silhouette mode needs a portrait whose background is transparent: the
 * plain `dota_react/heroes/<id>.png` is an opaque 256×144 card, so painting it
 * black fills the whole frame instead of leaving a shape. Valve hosts the
 * matching cut-out next to it under `crops/`, with the alpha channel intact.
 */
const CROP = 'https://cdn.cloudflare.steamstatic.com/apps/dota2/images/dota_react/heroes/crops/';

/** Transparent-background portrait for the silhouette mode. */
export function heroCrop(internal) {
  return internal ? `${CROP}${internal}.png` : null;
}
