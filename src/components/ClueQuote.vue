<script setup>
import { computed } from 'vue';
import { useHeroStore } from '../stores/heroes.js';

/**
 * Quote clue.
 *
 * A line is shown in full — masking its tail produced unreadable stubs and, for
 * one-word barks, gave away the answer anyway. The guess budget is spent on
 * revealing more lines instead: every failed attempt uncovers another quote.
 *
 * Some lines are aimed at a specific hero ("Lina → Crystal Maiden"); those show
 * the addressee's mini icon to the right. The addressee is never the answer, so
 * naming it is a legitimate hint rather than a giveaway.
 */
const props = defineProps({
  quotes: { type: Array, default: () => [] },
  revealed: { type: Number, default: 1 },
  max: { type: Number, default: 4 },
  solved: { type: Boolean, default: false },
});

const heroStore = useHeroStore();

const rows = computed(() =>
  props.quotes.map((q) => ({
    ...q,
    targetHero: q.target ? heroStore.byInternal[q.target] ?? null : null,
  }))
);
</script>

<template>
  <div class="quotes">
    <p v-if="!rows.length" class="dim">У этого героя нет цитат в базе.</p>
    <blockquote
      v-for="(q, i) in rows"
      :key="i"
      class="quote"
      :class="{ directed: q.targetHero }"
    >
      <div class="body">
        <p class="text">{{ q.text }}</p>
        <cite v-if="q.section">{{ q.section }}</cite>
      </div>
      <div v-if="q.targetHero" class="target" :title="`Говорит в адрес: ${q.targetHero.name}`">
        <img class="target-icon" :src="q.targetHero.icon" :alt="q.targetHero.name" loading="lazy" />
        <span class="target-name">{{ q.targetHero.name }}</span>
      </div>
    </blockquote>
    <p v-if="rows.length && revealed < max && !solved" class="dim more">
      Каждая неудачная попытка открывает ещё одну реплику.
    </p>
  </div>
</template>

<style scoped>
.quotes {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.quote {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 0;
  padding: 0.85rem 1.1rem;
  border-left: 3px solid var(--border-strong);
  background: var(--panel);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.quote.directed {
  border-left-color: var(--accent);
}

.body {
  flex: 1;
  min-width: 0;
}

.text {
  margin: 0;
  font-size: 1.1rem;
  font-style: italic;
  line-height: 1.45;
}

cite {
  display: block;
  margin-top: 0.35rem;
  font-size: 0.9rem;
  font-style: normal;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-faint);
}

.target {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.3rem;
  flex-shrink: 0;
  width: 62px;
}

.target-icon {
  width: 46px;
  height: 46px;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: var(--panel-deep, #1b1310);
  object-fit: cover;
}

.target-name {
  font-size: 0.72rem;
  line-height: 1.1;
  text-align: center;
  color: var(--text-faint);
  word-break: break-word;
}

.more {
  margin: 0;
  font-size: 0.93rem;
}

@media (max-width: 520px) {
  .quote {
    align-items: flex-start;
  }

  .target {
    width: 50px;
  }

  .target-icon {
    width: 38px;
    height: 38px;
  }
}
</style>
