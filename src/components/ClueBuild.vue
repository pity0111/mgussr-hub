<script setup>
import { computed } from 'vue';

/**
 * Item-build clue.
 *
 * The whole six-slot board is on the table from the first moment: the build is
 * the question, not a hint that unfolds, so hiding slots would only be making
 * the player wait for the same information.
 *
 * What a failed attempt buys is context about those items — who usually wins
 * with them, how long the games run, how big the sample is. One more line per
 * miss, in the order that narrows the guess most.
 */
const props = defineProps({
  items: { type: Array, default: () => [] },
  stats: { type: Array, default: () => [] },
  revealed: { type: Number, default: 1 },
  position: { type: String, default: null },
  solved: { type: Boolean, default: false },
});

const POSITION_LABELS = {
  carry: 'кэрри',
  mid: 'мид',
  offlane: 'офлайн',
  jungle: 'лес',
};

const positionLabel = computed(() => POSITION_LABELS[props.position] ?? null);

/**
 * Only the lines the player has paid for — except once the round is resolved,
 * when there is nothing left to hide and the result screen names the hero
 * anyway.
 */
const shown = computed(() =>
  props.solved ? props.stats : props.stats.slice(0, props.revealed)
);

const hidden = computed(() => Math.max(0, props.stats.length - shown.value.length));
</script>

<template>
  <div class="build-clue">
    <p v-if="positionLabel && !solved" class="dim lane">
      Сборка <span class="lane-name">{{ positionLabel }}</span>
    </p>

    <ol class="board">
      <li v-for="entry in items" :key="entry.id" class="slot">
        <img v-if="entry.image" :src="entry.image" :alt="entry.name" loading="lazy" />
        <span v-else class="no-icon" aria-hidden="true">{{ (entry.name ?? '?').charAt(0) }}</span>
      </li>
    </ol>

    <ul class="facts">
      <li
        v-for="(s, i) in shown"
        :key="s.key"
        class="fact"
        :class="{ fresh: i === shown.length - 1 && !solved, [s.tone]: !!s.tone }"
      >
        <span class="f-label">{{ s.label }}</span>

        <span v-if="s.kind === 'items'" class="f-items">
          <span v-for="entry in s.entries" :key="entry.id" class="f-item">
            <img v-if="entry.image" :src="entry.image" alt="" loading="lazy" />
            <span class="f-item-share">{{ String(entry.share).replace('.', ',') }}%</span>
          </span>
        </span>

        <span v-else class="f-value">{{ s.text }}</span>
      </li>
    </ul>

    <p class="dim note">
      <template v-if="hidden > 0">
        Ещё {{ hidden }} {{ hidden === 1 ? 'факт' : 'факта' }} откроется за {{ hidden === 1 ? 'попытку' : 'попытки' }}
      </template>
      <template v-else-if="!solved">Все факты на столе</template>
    </p>
  </div>
</template>

<style scoped>
.build-clue {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.lane {
  margin: 0;
  font-size: 0.95rem;
}

.lane-name {
  color: var(--ember);
  font-weight: 700;
}

/* Six slots in a row on desktop, a 3×2 grid on a phone — the shape an
 * inventory actually has is what makes a build readable at a glance. */
.board {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
  width: 100%;
  max-width: 620px;
}

.slot {
  position: relative;
  aspect-ratio: 1;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: rgba(0, 0, 0, 0.35);
  display: grid;
  place-items: center;
  overflow: hidden;
  animation: pop 0.3s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.slot img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.no-icon {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  font-weight: 700;
  color: var(--text-faint);
}

/* --------------------------------------------------------------- facts */

.facts {
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
  max-width: 620px;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.fact {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  padding: 0.45rem 0.8rem;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid var(--border);
  font-size: 0.96rem;
  animation: riseIn 0.35s ease backwards;
}

.fact.fresh {
  border-color: var(--accent);
  box-shadow: 0 0 16px rgba(255, 122, 24, 0.3);
}

.fact.good {
  background: var(--good-dim);
  border-color: rgba(255, 190, 61, 0.4);
}

.fact.good .f-value {
  color: var(--good);
}

.fact.bad {
  background: var(--bad-dim);
  border-color: rgba(255, 77, 94, 0.35);
}

.fact.bad .f-value {
  color: var(--bad);
}

.f-label {
  color: var(--text-dim);
  font-size: 0.86rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.f-value {
  margin-left: auto;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

/* Per-item shares: a compact strip so three of them fit beside the label. */
.f-items {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-left: auto;
  justify-content: flex-end;
}

.f-item {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.15rem 0.5rem 0.15rem 0.15rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.3);
  border: 1px solid var(--border);
}

.f-item img {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  object-fit: cover;
}

.f-item-share {
  font-size: 0.84rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.note {
  margin: 0;
  font-size: 0.93rem;
  text-align: center;
}

@keyframes pop {
  from {
    transform: scale(0.8);
    opacity: 0;
  }
}

@media (max-width: 560px) {
  .board {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>