<script setup>
import { computed } from 'vue';

/**
 * Ability icon clue.
 *
 * The label shows what the game calls the ability — passive, active or ultimate.
 * The underlying `behavior` field is a targeting type ("Point Target",
 * ["Unit Target","AOE"]) and means nothing to a player, so it is not shown.
 */
const props = defineProps({
  abilities: { type: Array, default: () => [] },
  revealed: { type: Number, default: 1 },
});

const KIND_LABELS = {
  passive: 'Пассивная',
  active: 'Активная',
  ultimate: 'Ульта',
};

const kindLabel = (kind) => KIND_LABELS[kind] ?? null;
const remaining = computed(() => 5 - props.revealed);
</script>

<template>
  <div class="abilities">
    <p v-if="!abilities.length" class="dim">У этого героя нет способностей в базе.</p>
    <div
      v-for="(ability, i) in abilities"
      :key="ability.id"
      class="ability"
      :class="{ fresh: i === revealed - 1 }"
    >
      <img v-if="ability.image" :src="ability.image" :alt="ability.name" loading="lazy" />
      <div v-else class="no-icon" aria-hidden="true">{{ (ability.name ?? '?').charAt(0) }}</div>
      <div class="meta">
        <p class="name">{{ ability.name }}</p>
        <p v-if="kindLabel(ability.kind)" class="behavior">
          {{ kindLabel(ability.kind) }}
        </p>
      </div>
    </div>
    <p v-if="remaining > 0" class="dim more">
      Ещё {{ remaining }} {{ remaining === 1 ? 'подсказка' : 'подсказки' }} откроется
    </p>
  </div>
</template>

<style scoped>
.abilities {
  display: flex;
  flex-wrap: wrap;
  gap: 0.7rem;
}

.ability {
  display: flex;
  align-items: center;
  gap: 0.7rem;
  padding: 0.55rem 0.9rem 0.55rem 0.55rem;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  animation: pop 0.25s ease;
}

.ability.fresh {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-dim);
}

img {
  width: 46px;
  height: 46px;
  border-radius: 8px;
  background: var(--bg-2);
}

/*
 * Fallback for abilities whose icon URL 404s on Valve's CDN — a reworked
 * ability that points at a path Valve never published.
 */
.no-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  flex-shrink: 0;
  border-radius: 8px;
  background: var(--bg-2);
  border: 1px dashed var(--border-strong);
  font-weight: 700;
  font-size: 1.2rem;
  color: var(--text-faint);
}

.meta {
  min-width: 0;
}

.name {
  margin: 0;
  font-weight: 600;
  font-size: 0.95rem;
}

.behavior {
  margin: 0;
  font-size: 0.9rem;
  color: var(--text-faint);
}

.more {
  width: 100%;
  margin: 0;
  font-size: 0.93rem;
}

@keyframes pop {
  from {
    opacity: 0;
    transform: scale(0.9);
  }
}
</style>