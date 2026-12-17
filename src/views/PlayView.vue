<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import HeroGallery from '../components/HeroGallery.vue';
import { useGameStore, MODES } from '../stores/game.js';
import { useHeroStore } from '../stores/heroes.js';
import { useCatalogStore } from '../stores/catalog.js';
import HeroInput from '../components/HeroInput.vue';
import CatalogInput from '../components/CatalogInput.vue';
import ClueAbility from '../components/ClueAbility.vue';
import StatProfile from '../components/StatProfile.vue';
import TriedHero from '../components/TriedHero.vue';
import ClueQuote from '../components/ClueQuote.vue';
import ClueBuild from '../components/ClueBuild.vue';
import ClueLoadingScreen from '../components/ClueLoadingScreen.vue';
import ClueItem from '../components/ClueItem.vue';
import ClueAddressee from '../components/ClueAddressee.vue';
import ClueAnatomy from '../components/ClueAnatomy.vue';
import ClueSilhouette from '../components/ClueSilhouette.vue';
import CluePixel from '../components/CluePixel.vue';
import ClueIntruder from '../components/ClueIntruder.vue';
import ClueFacts from '../components/ClueFacts.vue';
import ClueHangman from '../components/ClueHangman.vue';
import ClueOddHero from '../components/ClueOddHero.vue';
import ClueRace from '../components/ClueRace.vue';
import CatalogClue from '../components/CatalogClue.vue';

const route = useRoute();
const router = useRouter();
const game = useGameStore();
const heroStore = useHeroStore();
const catalog = useCatalogStore();

const copied = ref(false);
const shake = ref(false);

const mode = computed(() => MODES[toModeId(route.params.mode)] ?? MODES.stats);
const isCatalog = computed(() => mode.value.entity !== 'hero');
const solved = computed(() => game.status !== 'playing');

/** Routes use kebab-case, mode ids use camelCase. */
function toModeId(param) {
  if (!param) return null;
  return String(param).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

watch(
  () => route.params.mode,
  (id) => {
    const modeId = toModeId(id);
    if (!MODES[modeId]) return;
    catalog.setup();
    game.start(modeId);
    shake.value = false;
  },
  { immediate: true }
);

const cmpLabels = computed(() => ({ kind: mode.value.entity, revealed: game.revealed }));

/** Item ids already clicked in the intruder mode, so their cards can grey out. */
const intruderTried = computed(() => game.guesses.map((g) => g.entity?.id).filter(Boolean));

/** Hero internals already clicked in the odd-one-out mode. */
const oddTried = computed(() => game.guesses.map((g) => g.entity?.internal).filter(Boolean));

/** Race ids already clicked in the race mode. */
const raceTried = computed(() => game.guesses.map((g) => g.entity?.id).filter(Boolean));

/**
 * Modes whose guess box lives inside the clue itself: you click a card, a
 * button or a keyboard key instead of typing. The text field would be noise.
 */
const CLICK_MODES = {
  intruder: 'РљР»РёРєРЅРё РїРѕ РїСЂРµРґРјРµС‚Сѓ, РєРѕС‚РѕСЂС‹Р№ РіРµСЂРѕР№ РЅРµ РїРѕРєСѓРїР°РµС‚.',
  oddHero: 'РљР»РёРєРЅРё РїРѕ РіРµСЂРѕСЋ, РєРѕС‚РѕСЂС‹Р№ РЅРµ РїРѕРґС…РѕРґРёС‚ РїРѕРґ РѕР±С‰РёР№ РїСЂРёР·РЅР°Рє.',
  race: 'Р’С‹Р±РµСЂРё СЂР°СЃСѓ РєРЅРѕРїРєРѕР№ РІС‹С€Рµ.',
  hangman: 'Р’С‹Р±РёСЂР°Р№ Р±СѓРєРІС‹ РЅР° РєР»Р°РІРёР°С‚СѓСЂРµ РІС‹С€Рµ.',
};

const pickHint = computed(() => CLICK_MODES[mode.value.id] ?? '');
const isClick = computed(() => Boolean(pickHint.value));

function submit(value) {
  const result = game.guess(value);
  if (!result.entity || result.duplicate) {
    shake.value = true;
    setTimeout(() => (shake.value = false), 400);
  }
}

function again() {
  game.start(game.mode);
  shake.value = false;
}

/**
 * Enter rolls straight into the next round once the current one is resolved.
 *
 * The guess box is gone by that point, so nothing else would hear the key: a
 * player who just typed a name and hit Enter to submit would otherwise have to
 * move to the mouse. The handler is global for the same reason, and it stands
 * down whenever the round is still live so it can't steal an Enter meant for
 * the input field or a suggestion list.
 */
function onKeydown(e) {
  if (e.key !== 'Enter') return;
  if (!solved.value) return;
  // A focused control (the share button, a modal) keeps its own Enter meaning.
  if (e.target instanceof HTMLElement && e.target.closest('button, a, input, textarea')) return;
  e.preventDefault();
  again();
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));

async function share() {
  const text = game.shareText();
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  } catch {
    window.prompt('РЎРєРѕРїРёСЂСѓР№ СЂРµР·СѓР»СЊС‚Р°С‚:', text);
  }
}

const answerImage = computed(() => {
  const a = game.answer;
  if (!a) return null;
  // Dispatcher answers with a spell, whose icon is often missing; the caster's
  // portrait is the reliable picture. The race answer is a word, so the subject
  // hero stands in for it.
  if (mode.value.id === 'dispatcher') return a.heroImage ?? a.image ?? null;
  if (mode.value.entity === 'race') return game.hero?.icon ?? game.hero?.image ?? null;
  return a.image ?? a.heroImage ?? null;
});

const answerLabel = computed(() => {
  const a = game.answer;
  if (!a) return '';
  if (mode.value.entity === 'ability') return a.label;
  return a.name;
});

const resultDetail = computed(() => {
  const a = game.answer;
  if (!a) return '';
  if (mode.value.entity === 'race') {
    return game.hero ? `Р“РµСЂРѕР№: ${game.hero.name}` : '';
  }
  if (mode.value.entity === 'item') {
    return a.hasActive ? 'Р•СЃС‚СЊ Р°РєС‚РёРІРЅР°СЏ СЃРїРѕСЃРѕР±РЅРѕСЃС‚СЊ' : 'РџР°СЃСЃРёРІРЅС‹Р№ РїСЂРµРґРјРµС‚';
  }
  if (mode.value.entity === 'ability') {
    const bits = [a.isUltimate ? 'РЈР»СЊС‚Р°' : a.isPassive ? 'РџР°СЃСЃРёРІРЅР°СЏ' : 'РђРєС‚РёРІРЅР°СЏ'];
    if (a.upgradedByScepter) bits.push('СѓР»СѓС‡С€Р°РµС‚СЃСЏ РђРіР°РЅРёРјРѕРј');
    bits.push(`РіРµСЂРѕР№: ${a.heroName}`);
    return bits.join(' В· ');
  }
  return a.abilities?.length ? a.abilities.slice(0, 3).map((x) => x.name).join(', ') : '';
});
</script>

<template>
  <div class="play">
    <header class="head">
      <button class="btn btn-sm btn-ghost" @click="router.push('/dota')">в†ђ РњРµРЅСЋ</button>
      <div class="head-center">
        <span class="tag tag-accent">{{ mode.title }}</span>
        <span class="dim">Р Р°СѓРЅРґ {{ game.round }}</span>
      </div>
      <span class="tag" :class="game.attemptsLeft <= 2 && !solved ? 'tag-warn' : ''">
        {{ game.isOver ? 'Р Р°СѓРЅРґ РѕРєРѕРЅС‡РµРЅ' : `РћСЃС‚Р°Р»РѕСЃСЊ ${game.attemptsLeft}` }}
      </span>
    </header>

    <section class="clue panel" :class="{ 'shake-hard': shake }">
      <span class="clue-heat" aria-hidden="true" />
      <template v-if="mode.entity === 'hero'">
        <ClueAbility
          v-if="mode.id === 'ability'"
          :abilities="game.visibleAbilities"
          :revealed="game.revealed"
        />
        <StatProfile
          v-else-if="mode.id === 'stats'"
          :profile="game.statProfile"
        />
        <ClueLoadingScreen
          v-else-if="mode.id === 'loadingscreen'"
          :image="game.loadingImage"
          :style="game.loadingStyle"
          :revealed="game.revealed"
          :solved="solved"
        />
        <ClueQuote
          v-else-if="mode.id === 'quote'"
          :quotes="game.visibleQuotes"
          :revealed="game.revealed"
          :max="game.maxReveal"
          :solved="solved"
        />
        <ClueAddressee
          v-else-if="mode.id === 'addressee'"
          :lines="game.visibleAddressLines"
          :revealed="game.revealed"
          :max="game.maxReveal"
          :solved="solved"
        />
        <ClueAnatomy
          v-else-if="mode.id === 'anatomy'"
          :facts="game.anatomyFacts"
          :revealed="game.revealed"
          :solved="solved"
        />
        <ClueSilhouette
          v-else-if="mode.id === 'silhouette'"
          :image="game.silhouetteImage"
          :revealed="game.revealed"
          :solved="solved"
        />
        <CluePixel
          v-else-if="mode.id === 'pixel'"
          :image="game.hero?.image"
          :revealed="game.revealed"
          :solved="solved"
        />
        <ClueBuild
          v-else-if="mode.id === 'build'"
          :items="game.visibleBuild"
          :stats="game.buildStats"
          :revealed="game.revealed"
          :position="game.buildPosition"
          :solved="solved"
        />
        <ClueHangman
          v-else-if="mode.id === 'hangman'"
          :hero="game.hero"
          :quote="game.hangman?.quote ?? null"
          :guessed="game.hangman?.guessed ?? []"
          :wrong="game.hangman?.wrong ?? []"
          :solved="solved"
          :won="game.status === 'won'"
          @letter="game.pickLetter"
        />
        <ClueOddHero
          v-else-if="mode.id === 'oddHero'"
          :board="game.oddBoard"
          :solved="solved"
          :tried="oddTried"
          @guess="submit"
        />
      </template>

      <template v-else-if="mode.id === 'item'">
        <ClueItem :hints="game.itemHints" />
        <CatalogClue
          v-if="game.itemRows.length"
          :rows="game.itemRows"
          :labels="cmpLabels"
          :solved="solved"
        />
      </template>

      <template v-else-if="mode.id === 'itemText'">
        <ClueFacts
          :facts="game.itemTextFacts"
          :revealed="game.revealed"
          :solved="solved"
          intro="РРіСЂРѕРІРѕРµ РѕРїРёСЃР°РЅРёРµ РїСЂРµРґРјРµС‚Р°, РЅРѕ Р±РµР· РµРіРѕ РЅР°Р·РІР°РЅРёСЏ."
        />
      </template>

      <template v-else-if="mode.id === 'dispatcher'">
        <ClueFacts
          :facts="game.dispatcherHints"
          :revealed="game.revealed"
          :solved="solved"
          intro="Р§С‚Рѕ РґРµР»Р°РµС‚ СЌС‚Р° СЃРїРѕСЃРѕР±РЅРѕСЃС‚СЊ вЂ” РЅРѕ РЅРё РµС‘ РёРјРµРЅРё, РЅРё РёРјРµРЅРё РіРµСЂРѕСЏ."
        />
      </template>

      <template v-else-if="mode.id === 'race'">
        <ClueRace
          :hero="game.hero"
          :options="game.raceOptions"
          :solved="solved"
          :tried="raceTried"
          :answer-id="game.race?.id"
          @guess="submit"
        />
      </template>

      <template v-else-if="mode.id === 'intruder'">
        <ClueIntruder :board="game.intruderBoard" :solved="solved" :tried="intruderTried" @guess="submit" />
      </template>

      <template v-else>
        <StatProfile
          :profile="game.abilityProfile"
          :icon-only-keys="[]"
          :wide-keys="[]"
          empty-hint="РЎРґРµР»Р°Р№ РїРµСЂРІСѓСЋ РїРѕРїС‹С‚РєСѓ вЂ” Р·РґРµСЃСЊ РїРѕСЏРІСЏС‚СЃСЏ РІС‹РІРµРґРµРЅРЅС‹Рµ Р·РЅР°С‡РµРЅРёСЏ."
        />
      </template>
    </section>

    <section v-if="!solved" class="guess">
      <CatalogInput
        v-if="isCatalog && !isClick"
        :kind="mode.entity"
        @submit="submit"
      />
      <HeroInput v-else-if="!isCatalog && !isClick" @submit="submit" />
      <p v-else class="dim pick-hint">{{ pickHint }}</p>
      <button class="btn btn-sm btn-ghost give-up" @click="game.surrender()">РЎРґР°С‚СЊСЃСЏ</button>
    </section>

    <section v-if="game.guesses.length" class="tries panel">
      <ol v-if="mode.id === 'stats'" class="try-cards">
        <li v-for="row in game.statRows" :key="row.entity.internal">
          <TriedHero :entity="row.entity" :rows="row.rows" />
        </li>
      </ol>
      <ol v-else-if="mode.id === 'abilityNumbers'" class="try-cards">
        <li v-for="row in game.abilityRows" :key="row.entity.id">
          <TriedHero :entity="row.entity" :rows="row.rows" kind="ability" />
        </li>
      </ol>
      <ol v-else class="try-chips">
        <li v-for="g in game.guesses" :key="g.key">
          <img v-if="g.entity.image || g.entity.icon" :src="g.entity.image ?? g.entity.icon" alt="" loading="lazy" />
          <span>{{ g.entity.name }}</span>
          <span v-if="g.correct" class="tag tag-good">РІРµСЂРЅРѕ</span>
        </li>
      </ol>
    </section>

    <section v-if="solved && game.answer" class="result panel pop" :class="game.status">
      <span v-if="game.status === 'won'" class="burst" aria-hidden="true">
        <i v-for="n in 14" :key="n" :style="{ '--a': `${(n - 1) * 25.7}deg`, '--d': `${0.45 + (n % 5) * 0.12}s` }" />
      </span>
      <img v-if="answerImage" :src="answerImage" :alt="answerLabel" class="result-portrait" />
      <div class="result-body">
        <p class="verdict">
          <template v-if="mode.id === 'race'">
            {{ game.status === 'won' ? 'Р’РµСЂРЅРѕ! Р Р°СЃР°:' : 'Р Р°СЃР°:' }}
            <strong>{{ answerLabel }}</strong>
          </template>
          <template v-else-if="game.status === 'won'">Р’РµСЂРЅРѕ вЂ” СЌС‚Рѕ <strong>{{ answerLabel }}</strong></template>
          <template v-else>Р­С‚Рѕ Р±С‹Р» <strong>{{ answerLabel }}</strong></template>
        </p>
        <p class="dim">
          {{ game.status === 'won' ? 'РЈРіР°РґР°Р»' : 'РџРѕРїС‹С‚РѕРє РёСЃС‡РµСЂРїР°РЅРѕ' }} Р·Р° {{ game.guesses.length }}
        </p>
        <p v-if="resultDetail" class="dim detail">{{ resultDetail }}</p>

        <div class="result-actions">
          <button class="btn btn-primary" @click="again">Р•С‰С‘ СЂР°СѓРЅРґ</button>
          <button class="btn" :class="{ flash: copied }" @click="share">
            {{ copied ? 'РЎРєРѕРїРёСЂРѕРІР°РЅРѕ' : 'РџРѕРґРµР»РёС‚СЊСЃСЏ' }}
          </button>
          <button class="btn btn-ghost" @click="router.push('/dota')">Р’ РјРµРЅСЋ</button>
        </div>
      </div>
    </section>
    <HeroGallery />
  </div>
</template>


<style scoped>
.play {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding-top: 1rem;
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  animation: riseIn 0.4s ease backwards;
}

.head-center {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 0.96rem;
}

.tag-warn {
  color: var(--close);
  border-color: var(--close);
  box-shadow: 0 0 16px rgba(255, 140, 66, 0.45);
  animation: warnPulse 1.4s ease-in-out infinite;
}

@keyframes warnPulse {
  0%,
  100% {
    box-shadow: 0 0 6px rgba(255, 140, 66, 0.3);
  }
  50% {
    box-shadow: 0 0 20px rgba(255, 140, 66, 0.75);
  }
}

.clue {
  padding: 1.7rem;
  min-height: 170px;
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
  animation: riseIn 0.45s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
}

/* Heat shimmer at the foot of the clue box вЂ” the panel is "hot" while the
 * answer is still hidden, and it cools out once the round resolves. */
.clue-heat {
  position: absolute;
  inset: auto 0 0 0;
  height: 46%;
  background: linear-gradient(0deg, rgba(255, 90, 0, 0.16), transparent);
  opacity: 0.55;
  animation: heat 3.2s ease-in-out infinite;
  pointer-events: none;
  transition: opacity 0.4s ease;
}

@keyframes heat {
  0%,
  100% {
    opacity: 0.3;
    transform: scaleY(0.9);
    transform-origin: bottom;
  }
  50% {
    opacity: 0.7;
    transform: scaleY(1.06);
    transform-origin: bottom;
  }
}

.guess {
  display: flex;
  align-items: flex-start;
  gap: 0.6rem;
  animation: riseIn 0.45s 0.06s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
}

/* Every hint inside the clue box fades in on top of the last one, so a new
 * attempt visibly adds to the pile instead of swapping silently. */
.clue > *:not(.clue-heat) {
  animation: riseIn 0.4s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
}

.guess :deep(.guess-box) {
  flex: 1;
}

.give-up {
  flex-shrink: 0;
}

.pick-hint {
  flex: 1;
  margin: 0;
  align-self: center;
  font-size: 0.98rem;
}

.tries {
  animation: riseIn 0.4s ease backwards;
}

/* Stats mode lays the attempts out as stat cards instead of a table. */
.try-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 0.7rem;
  margin: 0;
  padding: 1rem;
  list-style: none;
}

.try-cards > li {
  animation: riseIn 0.35s ease backwards;
}

/* The store appends guesses, so the newest card is last and gets the pop. */
.try-cards > li:last-child {
  animation: pop 0.34s cubic-bezier(0.2, 1.5, 0.4, 1);
}

.try-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  margin: 0;
  padding: 1rem;
  list-style: none;
}

.try-chips li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0.9rem 0.35rem 0.35rem;
  background: linear-gradient(180deg, rgba(70, 30, 16, 0.85), rgba(38, 15, 9, 0.85));
  border-radius: 999px;
  font-size: 1.02rem;
  border: 1px solid var(--border-strong);
  transition: transform 0.16s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}

/* The store appends guesses, so the newest row is the last one: that's the one
 * that pops, carries the accent border, and is the bright entry in the list. */
.try-chips li:last-child {
  animation: pop 0.34s cubic-bezier(0.2, 1.5, 0.4, 1);
  border-color: var(--accent);
  box-shadow: 0 0 18px rgba(255, 90, 0, 0.35);
  z-index: 1;
}

.try-chips li:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 16px rgba(255, 122, 24, 0.3);
  border-color: var(--accent);
}

.try-chips li:not(:last-child) {
  opacity: 0.78;
}

.try-chips img {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  object-fit: cover;
}

.result {
  display: flex;
  gap: 1.5rem;
  padding: 1.7rem;
  align-items: flex-start;
  position: relative;
}

.result.won {
  border-color: var(--good);
  background: linear-gradient(150deg, rgba(255, 190, 61, 0.16), rgba(255, 90, 0, 0.08));
  box-shadow: 0 0 40px rgba(255, 190, 61, 0.28);
}

.result.lost {
  border-color: var(--bad);
  background: linear-gradient(150deg, rgba(255, 77, 94, 0.14), rgba(40, 14, 10, 0.6));
  box-shadow: 0 0 34px rgba(255, 77, 94, 0.2);
}

/* Radial spark burst on a correct answer: 14 shards thrown outward once. */
.burst {
  position: absolute;
  inset: 0;
  overflow: visible;
  pointer-events: none;
}

.burst i {
  position: absolute;
  left: 50%;
  top: 50%;
  width: 7px;
  height: 7px;
  margin: -3.5px;
  border-radius: 50%;
  background: radial-gradient(circle, #fff3c4, #ffb03a 45%, rgba(255, 90, 0, 0) 72%);
  box-shadow: 0 0 12px #ffb03a;
  /* 'both' matters: backwards hides the shard during its stagger delay, forwards
   * keeps it at the 100% keyframe (opacity 0) afterwards. With only 'backwards'
   * every shard falls back to its un-animated state вЂ” visible and stacked at the
   * centre вЂ” which is what left a yellow blob sitting on the card. */
  animation: spark 1s var(--d) cubic-bezier(0.15, 0.7, 0.3, 1) both;
}

@keyframes spark {
  0% {
    transform: rotate(var(--a)) translateX(0) scale(1);
    opacity: 0;
  }
  15% {
    opacity: 1;
  }
  100% {
    transform: rotate(var(--a)) translateX(150px) scale(0.2);
    opacity: 0;
  }
}

.result-portrait {
  width: 150px;
  height: 150px;
  border-radius: var(--radius);
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border-strong);
  background: var(--bg-2);
  box-shadow: 0 0 24px rgba(255, 90, 0, 0.35);
  animation: portraitIn 0.5s 0.1s cubic-bezier(0.2, 1.3, 0.4, 1) backwards;
}

@keyframes portraitIn {
  from {
    transform: scale(0.6) rotate(-6deg);
    opacity: 0;
  }
}

.result-body {
  min-width: 0;
}

.verdict {
  margin: 0 0 0.35rem;
  font-size: 1.6rem;
}

.verdict strong {
  background: var(--fire);
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: fireSweep 4.5s linear infinite;
}

.detail {
  font-size: 0.96rem;
}

.result-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-top: 1rem;
}

/* One-shot glow when the clipboard write lands, so the confirm isn't only text. */
.flash {
  animation: flash 0.5s ease;
  border-color: var(--good);
}

@keyframes flash {
  0% {
    box-shadow: 0 0 0 rgba(255, 190, 61, 0);
    transform: scale(1);
  }
  35% {
    box-shadow: 0 0 32px rgba(255, 190, 61, 0.85);
    transform: scale(1.06);
  }
  100% {
    box-shadow: 0 0 0 rgba(255, 190, 61, 0);
    transform: scale(1);
  }
}

@media (max-width: 560px) {
  .result {
    flex-direction: column;
    align-items: center;
    text-align: center;
  }

  .result-actions {
    justify-content: center;
  }

  .guess {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>

