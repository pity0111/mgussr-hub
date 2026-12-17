<script setup>
import { computed } from 'vue';

/**
 * A list of text facts revealed one per failed guess.
 *
 * Both "the mechanics, unnamed" and "the item, described" are the same shape:
 * one long opening text that is the whole clue, then shorter facts that narrow
 * it. This component only lays them out; the store decides what they say.
 */
const props = defineProps({
  facts: { type: Array, default: () => [] },
  revealed: { type: Number, default: 1 },
  solved: { type: Boolean, default: false },
  intro: { type: String, default: '' },
});

const shown = computed(() =>
  props.solved ? props.facts : props.facts.slice(0, props.revealed)
);

const hidden = computed(() => Math.max(0, props.facts.length - shown.value.length));
</script>

<template>
  <div class="facts-block">
    <p v-if="intro" class="dim intro">{{ intro }}</p>

    <ul class="facts">
      <li
        v-for="(fact, i) in shown"
        :key="fact.key"
        class="fact"
        :class="{ prose: fact.key === 'text', fresh: i === shown.length - 1 && !solved }"
      >
        <span class="f-label">{{ fact.label }}</span>
        <span class="f-value">{{ fact.text }}</span>
      </li>
    </ul>

    <p class="dim note">
      <template v-if="hidden > 0">
        Ещё {{ hidden }} {{ hidden === 1 ? 'факт' : 'факта' }} откроется за
        {{ hidden === 1 ? 'попытку' : 'попытки' }}
      </template>
      <template v-else-if="!solved">Больше подсказок не будет</template>
    </p>
  </div>
</template>

<style scoped>
.facts-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.intro {
  margin: 0;
  font-size: 0.95rem;
  text-align: center;
}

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
  padding: 0.5rem 0.9rem;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid var(--border);
  font-size: 1rem;
  animation: riseIn 0.35s ease backwards;
}

/* The opening description is a paragraph, not a value: it needs to wrap. */
.fact.prose {
  align-items: flex-start;
  flex-direction: column;
  gap: 0.3rem;
}

.fact.fresh {
  border-color: var(--accent);
  box-shadow: 0 0 16px rgba(255, 122, 24, 0.3);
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
  text-align: right;
}

.fact.prose .f-value {
  margin-left: 0;
  font-weight: 500;
  text-align: left;
  line-height: 1.45;
}

.note {
  margin: 0;
  font-size: 0.93rem;
  text-align: center;
}
</style>
