<script setup>
import { computed } from 'vue';

/**
 * Loading-screen clue.
 *
 * Works like the portrait clue — a crop that opens up with each failed guess —
 * but the source is a wide illustration, so the frame is letterboxed and the
 * view pans across the scene instead of zooming into a square portrait.
 */
const props = defineProps({
  image: { type: String, default: null },
  style: { type: Object, default: () => ({}) },
  revealed: { type: Number, default: 1 },
  solved: { type: Boolean, default: false },
});

const zoomLabel = computed(() => {
  if (props.solved) return 'Полный экран';
  return `Приближение ${Math.round(100 - (props.revealed - 1) * 20)}%`;
});
</script>

<template>
  <div class="loading-clue">
    <div class="frame">
      <img v-if="image" :src="image" alt="" :style="style" draggable="false" />
      <div v-else class="placeholder">Нет иллюстрации</div>
      <span class="badge">{{ zoomLabel }}</span>
    </div>
    <p class="dim note">Каждый промах открывает кадр чуть шире.</p>
  </div>
</template>

<style scoped>
.loading-clue {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.frame {
  position: relative;
  width: 100%;
  max-width: 420px;
  aspect-ratio: 2 / 1;
  overflow: hidden;
  border-radius: var(--radius);
  border: 1px solid var(--border-strong);
  background: var(--bg-2);
  box-shadow: var(--shadow);
}

.frame img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform 0.45s ease, object-position 0.45s ease;
}

.placeholder {
  display: grid;
  place-items: center;
  height: 100%;
  color: var(--text-faint);
  font-size: 0.96rem;
}

.badge {
  position: absolute;
  left: 0.5rem;
  bottom: 0.5rem;
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.6);
  font-size: 0.86rem;
  color: var(--text-dim);
}

.note {
  margin: 0;
  font-size: 0.93rem;
}
</style>