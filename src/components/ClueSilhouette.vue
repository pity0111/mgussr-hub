<script setup>
import { computed } from 'vue';

/**
 * Silhouette clue.
 *
 * The portrait with every pixel painted black, so only the outline is left:
 * horns, wings, a hat, the shape of a mount. The frame starts blurred and
 * zoomed and sharpens with each miss, then colour floods back as the last
 * layer falls away.
 */
const props = defineProps({
  image: { type: String, default: null },
  revealed: { type: Number, default: 1 },
  solved: { type: Boolean, default: false },
});

/** Filter + zoom per tier, indexed from the first guess. */
const TIERS = [
  { filter: 'blur(16px) brightness(0)', scale: 1.4 },
  { filter: 'blur(10px) brightness(0)', scale: 1.28 },
  { filter: 'blur(5px) brightness(0)', scale: 1.14 },
  { filter: 'brightness(0)', scale: 1 },
  { filter: 'none', scale: 1 },
];

const style = computed(() => {
  const tier = TIERS[Math.min(props.revealed, TIERS.length) - 1];
  return {
    filter: tier.filter,
    transform: `scale(${tier.scale})`,
    transition: 'filter 0.5s ease, transform 0.5s ease',
  };
});
</script>

<template>
  <div class="silhouette">
    <div class="frame">
      <img v-if="image" :src="image" alt="" aria-hidden="true" :style="solved ? {} : style" />
      <span v-else class="dim">Нет портрета</span>
    </div>
    <p v-if="!solved" class="dim hint">
      Тень без единой черты. Каждая неудачная попытка добавляет деталей.
    </p>
  </div>
</template>

<style scoped>
.silhouette {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
}

.frame {
  width: min(320px, 68vw);
  aspect-ratio: 1;
  border-radius: var(--radius);
  border: 1px solid var(--border-strong);
  background: radial-gradient(circle at 50% 40%, #241a16, #0d0908 72%);
  overflow: hidden;
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.7);
}

.frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  will-change: filter, transform;
}

.hint {
  margin: 0;
  font-size: 0.93rem;
  text-align: center;
}
</style>
