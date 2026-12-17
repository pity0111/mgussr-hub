import { defineStore } from 'pinia';
import heroBuilds from '../data/hero-builds.json';
import { useHeroStore } from './heroes.js';
import { useCatalogStore } from './catalog.js';
import { compareHeroes, accuracyScore, deduceProfile } from '../lib/compare.js';
import {
  compareItems,
  itemAccuracy,
  compareAbilities,
  abilityAccuracy,
  deduceAbilityProfile,
} from '../lib/compare-catalog.js';
import { pickFresh, pickBuild, hasFreshBuild, remember, RECENT_MEMORY, BUILD_RECENT_MEMORY } from '../lib/draw.js';
import { pickAddressLines } from '../lib/addressee.js';
import { intruderPool, makeIntruderRound } from '../lib/intruder.js';
import { heroCrop } from '../lib/crops.js';
import { cleanAbilityText, cleanItemText } from '../lib/prose.js';
import { makeOddRound, shuffle } from '../lib/oddone.js';
import { anatomyFactsFor } from '../lib/anatomy.js';
import { attributeLabel, raceLabel, attackTypeLabel } from '../lib/compare.js';
import { loadList, save, wipe } from '../lib/storage.js';

/**
 * Game modes.
 *
 * Most modes deal a hero. `item`, `ability` and `intruder` deal a catalogue
 * entry instead — for `intruder` the hero is the question and the borrowed item
 * is the answer, so it declares itself an item mode — which is why each mode
 * names the entity it clues on and the pool it draws from; everything else
 * (guessing, reveals, sharing) is shared.
 */
export const MODES = {
  ability: {
    id: 'ability',
    path: '/play/ability',
    title: 'Способность',
    blurb: 'Иконка способности — угадай героя',
    unit: 'способность',
    entity: 'hero',
  },
  stats: {
    id: 'stats',
    path: '/play/stats',
    title: 'Характеристики',
    blurb: 'Сужай статы, пока не останется один герой',
    unit: 'попытка',
    entity: 'hero',
  },
  quote: {
    id: 'quote',
    path: '/play/quote',
    title: 'Цитата',
    blurb: 'Русские реплики героя — угадай, кто говорит',
    unit: 'цитата',
    entity: 'hero',
  },
  loadingscreen: {
    id: 'loadingscreen',
    path: '/play/loadingscreen',
    title: 'Загрузочный экран',
    blurb: 'Настоящий игровой экран загрузки — угадай, чей',
    unit: 'попытка',
    entity: 'hero',
  },
  item: {
    id: 'item',
    path: '/play/item',
    title: 'Предмет по цене',
    blurb: 'Цена в золотых — угадай предмет',
    unit: 'предмет',
    entity: 'item',
  },
  abilityNumbers: {
    id: 'abilityNumbers',
    path: '/play/ability-numbers',
    title: 'Способность по числам',
    blurb: 'Урон, перезарядка, мана — угадай скилл',
    unit: 'способность',
    entity: 'ability',
  },
  build: {
    id: 'build',
    path: '/play/build',
    title: 'Герой по сборке',
    blurb: 'Нестандартные сборки из реальных игр — угадай героя',
    unit: 'предмет',
    entity: 'hero',
  },
  addressee: {
    id: 'addressee',
    path: '/play/addressee',
    title: 'Адресат',
    blurb: 'Реплики в чей-то адрес — угадай, кому они сказаны',
    unit: 'цитата',
    entity: 'hero',
  },
  intruder: {
    id: 'intruder',
    path: '/play/intruder',
    title: 'Чужак',
    blurb: 'Четыре предмета героя и один лишний — найди чужой',
    unit: 'предмет',
    entity: 'item',
  },
  silhouette: {
    id: 'silhouette',
    path: '/play/silhouette',
    title: 'Силуэт',
    blurb: 'Чёрная тень вместо портрета — угадай героя',
    unit: 'попытка',
    entity: 'hero',
  },
  pixel: {
    id: 'pixel',
    path: '/play/pixel',
    title: 'Пиксель',
    blurb: 'Портрет из нескольких точек — угадай героя',
    unit: 'попытка',
    entity: 'hero',
  },
  anatomy: {
    id: 'anatomy',
    path: '/play/anatomy',
    title: 'Анатомия',
    blurb: 'Ноги, снаряд и урон оружия — угадай героя по телу',
    unit: 'попытка',
    entity: 'hero',
  },
  hangman: {
    id: 'hangman',
    path: '/play/hangman',
    title: 'Виселица',
    blurb: 'Реплика и пустые клетки — впиши имя героя по буквам',
    unit: 'буква',
    entity: 'hero',
  },
  dispatcher: {
    id: 'dispatcher',
    path: '/play/dispatcher',
    title: 'Диспетчер',
    blurb: 'Описание механики без имени — угадай способность',
    unit: 'способность',
    entity: 'ability',
  },
  oddHero: {
    id: 'oddHero',
    path: '/play/odd-hero',
    title: 'Пятый лишний',
    blurb: 'Четверо героев с общим признаком — найди лишнего',
    unit: 'герой',
    entity: 'hero',
  },
  race: {
    id: 'race',
    path: '/play/race',
    title: 'Раса',
    blurb: 'Портрет героя — угадай его расу за три попытки',
    unit: 'раса',
    entity: 'race',
    maxAttempts: 3,
  },
  itemText: {
    id: 'itemText',
    path: '/play/item-text',
    title: 'Предмет словами',
    blurb: 'Описание без названия — угадай, о каком предмете речь',
    unit: 'предмет',
    entity: 'item',
  },
};

export const MODE_LIST = Object.values(MODES);

/** Hard cap so a bad guessing streak can't drag on forever. */
const MAX_GUESSES = 8;

/** Wrong letters the hangman mode tolerates before the round is lost. */
const HANGMAN_LIVES = 8;

/** Drawn mode ids are lower-case in the route, except the camelCase ones. */
export const MODE_IDS = [
  'ability',
  'stats',
  'quote',
  'loadingscreen',
  'item',
  'abilityNumbers',
  'build',
  'addressee',
  'intruder',
  'silhouette',
  'pixel',
  'anatomy',
  'hangman',
  'dispatcher',
  'oddHero',
  'race',
  'itemText',
];

export const useGameStore = defineStore('game', {
  state: () => ({
    mode: 'stats',
    hero: null,
    item: null,
    ability: null,
    /** The six items on the table in the build mode. */
    build: null,
    /** Which of the hero's builds that is, so its real game can be quoted. */
    buildKey: null,
    /** Where that build was seen: carry / mid / offlane / jungle. */
    buildPosition: null,
    /** Reveal order for the build-mode facts, shuffled once per round. */
    buildFactOrder: null,
    /** Incoming lines on the table in the addressee mode. */
    lines: null,
    /** The intruder board: the five items, which are the hero's, and the sample. */
    intruder: null,
    /** Odd-one-out board: the five heroes, which four agree, and on what. */
    odd: null,
    /** The race round: the subject hero (in `hero`) and its four race options. */
    race: null,
    /** Hangman progress: the letters already called and the ones that missed. */
    hangman: null,
    guesses: [],
    revealed: 1,
    status: 'idle', // idle | playing | won | lost
    round: 0,
    /**
     * Finished rounds, newest first, capped at 50. Loaded from localStorage so
     * the stats survive a reload; `record` writes it back on every change.
     */
    history: loadList('history'),
    /**
     * Recently drawn answers per mode, newest first. Not shown anywhere — it
     * only steers the draw so a mode doesn't repeat itself round after round.
     */
    recentByMode: {},
  }),

  getters: {
    /** The entity this round is asking about. */
    answer(s) {
      switch (s.mode) {
        case 'item':
        case 'intruder':
        case 'itemText':
          return s.item;
        case 'abilityNumbers':
        case 'dispatcher':
          return s.ability;
        case 'race':
          return s.race;
        default:
          return s.hero;
      }
    },

    isOver: (s) => s.status === 'won' || s.status === 'lost',

    /** Attempts this mode allows before the round is lost. */
    guessLimit: (s) => MODES[s.mode]?.maxAttempts ?? MAX_GUESSES,

    attemptCount(s) {
      if (s.mode === 'hangman' && s.hangman) return s.hangman.wrong.length;
      return s.guesses.length;
    },

    attemptsLeft(s) {
      if (s.mode === 'hangman' && s.hangman) {
        return Math.max(0, HANGMAN_LIVES - s.hangman.wrong.length);
      }
      return Math.max(0, (MODES[s.mode]?.maxAttempts ?? MAX_GUESSES) - s.guesses.length);
    },

    visibleAbilities(s) {
      if (s.mode !== 'ability' || !s.hero) return [];
      // The icon is the clue here, so only reveal abilities that have one.
      return s.hero.abilities.filter((a) => a.image).slice(0, s.revealed);
    },

    visibleQuotes(s) {
      if (s.mode !== 'quote' || !s.hero) return [];
      return s.hero.quotes.slice(0, s.revealed);
    },

    /** Incoming lines shown so far, with the speaker resolved for the clue. */
    visibleAddressLines(s) {
      if (s.mode !== 'addressee' || !s.lines) return [];
      const heroStore = useHeroStore();
      return s.lines.slice(0, s.revealed).map((l) => ({
        ...l,
        speaker: heroStore.byInternal[l.speaker] ?? null,
      }));
    },

    /**
     * Body-plan facts for the anatomy mode, in reveal order.
     *
     * These are the numbers the stats mode never touches — legs, projectile
     * speed, weapon damage — so the two modes can't be solved the same way.
     */
    anatomyFacts(s) {
      if (s.mode !== 'anatomy' || !s.hero) return [];
      return anatomyFactsFor(s.hero);
    },

    /**
     * The mechanics text of the answer ability, plus the facts that whittle it
     * down. The description is the whole opening clue and is always shown; the
     * later tiers name the type, the owner and finally the numbers.
     */
    dispatcherHints(s) {
      if (s.mode !== 'dispatcher' || !s.ability) return [];
      const a = s.ability;
      const facts = [
        { key: 'text', label: 'Механика', text: cleanAbilityText(a) ?? a.description ?? '—' },
      ];

      const bits = [a.isUltimate ? 'Ультимейт' : a.isPassive ? 'Пассивная' : 'Активная'];
      if (a.damageType) bits.push(damageLabel(a.damageType));
      if (a.behavior) bits.push(behaviorLabel(a.behavior));
      facts.push({ key: 'type', label: 'Тип', text: bits.join(' · ') });

      facts.push({ key: 'hero', label: 'Герой', text: a.heroName });

      const level = Math.max(1, a.maxLevel ?? a.cooldowns?.length ?? 1);
      const numbers = [];
      const cd = a.cooldowns?.[level - 1];
      if (cd != null) numbers.push(`${cd}с`);
      const mana = a.manaCosts?.[level - 1];
      if (mana != null) numbers.push(`${mana} маны`);
      facts.push({
        key: 'numbers',
        label: `Ур. ${level}`,
        text: numbers.length ? numbers.join(' · ') : '—',
      });

      return facts;
    },

    /** Item rules text plus the facts that narrow it down, one per miss. */
    itemTextFacts(s) {
      if (s.mode !== 'itemText' || !s.item) return [];
      const item = s.item;
      return [
        { key: 'text', label: 'Описание', text: cleanItemText(item) ?? item.description ?? '—' },
        { key: 'category', label: 'Категория', text: item.category ?? '—' },
        {
          key: 'active',
          label: 'Активность',
          text: item.hasActive ? `Активный · КД ${item.activeCooldown ?? '?'}с` : 'Пассивный',
        },
        { key: 'cost', label: 'Цена', text: `${item.cost} зол.` },
      ];
    },

    /**
     * The five items on the intruder table.
     *
     * Each miss marks one more of the hero's real items as "he buys this",
     * which is the whole hint: once four of five are labelled, the odd one out
     * is the answer. Before that, `hinted` is false everywhere and the board is
     * just five items with no tells.
     */
    intruderBoard(s) {
      if (s.mode !== 'intruder' || !s.intruder) return null;
      const catalog = useCatalogStore();
      catalog.setup();
      let left = this.isOver ? s.intruder.board.length : Math.max(0, s.revealed - 1);
      const items = s.intruder.board.map((slot) => {
        const item = catalog.itemIdMap[slot.id];
        const hinted = slot.own && left > 0;
        if (hinted) left -= 1;
        return {
          id: slot.id,
          internal: item?.internal ?? null,
          name: item?.name ?? '',
          image: item?.image ?? null,
          own: slot.own,
          n: slot.n,
          hinted,
        };
      });
      return { hero: s.hero, games: s.intruder.games, builds: s.intruder.builds, items };
    },

    /**
     * The odd-one-out board.
     *
     * Like the intruder board, the hint is a count: each miss names the shared
     * trait and labels one more of the four that have it, so by the fourth miss
     * only the odd hero is left unlabelled. `members` carries the pictures and
     * the label to stamp on each hinted card.
     */
    oddBoard(s) {
      if (s.mode !== 'oddHero' || !s.odd) return null;
      const heroStore = useHeroStore();
      let left = this.isOver ? s.odd.members.length : Math.max(0, s.revealed - 1);
      const valueLabel = propertyValueLabel(s.odd.propertyKey, s.odd.value);
      const members = s.odd.members.map((m) => {
        const hero = heroStore.byInternal[m.internal];
        const hinted = m.shared && left > 0;
        if (hinted) left -= 1;
        return {
          internal: m.internal,
          name: hero?.name ?? '',
          image: hero?.icon ?? hero?.image ?? null,
          shared: m.shared,
          value: valueLabel,
          hinted,
        };
      });
      return {
        members,
        propertyLabel: s.odd.propertyLabel,
        valueLabel,
        revealProperty: this.isOver || s.revealed >= 2,
      };
    },

    /** The four race buttons for the race mode, in presentation order. */
    raceOptions(s) {
      if (s.mode !== 'race' || !s.race) return [];
      return s.race.options;
    },

    /**
     * Loading-screen crop. The frame opens up with each failed guess; the source
     * is a wide illustration, so the view pans across the scene rather than
     * zooming into a square portrait.
     */
    loadingStyle(s) {
      if (s.mode !== 'loadingscreen' || !s.hero) return {};
      const t = Math.min(1, (s.revealed - 1) / 4);
      const scale = 2.6 - 1.7 * t;
      /**
       * Focal point of the crop.
       *
       * Sitting dead centre every time made the opening frame feel identical no
       * matter the hero, and it wasted the artwork — loading screens put their
       * subject off to one side more often than not. So the point is seeded per
       * hero and pushed out toward an edge rather than clustered at 50%/50%,
       * and the pan eases back to the middle only as the frame opens up.
       */
      const seed = (s.hero.id ?? 1) * 2654435761 % 1000;
      const ex = [-34, -18, 18, 34][seed % 4];
      const ey = [-22, -10, 10, 22][Math.floor(seed / 4) % 4];
      const x = 50 + ex * (1 - t);
      const y = 50 + ey * (1 - t);
      return {
        transform: `scale(${scale.toFixed(2)})`,
        objectPosition: `${x.toFixed(1)}% ${y.toFixed(1)}%`,
      };
    },

    /** The image to show for the loading-screen clue, real screen preferred. */
    loadingImage(s) {
      return s.hero?.loadingScreen ?? s.hero?.wideImage ?? null;
    },

    /** True when the clue is a real in-game screen rather than the fallback. */
    loadingIsReal(s) {
      return Boolean(s.hero?.loadingScreen);
    },

    /**
     * Portrait for the silhouette mode: the transparent-background cut-out, not
     * the opaque card. Painting the card black would just fill the frame.
     */
    silhouetteImage(s) {
      return s.hero ? heroCrop(s.hero.internal) : null;
    },

    /** How many clue tiers this answer can ever reveal, per mode. */
    maxReveal(s) {
      const answer = s.item ?? s.ability ?? s.hero;
      if (!answer) return 1;
      switch (s.mode) {
        case 'ability':
          return Math.min(s.hero.abilities.filter((a) => a.image).length, 5);
        case 'quote':
          return Math.min(s.hero.quotes.length, 4);
        case 'addressee':
          return Math.min(s.lines?.length ?? 1, 4);
        case 'intruder':
          return 5;
        case 'oddHero':
          return 5;
        case 'abilityNumbers':
          return 5;
        case 'dispatcher':
        case 'itemText':
          return 4;
        case 'build':
          // Outcome, length, date and the three commonest items. Four facts, so
          // a long losing streak runs out of new information rather than showing
          // empty rows.
          return 4;
        case 'hangman':
        case 'race':
          return 1;
        default:
          return 5;
      }
    },

    /**
     * The build on the table, as item records.
     *
     * All six slots at once: this is the question, not a hint that unfolds, so
     * hiding slots would only make the player wait for the same information.
     * They arrive in the order the script recorded them — cheapest first, the
     * way an inventory fills — so the row reads like someone buying the game.
     */
    visibleBuild(s) {
      if (s.mode !== 'build' || !s.build) return [];
      const catalog = useCatalogStore();
      catalog.setup();
      return s.build.map((id) => catalog.itemIdMap[id]).filter(Boolean);
    },

    /**
     * Facts about the answer, taken from the one game the build came from.
     *
     * These are not averages. The outcome and the clock reading belong to a
     * single real match that OpenDota has parsed, so "победил" and "47:12" are
     * what happened in that game rather than a tendency. The three most-played
     * items are the only derived figure here, and they carry their share.
     */
    buildStats(s) {
      if (s.mode !== 'build' || !s.hero) return [];
      const catalog = useCatalogStore();
      catalog.setup();
      const entry = heroBuilds[s.hero.internal];
      const build = entry?.builds?.find((b) => b.key === s.buildKey);
      if (!entry || !build) return [];

      const facts = [];

      facts.push({
        key: 'outcome',
        label: 'Исход той игры',
        text: build.won ? 'Победа' : 'Поражение',
        tone: build.won ? 'good' : 'bad',
      });

      const m = Math.floor(build.duration / 60);
      const sec = build.duration % 60;
      facts.push({
        key: 'duration',
        label: 'Длительность',
        text: `${m}:${String(sec).padStart(2, '0')}`,
      });

      facts.push({
        key: 'playedAt',
        label: 'Сыграно',
        text: new Date(build.playedAt * 1000).toLocaleDateString('ru-RU', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }),
      });

      const top = (entry.top ?? [])
        .map((t) => ({
          id: t.id,
          image: catalog.itemIdMap[t.id]?.image ?? null,
          share: t.share,
        }))
        .filter((t) => t.image);
      if (top.length) {
        facts.push({ key: 'top', label: 'Чаще всего берут', kind: 'items', entries: top });
      }

      // Order the lines by this round's shuffled plan, so which fact shows first
      // is not always the same.
      const order = s.buildFactOrder ?? ['outcome', 'duration', 'playedAt', 'top'];
      return facts.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
    },

    /** Hero stats table, one comparison pass per guess. */
    statRows(s) {
      if (s.mode !== 'stats' || !s.hero) return [];
      return s.guesses.map((g) => {
        const rows = compareHeroes(g.entity, s.hero);
        return { entity: g.entity, rows, score: accuracyScore(rows) };
      });
    },

    /** Deduced answer profile shown above the attempt cards. */
    statProfile(s) {
      if (s.mode !== 'stats' || !s.hero) return [];
      return deduceProfile(this.statRows, s.hero, this.isOver);
    },

    /** Item comparison table. */
    itemRows(s) {
      if (s.mode !== 'item' || !s.item) return [];
      return s.guesses.map((g) => {
        const rows = compareItems(g.entity, s.item);
        return { entity: g.entity, rows, score: itemAccuracy(rows) };
      });
    },

    /** Ability comparison table. */
    abilityRows(s) {
      if (s.mode !== 'abilityNumbers' || !s.ability) return [];
      return s.guesses.map((g) => {
        const rows = compareAbilities(g.entity, s.ability);
        return { entity: g.entity, rows, score: abilityAccuracy(rows) };
      });
    },

    /** Deduced answer profile shown above the ability attempt cards. */
    abilityProfile(s) {
      if (s.mode !== 'abilityNumbers' || !s.ability) return [];
      return deduceAbilityProfile(this.abilityRows, s.ability, this.isOver);
    },

    /**
     * Item hints, revealed one per failed guess.
     * Price is always visible; the rest fill in as the player burns attempts.
     */
    itemHints(s) {
      if (s.mode !== 'item' || !s.item) return null;
      const item = s.item;
      return {
        cost: item.cost,
        showCategory: s.revealed >= 2,
        category: item.category,
        showStats: s.revealed >= 3,
        stats: item.stats ?? [],
        showActive: s.revealed >= 4,
        hasActive: item.hasActive,
        activeCooldown: item.activeCooldown,
      };
    },
  },

  actions: {
    /** Eligible pool for a mode. */
    pool(modeId) {
      const heroStore = useHeroStore();
      const catalog = useCatalogStore();
      switch (modeId) {
        case 'ability':
          return heroStore.withAbilities;
        case 'quote':
          return heroStore.withQuotes;
        case 'loadingscreen':
          return heroStore.withLoadingScreens;
        case 'item':
          return catalog.priceableItems;
        case 'itemText':
          return catalog.describedItems;
        case 'abilityNumbers':
          return catalog.guessableAbilities;
        case 'dispatcher':
          return catalog.describedAbilities;
        case 'build':
          return heroStore.withBuilds;
        case 'addressee':
          return heroStore.withAddressee;
        case 'intruder': {
          // The item-id map is built lazily; the pool filter needs it to reject
          // articles that no longer exist in the catalogue.
          catalog.setup();
          return intruderPool(heroStore.withBuilds, catalog.itemIdMap);
        }
        case 'race':
          return heroStore.heroes.filter((h) => h.stats.race && h.stats.race !== 'Unknown');
        case 'hangman':
          // The clue is one of the hero's own lines, so a hero with none to
          // show cannot be dealt.
          return heroStore.withSelfQuotes;
        case 'oddHero':
          return heroStore.heroes;
        default:
          return heroStore.heroes;
      }
    },

    start(modeId) {
      const catalog = useCatalogStore();
      const heroStore = useHeroStore();
      this.mode = modeId;
      this.hero = null;
      this.item = null;
      this.ability = null;
      this.build = null;
      this.buildKey = null;
      this.buildPosition = null;
      this.buildFactOrder = null;
      this.lines = null;
      this.intruder = null;
      this.odd = null;
      this.race = null;
      this.hangman = null;

      const pool = this.pool(modeId);

      if (modeId === 'build' && pool.length) {
        // The build is part of the answer, so the draw has to avoid a specific
        // hero+items pair rather than just a hero.
        const recent = this.recentByMode[modeId];
        const entry = pickFresh(
          pool,
          (recent ?? []).map((k) => k.split(':')[0]),
          // A hero whose every build is spent would fall back inside pickBuild
          // and hand back a repeat; prefer one that still has a fresh build.
          (e) => hasFreshBuild(e, recent)
        );
        const build = pickBuild(entry, recent);
        this.hero = entry.hero;
        this.build = build.items;
        this.buildKey = build.key;
        this.buildPosition = build.position;
        // Reveal the facts in a random order, chosen once here so they stay put
        // for the whole round instead of reshuffling on every render.
        this.buildFactOrder = shuffle(['outcome', 'duration', 'playedAt', 'top']);
        this.recentByMode = {
          ...this.recentByMode,
          [modeId]: remember(recent, `${entry.hero.internal}:${build.key}`, BUILD_RECENT_MEMORY),
        };
      } else if (modeId === 'intruder' && pool.length) {
        // The board is built per round: the answer is the borrowed item, but
        // the no-repeat rule tracks the hero whose kit was shown.
        const recent = this.recentByMode[modeId];
        const entry = pickFresh(pool, recent);
        const round = makeIntruderRound(entry, pool, catalog.itemIdMap);
        this.hero = entry.hero;
        this.item = catalog.itemIdMap[round.foreignId] ?? null;
        this.intruder = round;
        this.recentByMode = {
          ...this.recentByMode,
          [modeId]: remember(recent, entry.hero.internal, RECENT_MEMORY),
        };
      } else if (modeId === 'oddHero' && pool.length) {
        // The board picks its own five heroes; only the odd one is remembered,
        // since that is the answer the player is being asked to find.
        const recent = this.recentByMode[modeId];
        let round = makeOddRound(heroStore.heroes);
        for (let i = 0; i < 24 && round; i += 1) {
          const oddInternal = round.members.find((m) => !m.shared)?.internal;
          if (!(recent ?? []).includes(oddInternal)) break;
          round = makeOddRound(heroStore.heroes);
        }
        if (round) {
          const oddInternal = round.members.find((m) => !m.shared)?.internal;
          this.hero = heroStore.byInternal[oddInternal] ?? null;
          this.odd = round;
          this.recentByMode = {
            ...this.recentByMode,
            [modeId]: remember(recent, oddInternal, RECENT_MEMORY),
          };
        }
      } else if (modeId === 'race' && pool.length) {
        // The race is the answer; the hero is only the illustration of it.
        const chosen = pickFresh(pool, this.recentByMode[modeId]);
        this.hero = chosen;
        const answerRace = chosen.stats.race;
        const decoys = shuffle(
          [...new Set(pool.map((h) => h.stats.race))].filter(
            (r) => r && r !== 'Unknown' && r !== answerRace
          )
        ).slice(0, 3);
        const options = shuffle([answerRace, ...decoys]).map((race) => ({
          id: race,
          name: raceLabel(race),
          label: raceLabel(race),
        }));
        this.race = {
          id: answerRace,
          name: raceLabel(answerRace),
          label: raceLabel(answerRace),
          options,
        };
        this.recentByMode = {
          ...this.recentByMode,
          [modeId]: remember(this.recentByMode[modeId], chosen.internal, RECENT_MEMORY),
        };
      } else if (modeId === 'hangman' && pool.length) {
        const chosen = pickFresh(pool, this.recentByMode[modeId]);
        this.hero = chosen;
        // One clean line, frozen for the round so it does not change under the
        // player as letters are called.
        const lines = heroStore.selfQuotes[chosen.internal] ?? [];
        const quote = lines[Math.floor(Math.random() * lines.length)] ?? null;
        this.hangman = { guessed: [], wrong: [], quote };
        this.recentByMode = {
          ...this.recentByMode,
          [modeId]: remember(this.recentByMode[modeId], chosen.internal, RECENT_MEMORY),
        };
      } else if (pool.length) {
        const chosen = pickFresh(pool, this.recentByMode[modeId]);
        if (modeId === 'item' || modeId === 'itemText') this.item = chosen;
        else if (modeId === 'abilityNumbers' || modeId === 'dispatcher') this.ability = chosen;
        else this.hero = chosen;

        if (modeId === 'addressee') {
          this.lines = pickAddressLines(heroStore.incomingLines[chosen.internal] ?? [], 4);
        }

        // Remember the draw so the next round in this mode avoids it.
        const key = chosen.internal ?? chosen.id;
        this.recentByMode = {
          ...this.recentByMode,
          [modeId]: remember(this.recentByMode[modeId], key, RECENT_MEMORY),
        };
      }

      this.guesses = [];
      this.revealed = 1;
      this.status = 'playing';
      this.round += 1;
    },

    /** Resolves free text to whatever this mode is asking about. */
    resolve(value) {
      const heroStore = useHeroStore();
      const catalog = useCatalogStore();
      if (typeof value === 'object' && value) return value;
      switch (this.mode) {
        case 'item':
        case 'intruder':
        case 'itemText':
          return catalog.findItem(value);
        case 'abilityNumbers':
        case 'dispatcher':
          return catalog.findAbility(value);
        default:
          return heroStore.find(value);
      }
    },

    guess(input) {
      if (this.status !== 'playing') return { correct: false, duplicate: false, entity: null };

      const entity = this.resolve(input);
      if (!entity) return { correct: false, duplicate: false, entity: null };

      const key =
        this.mode === 'abilityNumbers' || this.mode === 'dispatcher' || this.mode === 'race'
          ? entity.id
          : entity.internal;

      if (this.guesses.some((g) => g.key === key)) {
        return { correct: true, duplicate: true, entity };
      }

      const answerKey =
        this.mode === 'item' || this.mode === 'intruder' || this.mode === 'itemText'
          ? this.item?.internal
          : this.mode === 'abilityNumbers' || this.mode === 'dispatcher'
            ? this.ability?.id
            : this.mode === 'race'
              ? this.race?.id
              : this.hero?.internal;

      const correct = key === answerKey;
      this.guesses.push({ key, entity, correct });

      if (correct) {
        this.status = 'won';
        this.revealed = this.maxReveal;
        this.record({ won: true, guesses: this.guesses.length });
      } else if (this.guesses.length >= this.guessLimit) {
        this.status = 'lost';
        this.record({ won: false, guesses: this.guesses.length });
      } else {
        this.revealed = Math.min(this.maxReveal, this.revealed + 1);
      }

      return { correct, duplicate: false, entity };
    },

    /**
     * Calls a letter in the hangman mode.
     *
     * Letters don't go through `guess`: a hit reveals a blank rather than being
     * an attempt, and only the misses are spent, so the two counters (revealed
     * letters and lives left) are tracked separately from `guesses`.
     */
    pickLetter(letter) {
      if (this.mode !== 'hangman' || this.status !== 'playing' || !this.hangman || !this.hero) {
        return;
      }
      const guessLetter = String(letter).toUpperCase();
      if (!/^[A-Z]$/.test(guessLetter)) return;
      if (this.hangman.guessed.includes(guessLetter)) return;
      this.hangman.guessed.push(guessLetter);

      const name = this.hero.name.toUpperCase();
      if (name.includes(guessLetter)) {
        const remaining = [...new Set(name.split('').filter((c) => /[A-Z]/.test(c)))].filter(
          (c) => !this.hangman.guessed.includes(c)
        );
        if (!remaining.length) {
          this.status = 'won';
          this.revealed = this.maxReveal;
          this.record({ won: true, guesses: this.hangman.wrong.length });
        }
      } else {
        this.hangman.wrong.push(guessLetter);
        if (this.hangman.wrong.length >= HANGMAN_LIVES) {
          this.status = 'lost';
          this.revealed = this.maxReveal;
          this.record({ won: false, guesses: this.hangman.wrong.length });
        }
      }
    },

    surrender() {
      if (this.status !== 'playing') return;
      this.status = 'lost';
      this.revealed = this.maxReveal;
      this.record({ won: false, guesses: this.guesses.length });
    },

    record(result) {
      const answer = this.answer;
      this.history.unshift({
        mode: this.mode,
        answer: answer?.name ?? answer?.label ?? '—',
        ...result,
      });
      if (this.history.length > 50) this.history.pop();
      save('history', this.history);
    },

    /** Wipe the saved tally, both in memory and in storage. */
    resetHistory() {
      this.history = [];
      wipe('history');
    },

    shareText() {
      const answer = this.answer;
      if (!answer) return '';
      const mode = MODES[this.mode];
      const attempts = this.attemptCount;
      const verdict = this.status === 'won' ? 'угадал' : 'не угадал';
      const label = answer.name ?? answer.label;
      const tried =
        this.mode === 'hangman'
          ? (this.hangman?.wrong ?? [])
          : this.guesses.map((g) => g.entity?.name ?? g.entity?.label).filter(Boolean);
      return [
        `Dota Guesser · ${mode.title}`,
        `${label} — ${verdict} за ${attempts} ${plural(attempts, mode.unit)}`,
        tried.length ? `Мои попытки: ${tried.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join('\n');
    },
  },
});

/** Russian name for a hero trait value, used by the odd-one-out labels. */
function propertyValueLabel(key, value) {
  if (value === null || value === undefined) return '—';
  switch (key) {
    case 'primaryAttribute':
      return attributeLabel(value);
    case 'attackType':
      return attackTypeLabel(value);
    case 'race':
      return raceLabel(value);
    case 'legs':
      return value === 0 ? 'ни одной' : String(value);
    default:
      return String(value);
  }
}

/** Damage type of an ability, in Russian. */
function damageLabel(code) {
  const labels = { Physical: 'Физический', Magical: 'Магический', Pure: 'Чистый' };
  return labels[code] ?? code;
}

/** Targeting behaviour of an ability, in Russian. */
function behaviorLabel(code) {
  const labels = {
    'No Target': 'Без цели',
    'Unit Target': 'По цели',
    'Point Target': 'По точке',
    Aura: 'Аура',
    Passive: 'Пассивно',
    Toggle: 'Переключаемая',
    'Channeled': 'Канал',
  };
  return labels[code] ?? code;
}

const PLURAL_TWO = {
  'попытка': 'попытки',
  'цитата': 'цитаты',
  'предмет': 'предмета',
  'способность': 'способности',
  'герой': 'героя',
  'раса': 'расы',
  'буква': 'буквы',
};

const PLURAL_MANY = {
  'попытка': 'попыток',
  'цитата': 'цитат',
  'предмет': 'предметов',
  'способность': 'способностей',
  'герой': 'героев',
  'раса': 'рас',
  'буква': 'букв',
};

function plural(n, unit) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return unit;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) {
    return PLURAL_TWO[unit] ?? `${unit}и`;
  }
  return PLURAL_MANY[unit] ?? `${unit}ов`;
}