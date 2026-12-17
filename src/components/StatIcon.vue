<script setup>
import { computed } from 'vue';
import { iconDef } from '../lib/icons.js';

/** Renders one icon from the registry; renders nothing for an unknown name. */
const props = defineProps({
  name: { type: String, default: '' },
  size: { type: [Number, String], default: 18 },
});

const def = computed(() => iconDef(props.name));
const box = computed(() => `${props.size}px`);
</script>

<template>
  <img v-if="def?.src" class="stat-icon" :src="def.src" :style="{ width: box, height: box }" alt="" aria-hidden="true" />
  <svg
    v-else-if="def"
    class="stat-icon"
    :viewBox="def.vb"
    :style="{ width: box, height: box }"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="def.d" />
  </svg>
</template>

<style scoped>
.stat-icon {
  display: inline-block;
  vertical-align: -0.18em;
  flex-shrink: 0;
  opacity: 0.85;
  transition: opacity 0.18s ease, transform 0.18s ease, filter 0.18s ease;
}
</style>
