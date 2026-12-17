<script setup>
import { computed } from 'vue';
import { heroStatCells } from '../lib/compare.js';
import { abilityCells } from '../lib/compare-catalog.js';
import StatIcon from './StatIcon.vue';

/**
 * One attempted entity as a card: its portrait, name and every compared
 * property, each tinted by how it sits against the answer (the Wordle colours,
 * moved from the old table onto the card). Serves both the hero-stats and
 * ability-numbers modes — only the cell source differs.
 */
const props = defineProps({
  entity: { type: Object, required: true },
  rows: { type: Array, default: () => [] },
  kind: { type: String, default: 'hero' },
});

const cells = computed(() =>
  props.kind === 'ability'
    ? abilityCells(props.entity, props.rows)
    : heroStatCells(props.entity, props.rows)
);

const image = computed(() => props.entity.icon ?? props.entity.image ?? null);
const title = computed(() => props.entity.name ?? props.entity.label ?? '');

// Every property matching exactly means this guess is the answer itself.
const hit = computed(() => props.rows.length > 0 && props.rows.every((r) => r.verdict === 'exact'));
</script>

<template>
  <article class="hero-card" :class="{ hit }">
    <header>
      <img v-if="image" :src="image" alt="" loading="lazy" />
      <span class="name">{{ title }}</span>
      <span v-if="hit" class="tag tag-good">верно</span>
    </header>
    <ul class="cells">
      <li v-for="c in cells" :key="c.key" :class="'v-' + c.verdict">
        <StatIcon :name="c.icon" :size="15" />
        <span class="c-label">{{ c.label }}</span>
        <span class="c-value">{{ c.text }}</span>
      </li>
    </ul>
  </article>
</template>

<style scoped>
.hero-card {
  height: 100%;
  padding: 0.7rem 0.85rem;
  border-radius: var(--radius);
  border: 1px solid var(--border-strong);
  background: linear-gradient(180deg, rgba(70, 30, 16, 0.5), rgba(30, 14, 9, 0.62));
  transition: transform 0.16s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}

.hero-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.45), 0 0 16px rgba(255, 122, 24, 0.25);
}

.hero-card.hit {
  border-color: var(--good);
  box-shadow: 0 0 22px rgba(255, 190, 61, 0.4);
}

header {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin-bottom: 0.55rem;
}

header img {
  width: 38px;
  height: 38px;
  border-radius: 9px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  flex-shrink: 0;
}

.name {
  font-weight: 700;
  font-size: 1.06rem;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

header .tag-good {
  margin-left: auto;
  flex-shrink: 0;
}

.cells {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.16rem;
}

.cells li {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.16rem 0.4rem;
  border-radius: 7px;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.c-label {
  color: var(--text-dim);
  white-space: nowrap;
}

.c-value {
  margin-left: auto;
  font-weight: 600;
  text-align: right;
}

.cells .stat-icon {
  opacity: 1;
  color: var(--text-faint);
}

.v-exact {
  background: var(--good-dim);
}

.v-exact .c-value {
  color: var(--good);
}

.v-close {
  background: var(--close-dim);
}

.v-close .c-value {
  color: var(--close);
}

.v-higher,
.v-lower {
  background: var(--bad-dim);
}

.v-higher .c-value,
.v-lower .c-value {
  color: var(--bad);
}
</style>
