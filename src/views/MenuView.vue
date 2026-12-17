<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { MODES } from '../stores/game.js';
import { useHeroStore } from '../stores/heroes.js';
import { useCatalogStore } from '../stores/catalog.js';
import { intruderPool } from '../lib/intruder.js';
import HeroGallery from '../components/HeroGallery.vue';

const router = useRouter();
const heroStore = useHeroStore();
const catalog = useCatalogStore();
catalog.setup();

const modes = Object.values(MODES);

/** How many distinct questions a mode can pose — not how many answers. */
const poolSize = computed(() => ({
  ability: heroStore.abilityIconCount,
  quote: heroStore.quoteLineCount,
  stats: heroStore.statVariants,
  loadingscreen: heroStore.withLoadingScreens.length,
  item: catalog.priceVariantCount,
  abilityNumbers: catalog.abilityNumberVariantCount,
  build: heroStore.totalBuilds,
  addressee: heroStore.incomingLineCount,
  intruder: intruderPool(heroStore.withBuilds, catalog.itemIdMap).length,
  silhouette: heroStore.heroes.length,
  pixel: heroStore.heroes.length,
  anatomy: heroStore.anatomyVariants,
  hangman: heroStore.selfQuoteLineCount,
  dispatcher: catalog.describedAbilities.length,
  oddHero: heroStore.oddTraitVariants,
  race: heroStore.heroes.filter((h) => h.stats.race && h.stats.race !== 'Unknown').length,
  itemText: catalog.describedItems.length,
}));

/** Russian plural form for "вариант" — 1 вариант, 2 варианта, 5 вариантов. */
function variantLabel(n) {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return 'вариант';
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return 'варианта';
  return 'вариантов';
}

function play(mode) {
  router.push(`/dota${mode.path}`);
}
</script>

<template>
  <div class="menu">
    <div class="hero">
      <p class="eyebrow"><RouterLink to="/" class="back-link">← Хаб</RouterLink></p>
      <h1 class="fire-text">Dota Guesser</h1>
      <p class="tagline">
        <span class="dot" />
        Угадай героя <span class="sep">·</span> {{ modes.length }} режимов
        <span class="sep">·</span> 8 попыток<span class="caret" />
      </p>
    </div>

    <div class="modes">
      <button
        v-for="(mode, i) in modes"
        :key="mode.id"
        class="mode panel enter"
        :style="{ '--i': i + 1 }"
        @click="play(mode)"
      >
        <span class="mode-flare" aria-hidden="true" />
        <span class="mode-title">{{ mode.title }}</span>
        <span class="dim mode-blurb">{{ mode.blurb }}</span>
        <span class="tag">{{ poolSize[mode.id] }} {{ variantLabel(poolSize[mode.id]) }}</span>
      </button>
    </div>

    <div class="menu-actions">
      <RouterLink class="btn btn-sm btn-ghost" to="/dota/stats">Статистика</RouterLink>
    </div>
    <HeroGallery />
  </div>
</template>

<style scoped>
.menu {
  display: flex;
  flex-direction: column;
  gap: 1.75rem;
}

.hero {
  text-align: center;
  padding-top: 2.25rem;
}
.eyebrow { margin:0 0 .6rem; }
.back-link { color: var(--text-dim); text-decoration:none; font-weight:600; }
.back-link:hover { color: var(--ember); }

h1 {
  margin: 0;
  font-size: clamp(2.8rem, 8vw, 5rem);
  font-weight: 900;
  letter-spacing: -0.035em;
  line-height: 1;
}

.tagline {
  margin: 1rem auto 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.6rem;
  font-size: 1.05rem;
  color: var(--text-dim);
  letter-spacing: 0.04em;
}

.sep {
  color: var(--accent-hot);
  opacity: 0.7;
}

/* A live status dot, pulsing like a lit coal. */
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ember);
  box-shadow: 0 0 10px var(--accent-hot);
  animation: blink 1.9s ease-in-out infinite;
}

@keyframes blink {
  0%,
  100% {
    transform: scale(0.8);
    opacity: 0.55;
  }
  50% {
    transform: scale(1.25);
    opacity: 1;
  }
}

.caret {
  width: 8px;
  height: 1em;
  background: var(--accent);
  animation: caret 1s steps(1) infinite;
}

@keyframes caret {
  50% {
    opacity: 0;
  }
}

.modes {
  display: grid;
  gap: 1.1rem;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr));
}

.mode {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 1.5rem 1.6rem;
  text-align: left;
  cursor: pointer;
}

/* A radial flare rising from under the card on hover — the card itself is the
 * flame, so the sheen sweep stays off these (see the display:none below). */
.mode::after {
  display: none;
}

.mode-flare {
  position: absolute;
  inset: auto -30% -70% -30%;
  height: 120%;
  background: radial-gradient(closest-side, rgba(255, 90, 0, 0.55), transparent 72%);
  opacity: 0;
  transition: opacity 0.35s ease, transform 0.45s ease;
  transform: translateY(18%) scale(0.9);
  pointer-events: none;
}

.mode:nth-child(even) .mode-flare {
  background: radial-gradient(closest-side, rgba(255, 45, 0, 0.55), transparent 72%);
}

@media (hover: hover) {
  .mode:hover {
    border-color: var(--accent);
    background: rgba(255, 90, 0, 0.12);
    transform: translateY(-4px);
    box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5), 0 0 30px rgba(255, 90, 0, 0.3);
  }

  .mode:hover .mode-flare {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.mode:active {
  transform: translateY(-1px) scale(0.99);
}

.mode-title {
  font-size: 1.4rem;
  font-weight: 800;
  position: relative;
}

.mode-blurb {
  font-size: 1rem;
  position: relative;
}

.mode .tag {
  margin-top: 0.3rem;
  position: relative;
}
.menu-actions { display:flex; justify-content:center; }
@media (max-width: 640px), (hover: none) {
  .mode-flare { display: none; }
}
@media (max-width: 640px) {
  .hero { padding-top: 1.5rem; }
  .mode-title, .mode-blurb { overflow-wrap: anywhere; }
  .mode { padding: 1.25rem; }
}
</style>
