<script setup>
import { computed } from 'vue';

/**
 * "Fifth wheel" clue.
 *
 * Four of these heroes share a hidden trait and one breaks it. As with the
 * intruder mode, the cards are the guess box and the hint is a count: each miss
 * names the trait and stamps one more of the four with its value, so by the
 * fourth miss only the odd hero is unlabelled.
 */
const props = defineProps({
  board: { type: Object, default: null },
  solved: { type: Boolean, default: false },
  /** Hero internals already clicked, so their cards can grey out. */
  tried: { type: Array, default: () => [] },
});

const emit = defineEmits(['guess']);

const members = computed(() => props.board?.members ?? []);

function pick(entry) {
  if (props.solved) return;
  emit('guess', entry);
}
</script>

<template>
  <div class="odd">
    <p v-if="board?.revealProperty" class="trait">
      Общий признак: <strong>{{ board.propertyLabel }}</strong>
      <span class="dim">— у четверых это «{{ board.valueLabel }}»</span>
    </p>
    <p v-else class="dim ask">
      Четверо из этих героев связаны одним признаком. Кликни по пятому.
    </p>

    <div class="cards">
      <button
        v-for="entry in members"
        :key="entry.internal"
        type="button"
        class="card"
        :class="{
          known: entry.hinted && !solved,
          answer: solved && !entry.shared,
          tried: !solved && tried.includes(entry.internal),
        }"
        :disabled="solved"
        @click="pick(entry)"
      >
        <div class="thumb">
          <img v-if="entry.image" :src="entry.image" :alt="entry.name" loading="lazy" />
          <span v-else class="no-icon">{{ (entry.name || '?').charAt(0) }}</span>
        </div>
        <span class="name">{{ entry.name }}</span>
        <span v-if="entry.hinted && !solved" class="badge known-badge">{{ entry.value }}</span>
        <span v-else-if="solved && !entry.shared" class="badge bad-badge">лишний</span>
        <span v-else-if="solved" class="badge okay-badge">{{ entry.value }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.odd {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.trait {
  margin: 0;
  font-size: 1.05rem;
  text-align: center;
}

.ask {
  margin: 0;
  font-size: 0.98rem;
  text-align: center;
  max-width: 520px;
}

.cards {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.55rem;
  width: 100%;
  max-width: 620px;
}

.card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.4rem;
  padding: 0.6rem 0.4rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: rgba(0, 0, 0, 0.3);
  color: inherit;
  font: inherit;
  width: 100%;
  cursor: pointer;
  transition: border-color 0.25s ease, box-shadow 0.25s ease, background 0.25s ease,
    transform 0.16s ease;
  animation: pop 0.3s cubic-bezier(0.2, 1.4, 0.4, 1);
}

.card:disabled {
  cursor: default;
}

.card:not(:disabled):hover {
  transform: translateY(-2px);
  border-color: var(--accent);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.45), 0 0 16px rgba(255, 122, 24, 0.3);
}

.card.tried {
  border-color: var(--bad);
}

.card.known {
  border-color: rgba(255, 190, 61, 0.5);
}

.card.answer {
  border-color: var(--bad);
  background: var(--bad-dim);
  box-shadow: 0 0 20px rgba(255, 77, 94, 0.35);
}

.thumb {
  width: 100%;
  aspect-ratio: 1;
  display: grid;
  place-items: center;
  overflow: hidden;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.no-icon {
  font-weight: 700;
  color: var(--text-faint);
}

.name {
  font-size: 0.82rem;
  text-align: center;
  line-height: 1.2;
  color: var(--text-dim);
}

.badge {
  font-size: 0.76rem;
  text-align: center;
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: rgba(0, 0, 0, 0.3);
}

.known-badge {
  color: var(--good);
  border-color: rgba(255, 190, 61, 0.4);
}

.bad-badge {
  color: var(--bad);
  border-color: rgba(255, 77, 94, 0.5);
  font-weight: 700;
}

.okay-badge {
  color: var(--text-faint);
}

@media (max-width: 560px) {
  .cards {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
</style>
