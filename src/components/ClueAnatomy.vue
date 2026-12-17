<script setup>
import { computed } from 'vue';

/**
 * Anatomy clue.
 *
 * The body plan instead of the stat block: how many legs, how far it hits, how
 * fast the projectile flies, how hard the weapon swings. None of these appear
 * in the stats mode, so knowing the hero's numbers by heart helps less than
 * picturing the model.
 *
 * One fact per failed guess, in the order that cuts the roster fastest.
 */
const props = defineProps({
  facts: { type: Array, default: () => [] },
  revealed: { type: Number, default: 1 },
  solved: { type: Boolean, default: false },
});

const shown = computed(() =>
  props.solved ? props.facts : props.facts.slice(0, props.revealed)
);

const hidden = computed(() => Math.max(0, props.facts.length - shown.value.length));
</script>

<template>
  <div class="anatomy">
    <p class="dim intro">Тело героя, а не его цифры в меню.</p>

    <ul class="facts">
      <li
        v-for="(fact, i) in shown"
        :key="fact.key"
        class="fact"
        :class="{ fresh: i === shown.length - 1 && !solved }"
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
      <template v-else-if="!solved">Всё, что известно о теле, уже на столе</template>
    </p>
  </div>
</template>

<style scoped>
.anatomy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1rem;
}

.intro {
  margin: 0;
  font-size: 0.95rem;
}

.facts {
  list-style: none;
  margin: 0;
  padding: 0;
  width: 100%;
  max-width: 520px;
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
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.note {
  margin: 0;
  font-size: 0.93rem;
  text-align: center;
}
</style>
