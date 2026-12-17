<script setup>
import { computed, onMounted, watchEffect } from 'vue';
import { useRoute } from 'vue-router';
import { useHeroStore } from './stores/heroes.js';
import EmberLayer from './components/EmberLayer.vue';

const heroStore = useHeroStore();
const route = useRoute();
onMounted(() => heroStore.init());

const theme = computed(() => {
  const p = route.path || '/';
  if (p.startsWith('/dota')) return 'dota';
  if (p.startsWith('/minecraft')) return 'minecraft';
  return 'hub';
});

watchEffect(() => {
  document.body.dataset.theme = theme.value;
});
</script>

<template>
  <EmberLayer :theme="theme" />

  <header class="topbar">
    <RouterLink to="/" class="brand" aria-label="Guessr Hub">
      <span class="flame">{{ theme === 'minecraft' ? '⛏️' : theme === 'dota' ? '🔥' : '🎮' }}</span>
      <span class="brand-text">Guessr Hub</span>
    </RouterLink>
    <nav>
      <RouterLink class="btn btn-sm btn-ghost" to="/">Хаб</RouterLink>
      <RouterLink class="btn btn-sm btn-ghost" to="/dota">Dota</RouterLink>
      <RouterLink class="btn btn-sm btn-ghost" to="/minecraft">Minecraft</RouterLink>
    </nav>
  </header>

  <main class="shell">
    <RouterView />
  </main>
</template>
