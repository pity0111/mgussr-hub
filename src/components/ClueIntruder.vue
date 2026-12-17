<script setup>
import { ref, computed, onMounted, watch } from 'vue';

/**
 * Intruder clue.
 *
 * Four items the hero really buys and one borrowed from somebody else. The
 * hero is named and pictured, so the question is purely "which of these is not
 * his" — knowledge of the hero's kit, not of a hidden name.
 *
 * The cards are the guess box: you click the one you think is foreign, which
 * beats typing a name out of five on screen. The hint is the hero's own items,
 * labelled one per miss with how often he built them. Four labels is all it
 * takes; the fifth, unlabelled card is the answer, and reaching that point
 * takes four misses of the eight allowed.
 */
const props = defineProps({
  board: { type: Object, default: null },
  solved: { type: Boolean, default: false },
  /** Ids already guessed this round, so a card can show it was tried. */
  tried: { type: Array, default: () => [] },
});

const emit = defineEmits(['guess']);

const items = computed(() => props.board?.items ?? []);
const hero = computed(() => props.board?.hero ?? null);
const builds = computed(() => props.board?.builds ?? 1);

function pick(entry) {
  if (props.solved) return;
  emit('guess', entry);
}
</script>

<template>
  <div class="intruder">
    <div v-if="hero" class="subject">
      <img v-if="hero.icon || hero.image" :src="hero.icon ?? hero.image" :alt="hero.name" loading="lazy" />
      <div class="subject-body">
        <p class="who">{{ hero.name }}</p>
        <p class="dim sub">За спиной {{ board.games }} {{ board.games === 1 ? 'игра' : 'игр' }} из рейтинга</p>
      </div>
    </div>

    <p class="dim ask">
      Один из этих предметов герой не покупает. Кликни по чужому.
    </p>

    <div class="cards">
      <button
        v-for="entry in items"
        :key="entry.id"
        type="button"
        class="card"
        :class="{
          known: entry.hinted && !solved,
          answer: solved && !entry.own,
          tried: !solved && tried.includes(entry.id),
        }"
        :disabled="solved"
        @click="pick(entry)"
      >
        <div class="thumb">
          <img v-if="entry.image" :src="entry.image" :alt="entry.name" loading="lazy" />
          <span v-else class="no-icon">{{ (entry.name || '?').charAt(0) }}</span>
        </div>
        <span class="name">{{ entry.name }}</span>
        <span v-if="entry.hinted && !solved" class="badge known-badge">
          есть в {{ entry.n }} из {{ builds }}
        </span>
        <span v-else-if="solved && !entry.own" class="badge bad-badge">лишний</span>
        <span v-else-if="solved" class="badge okay-badge">
          {{ entry.n }} из {{ builds }}
        </span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.intruder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.subject {
  display: flex;
  align-items: center;
  gap: 0.9rem;
}

.subject img {
  width: 66px;
  height: 66px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  background: var(--panel-deep, #1b1310);
}

.subject-body {
  min-width: 0;
}

.who {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 800;
}

.sub {
  margin: 0.15rem 0 0;
  font-size: 0.9rem;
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
  margin: 0;
  padding: 0;
  list-style: none;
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
  font-variant-numeric: tabular-nums;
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
