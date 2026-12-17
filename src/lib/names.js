/**
 * Hero alias tables shared by the lookup and the clue builders.
 *
 * These lived inside the hero store, but the addressee mode has to know every
 * name a hero answers to before it can decide whether a spoken line would give
 * the answer away. Keeping them in a plain module means that rule can be built
 * (and tested) without pulling Pinia in.
 */

/**
 * Internal names that differ from the roster's own id.
 *
 * The wiki and the community use these spellings ("nevermore" for Shadow Fiend,
 * "furion" for Nature's Prophet), so a typed guess has to reach the hero.
 */
export const INTERNAL_NAMES = {
  magnus: 'magnoceroi',
  naturesprophet: 'furion',
  necrophos: 'rotundjere',
  outworlddevourer: 'outworld_destroyer',
  shadowfiend: 'nevermore',
  wisp: 'io',
  Zeus: 'zuus',
};

/**
 * Russian nicknames with no better home.
 *
 * The lore-names file carries most of them, but these are the long-standing
 * community names that have been in the quiz since the start and that players
 * type without thinking. Both sources are merged, so a name here is a fallback
 * for whatever the file is missing rather than a replacement for it.
 */
export const RUSSIAN_NAMES = {
  spiritbreaker: 'баратрум',
  antimage: 'антимаг',
  zeus: 'зевс',
  axe: 'акс',
  invoker: 'инвокер',
  pudge: 'пудж',
  lion: 'лев',
  necrophos: 'некропос',
  juggernaut: 'джаггернаут',
  phantomlancer: 'фантом лансер',
  phantomassassin: 'фантом ассасин',
  naturesprophet: 'натурс пророк',
  crystalmaiden: 'кристальная дева',
  drowranger: 'дроу рейнджер',
  sandking: 'песчаный король',
  warlock: 'варлок',
  witchdoctor: 'ведьмин доктор',
  ogremagi: 'огр маг',
  beastmaster: 'зверолов',
  magnus: 'магнус',
  darkseer: 'тёмный сеер',
  bristleback: 'щетинистый',
  lifestealer: 'пожиратель жизней',
  deathprophet: 'пророк смерти',
  batrider: 'батрайдер',
  centaurwarrunner: 'кентавр',
  chaosknight: 'хаос рыцарь',
  treantprotector: 'треант',
  winterwyvern: 'зимняя виверна',
  disruptor: 'дизраптор',
  underlord: 'андерлорд',
  earthspirit: 'дух земли',
  emberspirit: 'дух огня',
  voidspirit: 'дух пустоты',
  facelessvoid: 'безликий',
  shadowdemon: 'теневой демон',
  ancientapparition: 'древний аппаришн',
  nightstalker: 'ночной сталкер',
  shadowfiend: 'тень',
  shadowshaman: 'теневой шаман',
  dragonknight: 'дракон кнут',
  monkeyking: 'обезьяний король',
  terrorblade: 'террорблейд',
  brewmaster: 'пивовар',
  lonedruid: 'одинокий друид',
  vengefulspirit: 'мстительница',
  queenofpain: 'царица боли',
  wraithking: 'король нежити',
  primalbeast: 'первородный зверь',
};

/**
 * Aliases that would otherwise shadow a real hero.
 *
 * "io" is Io's Russian spelling, but it is also a two-letter Latin string; the
 * derived table doesn't produce it, so it is registered deliberately rather
 * than by accident.
 */
export const SHADOWED = new Set(['io']);
