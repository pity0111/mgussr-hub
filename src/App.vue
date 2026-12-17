<script setup>
import { onMounted } from 'vue';
import { useHeroStore } from './stores/heroes.js';
import EmberLayer from './components/EmberLayer.vue';

const heroStore = useHeroStore();
onMounted(() => heroStore.init());
</script>

<template>
  <EmberLayer />

  <header class="topbar">
    <RouterLink to="/" class="brand">
      <span class="flame">🔥</span>
      <span class="fire-text">Guessr Hub</span>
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
