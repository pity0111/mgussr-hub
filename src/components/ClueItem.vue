<script setup>
import { computed } from 'vue';

/**
 * Price clue for the item mode. The price is always visible since it is the
 * whole premise; everything else is revealed one step per failed guess.
 */
const props = defineProps({
  hints: { type: Object, default: null },
});

/** Strips the tooltip's HTML down to plain text lines. */
function plain(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/h1>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#39;/g, "'")
    .replace(/\n{2,}/g, '\n')
    .trim();
}

const activeText = computed(() => plain(props.hints?.description ?? '').split('\n').filter(Boolean));
</script>

<template>
  <div v-if="hints" class="item-clue">
    <div class="price-block">
      <span class="price">{{ hints.cost }}</span>
      <span class="unit">золотых</span>
    </div>

    <div v-if="hints.showCategory" class="reveal">
      <span class="tag tag-accent">{{ hints.category }}</span>
      <span v-if="hints.neutral" class="tag">нейтральный</span>
    </div>

    <div v-if="hints.showStats" class="reveal">
      <p v-if="!hints.stats.length" class="dim small">Без бонусов характеристик.</p>
      <ul v-else class="stats">
        <li v-for="line in hints.stats.slice(0, 6)" :key="line.key + line.text">
          {{ line.text }}
        </li>
      </ul>
    </div>

    <div v-if="hints.showActive" class="reveal">
      <p v-if="hints.hasActive" class="active">
        <span class="tag tag-good">Активная</span>
        <span v-if="hints.activeCooldown" class="dim">
          перезарядка {{ hints.activeCooldown }} с
        </span>
      </p>
      <p v-else class="dim small">Активной способности нет.</p>
      <p v-if="hints.hasActive && activeText.length" class="active-text dim">
        {{ activeText[0] }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.item-clue {
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
  align-items: center;
}

.price-block {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
}

.price {
  font-size: 3rem;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}

.unit {
  color: var(--text-dim);
  font-size: 1rem;
}

.reveal {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  align-items: center;
  animation: pop 0.25s ease;
}

.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 0.9rem;
  justify-content: center;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 0.9rem;
  color: var(--text-dim);
}

.active {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
}

.active-text {
  margin: 0;
  font-size: 0.96rem;
  max-width: 46ch;
  text-align: center;
}

.small {
  font-size: 0.96rem;
  margin: 0;
}

@keyframes pop {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
}
</style>