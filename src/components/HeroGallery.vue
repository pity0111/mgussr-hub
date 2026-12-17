<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useHeroStore } from '../stores/heroes.js';
import {
  STAT_FIELDS,
  heroStatCells,
  attributeLabel,
  attackTypeLabel,
} from '../lib/compare.js';
import { ABILITY_FIELDS, abilityCellText } from '../lib/compare-catalog.js';
import { normalize } from '../lib/text.js';
import StatIcon from './StatIcon.vue';

/**
 * "Все герои" — the footer button and the near-fullscreen browser it opens.
 *
 * Two tabs share the overlay. The roster lists heroes in four attribute
 * columns and shows a full stat card on tap; the skills tab lists every
 * ability grouped under its owner and shows the ability's numbers instead.
 *
 * It is teleported to <body> so no page-level transform or overflow can clip
 * it, and it carries its own backdrop.
 */
const heroStore = useHeroStore();

const open = ref(false);
const tab = ref('heroes');
const query = ref('');
const selected = ref(null);
const selectedAbility = ref(null);

const heroes = computed(() => heroStore.heroes);

/** One entry per hero that owns at least one ability, with those abilities. */
const skillGroups = computed(() =>
  heroes.value
    .map((h) => ({ hero: h, abilities: h.abilities }))
    .filter((g) => g.abilities.length)
);

const totalAbilities = computed(() =>
  skillGroups.value.reduce((n, g) => n + g.abilities.length, 0)
);

const q = computed(() => normalize(query.value));

const filtered = computed(() => {
  if (!q.value) return heroes.value;
  return heroes.value.filter(
    (h) => normalize(h.name).includes(q.value) || normalize(h.internal).includes(q.value)
  );
});

/** Hero rows narrowed by the search box; the ability list follows the same term. */
const filteredSkillGroups = computed(() => {
  if (!q.value) return skillGroups.value;
  return skillGroups.value
    .map((g) => ({
      hero: g.hero,
      abilities: g.abilities.filter(
        (a) =>
          normalize(a.name).includes(q.value) ||
          normalize(a.displayName ?? a.name).includes(q.value) ||
          normalize(g.hero.name).includes(q.value)
      ),
    }))
    .filter((g) => g.abilities.length);
});

/** Dota groups its picker by attribute; mirror that as four columns. */
const ATTR_ORDER = ['str', 'agi', 'int', 'all'];
const groups = computed(() =>
  ATTR_ORDER.map((code) => ({
    code,
    label: attributeLabel(code),
    heroes: filtered.value.filter((h) => h.stats.primaryAttribute === code),
  })).filter((g) => g.heroes.length)
);

const cells = computed(() => (selected.value ? heroStatCells(selected.value, []) : []));

const abilityCells = computed(() => {
  const a = selectedAbility.value;
  if (!a) return [];
  return ABILITY_FIELDS.map((f) => ({
    key: f.key,
    label: f.label,
    icon: f.icon,
    text: abilityCellText(f, a),
  }));
});

const KIND_LABELS = { passive: 'Пассивная', active: 'Активная', ultimate: 'Ульта' };

function openGallery() {
  selected.value = null;
  selectedAbility.value = null;
  query.value = '';
  open.value = true;
}

function close() {
  open.value = false;
  selected.value = null;
  selectedAbility.value = null;
}

function setTab(next) {
  tab.value = next;
  // The two tabs own the same card slot, so switching has to drop the other's.
  selected.value = null;
  selectedAbility.value = null;
}

// Clicking the open hero again folds the card away.
function select(hero) {
  selectedAbility.value = null;
  selected.value = selected.value?.internal === hero.internal ? null : hero;
}

function selectAbility(ability) {
  selected.value = null;
  selectedAbility.value =
    selectedAbility.value?.id === ability.id ? null : ability;
}

function onKey(e) {
  if (!open.value || e.key !== 'Escape') return;
  // Escape unwinds one layer at a time: card first, then the overlay.
  if (selected.value || selectedAbility.value) {
    selected.value = null;
    selectedAbility.value = null;
  } else close();
}

// Freeze the page behind the overlay so it can't scroll away under it.
watch(open, (v) => {
  document.body.style.overflow = v ? 'hidden' : '';
});

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey);
  document.body.style.overflow = '';
});
</script>

<template>
  <footer class="site-footer">
    <button class="btn gallery-trigger" type="button" @click="openGallery">
      <span class="ft-flame">🔥</span>
      Все герои
      <span class="ft-count">{{ heroes.length }}</span>
    </button>
  </footer>

  <Teleport to="body">
    <Transition name="fade">
      <div
        v-if="open"
        class="gallery-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Все герои"
        @click.self="close"
      >
        <Transition name="rise" appear>
          <section class="gallery panel">
            <header class="gallery-head">
              <h2>
                {{ tab === 'heroes' ? 'Все герои' : 'Все скиллы' }}
                <span class="dim">
                  {{ tab === 'heroes' ? filtered.length : totalAbilities }}
                </span>
              </h2>
              <div class="tabs" role="tablist">
                <button
                  class="tab"
                  role="tab"
                  type="button"
                  :class="{ on: tab === 'heroes' }"
                  :aria-selected="tab === 'heroes'"
                  @click="setTab('heroes')"
                >
                  Герои
                </button>
                <button
                  class="tab"
                  role="tab"
                  type="button"
                  :class="{ on: tab === 'skills' }"
                  :aria-selected="tab === 'skills'"
                  @click="setTab('skills')"
                >
                  Скиллы
                </button>
              </div>
              <input
                v-model="query"
                class="input gallery-search"
                type="text"
                :placeholder="tab === 'heroes' ? 'Поиск героя…' : 'Поиск скилла…'"
                autocomplete="off"
                spellcheck="false"
                aria-label="Поиск"
              />
              <button class="btn btn-sm btn-ghost gallery-close" type="button" @click="close" aria-label="Закрыть">✕</button>
            </header>

            <div class="gallery-body">
              <!-- Roster: heroes in four attribute columns. -->
              <div v-if="tab === 'heroes'">
                <div v-if="filtered.length" class="roster">
                  <section
                    v-for="group in groups"
                    :key="group.code"
                    class="attr-group"
                    :class="'attr-' + group.code"
                  >
                    <h3 class="attr-title">
                      <StatIcon :name="group.code" :size="18" />
                      {{ group.label }}
                      <span class="dim">{{ group.heroes.length }}</span>
                    </h3>
                    <div class="hero-grid">
                      <button
                        v-for="(hero, i) in group.heroes"
                        :key="hero.internal"
                        class="hero-tile"
                        :class="{ active: selected?.internal === hero.internal }"
                        :style="{ '--i': i < 44 ? i : 44 }"
                        type="button"
                        @click="select(hero)"
                      >
                        <img :src="hero.icon" alt="" loading="lazy" />
                        <span>{{ hero.name }}</span>
                      </button>
                    </div>
                  </section>
                </div>
                <p v-else class="dim empty">Ничего не найдено</p>
              </div>

              <!-- Skills: every ability grouped under the hero that owns it. -->
              <div v-else class="skills">
                <div v-if="filteredSkillGroups.length" class="skill-list">
                  <section
                    v-for="g in filteredSkillGroups"
                    :key="g.hero.internal"
                    class="skill-row"
                    :style="{ '--i': g.hero.id % 40 }"
                  >
                    <div class="skill-owner">
                      <img :src="g.hero.icon" alt="" loading="lazy" />
                      <span>{{ g.hero.name }}</span>
                    </div>
                    <div class="skill-items">
                      <button
                        v-for="a in g.abilities"
                        :key="a.id"
                        class="skill-chip"
                        :class="[a.kind, { active: selectedAbility?.id === a.id }]"
                        type="button"
                        @click="selectAbility(a)"
                      >
                        <img v-if="a.image" :src="a.image" alt="" loading="lazy" />
                        <span v-else class="no-icon" aria-hidden="true">
                          {{ (a.name ?? '?').charAt(0) }}
                        </span>
                        <span class="skill-name">{{ a.displayName ?? a.name }}</span>
                        <span class="skill-kind">{{ KIND_LABELS[a.kind] ?? '' }}</span>
                      </button>
                    </div>
                  </section>
                </div>
                <p v-else class="dim empty">Ничего не найдено</p>
              </div>

              <Transition name="card">
                <aside v-if="selectedAbility" class="hero-sheet">
                  <button class="btn btn-sm btn-ghost sheet-close" type="button" @click="selectedAbility = null" aria-label="Закрыть карточку">✕</button>
                  <header class="ab-head">
                    <img
                      v-if="selectedAbility.image"
                      class="ab-icon"
                      :src="selectedAbility.image"
                      alt=""
                    />
                    <span v-else class="ab-icon no-icon" aria-hidden="true">
                      {{ (selectedAbility.name ?? '?').charAt(0) }}
                    </span>
                    <div>
                      <h3 class="ab-name">
                        {{ selectedAbility.displayName ?? selectedAbility.name }}
                      </h3>
                      <p class="dim ab-sub">
                        {{ KIND_LABELS[selectedAbility.kind] ?? '' }}
                      </p>
                    </div>
                  </header>
                  <div class="sheet-body">
                    <ul class="sheet-stats">
                      <li v-for="c in abilityCells" :key="c.key" :class="{ blank: c.text === '—' }">
                        <StatIcon :name="c.icon" :size="16" />
                        <span class="s-label">{{ c.label }}</span>
                        <span class="s-value">{{ c.text }}</span>
                      </li>
                    </ul>
                  </div>
                </aside>
              </Transition>

              <Transition name="card">
                <aside v-if="selected" class="hero-sheet">
                  <button class="btn btn-sm btn-ghost sheet-close" type="button" @click="selected = null" aria-label="Закрыть карточку">✕</button>
                  <div
                    class="sheet-art"
                    :style="{ backgroundImage: `url(${selected.wideImage || selected.image})` }"
                  />
                  <img class="sheet-portrait" :src="selected.image || selected.icon" alt="" />
                  <div class="sheet-body">
                    <h3 class="sheet-name">{{ selected.name }}</h3>
                    <p class="sheet-sub dim">
                      {{ attributeLabel(selected.stats.primaryAttribute) }} ·
                      {{ attackTypeLabel(selected.stats.attackType) }}
                    </p>
                    <ul class="sheet-stats">
                      <li v-for="c in cells" :key="c.key">
                        <StatIcon :name="c.icon" :size="16" />
                        <span class="s-label">{{ c.label }}</span>
                        <span class="s-value">{{ c.text }}</span>
                      </li>
                    </ul>
                  </div>
                </aside>
              </Transition>
            </div>
          </section>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* ----------------------------------------------------------------- footer */
.site-footer {
  display: flex;
  justify-content: center;
  padding: 1.5rem 1rem 3rem;
}

.gallery-trigger {
  padding: 1rem 2.4rem;
  font-size: 1.15rem;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(74, 30, 16, 0.92), rgba(38, 15, 9, 0.92));
  border-color: var(--accent);
  box-shadow: 0 0 22px rgba(255, 122, 24, 0.28);
}

.gallery-trigger .ft-flame {
  display: inline-block;
  transform-origin: 50% 100%;
  animation: flicker 1.6s ease-in-out infinite;
}

.ft-count {
  padding: 0.1rem 0.6rem;
  border-radius: 999px;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--ember);
  background: var(--accent-dim);
  border: 1px solid var(--border-strong);
}

/* ---------------------------------------------------------------- overlay */
.gallery-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2.5vh 2.5vw;
  background: rgba(3, 1, 1, 0.32);
  backdrop-filter: blur(2px);
}

/* "Почти весь экран": the panel fills the padded viewport area. */
.gallery {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  max-width: 1500px;
  background: linear-gradient(180deg, rgba(30, 13, 9, 0.96), rgba(12, 6, 5, 0.97));
  box-shadow: var(--shadow), 0 0 60px rgba(255, 90, 0, 0.18);
}

.gallery-head {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.3rem;
  border-bottom: 1px solid var(--border);
  position: relative;
  z-index: 2;
}

.gallery-head h2 {
  margin: 0;
  font-size: 1.35rem;
  letter-spacing: -0.01em;
}

.gallery-search {
  flex: 1;
  max-width: 360px;
  margin-left: auto;
}

/* -------------------------------------------------------------------- tabs */
.tabs {
  display: flex;
  gap: 0.25rem;
  padding: 0.22rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.34);
  border: 1px solid var(--border);
}

.tab {
  padding: 0.4rem 1rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--text-dim);
  font-size: 0.93rem;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.18s ease, background 0.22s ease;
}

.tab:hover {
  color: var(--text);
}

.tab.on {
  color: #1c0700;
  background: linear-gradient(180deg, #ffb03a, #ff7a18);
  box-shadow: 0 0 16px rgba(255, 140, 66, 0.5);
}

.gallery-close {
  font-size: 1.1rem;
  padding: 0.5rem 0.8rem;
}

.gallery-body {
  position: relative;
  flex: 1;
  min-height: 0;
}

/* ------------------------------------------------------------- hero grid */
/* Four attribute columns, the way Dota's picker lays its roster out. The
 * scroll lives on the wrapper so all columns move together. */
.roster {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  padding: 1.1rem;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1rem;
  align-content: start;
}

.attr-group {
  border-top: 2px solid var(--attr, var(--border-strong));
  padding-top: 0.6rem;
}

/* Valve's attribute palette, one accent per column. */
.attr-str {
  --attr: #e2554f;
}

.attr-agi {
  --attr: #4fd06a;
}

.attr-int {
  --attr: #59a9ff;
}

.attr-all {
  --attr: #c77dff;
}

.attr-title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 0.65rem;
  font-size: 1rem;
  letter-spacing: 0.01em;
}

.attr-title .stat-icon {
  opacity: 1;
  color: var(--attr);
}

.hero-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(70px, 1fr));
  gap: 0.45rem;
  align-content: start;
}

.hero-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
  padding: 0.55rem 0.35rem;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.03);
  font-size: 0.82rem;
  line-height: 1.2;
  text-align: center;
  animation: riseIn 0.4s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
  animation-delay: calc(var(--i, 0) * 12ms);
  transition: transform 0.16s ease, box-shadow 0.25s ease, border-color 0.2s ease,
    background 0.2s ease;
}

.hero-tile img {
  width: 100%;
  aspect-ratio: 1;
  border-radius: 10px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  transition: box-shadow 0.22s ease, transform 0.22s ease;
}

.hero-tile span {
  color: var(--text-dim);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.hero-tile:hover {
  transform: translateY(-3px);
  border-color: var(--accent);
  background: rgba(255, 122, 24, 0.08);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45), 0 0 16px rgba(255, 122, 24, 0.28);
}

.hero-tile:hover img {
  box-shadow: 0 0 16px rgba(255, 122, 24, 0.55);
}

.hero-tile.active {
  border-color: var(--accent);
  background: var(--accent-dim);
}

.hero-tile.active img {
  box-shadow: 0 0 0 2px var(--accent), 0 0 18px rgba(255, 122, 24, 0.6);
}

.hero-tile.active span {
  color: var(--text);
}

.empty {
  display: grid;
  place-items: center;
  height: 100%;
  padding: 3rem 1rem;
}

/* ------------------------------------------------------------- skill list */
/* One row per hero: the owner pinned on the left, its abilities flowing to the
 * right. A fixed-width owner column keeps the abilities on a shared baseline
 * whatever the hero's name length. */
.skills {
  position: absolute;
  inset: 0;
}

.skill-list {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  padding: 0.9rem 1.1rem 1.4rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.skill-row {
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr);
  gap: 0.7rem;
  align-items: center;
  padding: 0.5rem 0.6rem;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.028);
  animation: riseIn 0.35s ease backwards;
  animation-delay: calc(var(--i, 0) * 14ms);
}

.skill-row:hover {
  background: rgba(255, 122, 24, 0.07);
  border-color: var(--border-strong);
}

.skill-owner {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}

.skill-owner img {
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 9px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
}

.skill-owner span {
  font-weight: 700;
  font-size: 0.98rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.skill-items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.skill-chip {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.28rem 0.7rem 0.28rem 0.28rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.28);
  color: var(--text-dim);
  font-size: 0.88rem;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.16s ease,
    color 0.18s ease;
}

.skill-chip img,
.skill-chip .no-icon {
  width: 26px;
  height: 26px;
  flex-shrink: 0;
  border-radius: 50%;
  object-fit: cover;
}

.skill-chip .no-icon {
  display: grid;
  place-items: center;
  background: var(--bg-2);
  border: 1px dashed var(--border-strong);
  font-weight: 700;
  font-size: 0.85rem;
  color: var(--text-faint);
}

.skill-chip:hover {
  transform: translateY(-1px);
  color: var(--text);
  border-color: var(--accent);
  background: rgba(255, 122, 24, 0.12);
}

.skill-chip.active {
  color: var(--text);
  border-color: var(--accent);
  background: var(--accent-dim);
  box-shadow: 0 0 14px rgba(255, 122, 24, 0.35);
}

/* Ultimates read hotter than the rest, the way they do in Dota's own UI. */
.skill-chip.ultimate {
  border-color: rgba(255, 190, 61, 0.45);
}

.skill-chip.ultimate:hover {
  box-shadow: 0 0 16px rgba(255, 190, 61, 0.4);
}

.skill-chip.passive {
  opacity: 0.82;
}

.skill-name {
  white-space: nowrap;
}

.skill-kind {
  font-size: 0.75rem;
  color: var(--text-faint);
  white-space: nowrap;
}

/* ------------------------------------------------------------- ability card */
.ab-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem 1rem 0.7rem;
}

.ab-icon {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  background: var(--bg-2);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.5);
}

.ab-icon.no-icon {
  display: grid;
  place-items: center;
  border-style: dashed;
  font-weight: 700;
  font-size: 1.3rem;
  color: var(--text-faint);
}

.ab-name {
  margin: 0;
  font-size: 1.22rem;
  line-height: 1.2;
}

.ab-sub {
  margin: 0.15rem 0 0;
  font-size: 0.92rem;
}

/* A number the ability simply doesn't have stays dim instead of shouting "—". */
.sheet-stats li.blank {
  opacity: 0.45;
}
/* Floats over the grid rather than reflowing it, so opening a hero never
 * shifts the roster underneath. */
.hero-sheet {
  position: absolute;
  top: 1rem;
  right: 1rem;
  bottom: 1rem;
  width: min(370px, calc(100% - 2rem));
  overflow-y: auto;
  border-radius: var(--radius);
  border: 1px solid var(--border-strong);
  background: linear-gradient(180deg, rgba(46, 20, 12, 0.98), rgba(18, 9, 7, 0.98));
  box-shadow: var(--shadow), 0 0 40px rgba(255, 90, 0, 0.22);
}

.sheet-close {
  position: absolute;
  top: 0.55rem;
  right: 0.55rem;
  z-index: 2;
}

.sheet-art {
  height: 150px;
  background-size: cover;
  background-position: center 22%;
  position: relative;
  border-radius: var(--radius) var(--radius) 0 0;
  overflow: hidden;
}

.sheet-art::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(12, 6, 5, 0) 45%, rgba(46, 20, 12, 0.98));
}

/* Sits on the seam between the art and the body, clear of either. */
.sheet-portrait {
  position: absolute;
  top: 116px;
  left: 1rem;
  width: 74px;
  height: 74px;
  border-radius: 14px;
  object-fit: cover;
  border: 2px solid var(--accent);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.6), 0 0 18px rgba(255, 122, 24, 0.45);
  z-index: 1;
}

.sheet-body {
  padding: 0.2rem 1rem 1rem;
}

.sheet-name {
  margin: 3rem 0 0.15rem;
  font-size: 1.4rem;
  line-height: 1.15;
}

.sheet-sub {
  margin: 0 0 0.9rem;
  font-size: 0.92rem;
}

.sheet-stats {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
}

.sheet-stats li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.34rem 0.55rem;
  border-radius: 9px;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
  background: rgba(255, 255, 255, 0.03);
  transition: background 0.16s ease;
}

.sheet-stats li:hover {
  background: rgba(255, 122, 24, 0.1);
}

.sheet-stats .stat-icon {
  opacity: 1;
  color: var(--ember);
}

.s-label {
  color: var(--text-dim);
}

.s-value {
  margin-left: auto;
  font-weight: 700;
  text-align: right;
}

/* ------------------------------------------------------------ transitions */
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.rise-enter-active {
  transition: transform 0.42s cubic-bezier(0.2, 0.9, 0.25, 1), opacity 0.42s ease;
}

.rise-leave-active {
  transition: transform 0.24s ease, opacity 0.24s ease;
}

.rise-enter-from,
.rise-leave-to {
  opacity: 0;
  transform: translateY(48px) scale(0.98);
}

.card-enter-active {
  transition: transform 0.34s cubic-bezier(0.2, 1.2, 0.35, 1), opacity 0.3s ease;
}

.card-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.card-enter-from,
.card-leave-to {
  opacity: 0;
  transform: translateX(36px) scale(0.97);
}

@media (max-width: 1100px) {
  .roster {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .skill-row {
    grid-template-columns: 1fr;
    gap: 0.45rem;
  }
}

@media (max-width: 820px) {
  .gallery-head {
    flex-wrap: wrap;
  }

  .gallery-head h2 {
    font-size: 1.15rem;
  }

  .tabs {
    order: 2;
  }

  .gallery-search {
    order: 3;
    flex-basis: 100%;
    max-width: none;
    margin-left: 0;
  }
}

@media (max-width: 620px) {
  .roster {
    grid-template-columns: 1fr;
  }
}
</style>
