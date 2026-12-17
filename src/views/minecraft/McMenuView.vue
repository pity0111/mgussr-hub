<script setup>
import { useRouter } from 'vue-router';
import { MC_MODE_LIST } from '../../stores/minecraft.js';
import { TRIVIA, TRIVIA_MODE_LIST } from '../../data/minecraft/trivia.js';
import mcData from '../../data/minecraft/items.js';

const router = useRouter();
function plural(n, one, few, many) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
const variantWord = (n) => plural(n, 'вариант', 'варианта', 'вариантов');
const questionWord = (n) => plural(n, 'вопрос', 'вопроса', 'вопросов');

const counts = {
  item: mcData.items.filter((i) => i.icon).length,
  'item-facts': mcData.items.filter((i) => (i.facts || []).length >= 3).length,
  mob: mcData.mobs.length,
  craft: mcData.recipes.filter((r) => r.icon && (r.ingredients || []).length).length,
  block: mcData.blocks.length,
  version: (mcData.versions || []).length,
};
const triviaCounts = Object.fromEntries(
  TRIVIA_MODE_LIST.map((mode) => [mode.id, (TRIVIA[mode.id] || []).length]),
);
const totalModes = MC_MODE_LIST.length + TRIVIA_MODE_LIST.length;
</script>

<template>
  <div class="menu">
    <div class="hero">
      <p class="eyebrow"><RouterLink to="/" class="back-link">← Хаб</RouterLink></p>
      <h1 class="fire-text">Minecraft Guesser</h1>
      <p class="tagline">
        <span class="dot" />
        Угадай предмет / моба / блок и проверь знания <span class="sep">·</span> {{ totalModes }} режимов
      </p>
    </div>

    <div class="section-head">
      <h2>Угадайки</h2>
      <span class="dim">6 попыток</span>
    </div>
    <div class="modes">
      <button
        v-for="(mode, i) in MC_MODE_LIST"
        :key="mode.id"
        class="mode panel enter"
        :style="{ '--i': i + 1 }"
        @click="router.push(`/minecraft${mode.path}`)"
      >
        <span class="mode-flare" aria-hidden="true" />
        <span class="mode-title">{{ mode.title }}</span>
        <span class="dim mode-blurb">{{ mode.blurb }}</span>
        <span class="tag">{{ counts[mode.id] }} {{ variantWord(counts[mode.id]) }}</span>
      </button>
    </div>

    <div class="section-head">
      <h2>Викторины</h2>
      <span class="dim">8 вопросов подряд</span>
    </div>
    <div class="modes">
      <button
        v-for="(mode, i) in TRIVIA_MODE_LIST"
        :key="mode.id"
        class="mode panel enter"
        :style="{ '--i': i + 1 }"
        @click="router.push(`/minecraft${mode.path}`)"
      >
        <span class="mode-flare" aria-hidden="true" />
        <span class="mode-title">{{ mode.title }}</span>
        <span class="dim mode-blurb">{{ mode.blurb }}</span>
        <span class="tag">{{ triviaCounts[mode.id] }} {{ questionWord(triviaCounts[mode.id]) }}</span>
      </button>
    </div>

    <p class="dim note">В угадайках новая подсказка открывается после ошибки; в режиме версий достаточно major.minor (например 1.21). В викторинах 8 случайных вопросов и рекорд сохраняется в браузере.</p>
  </div>
</template>

<style scoped>
.menu { display:flex; flex-direction:column; gap:1.75rem; }
.hero { text-align:center; padding-top:2.25rem; }
.eyebrow { margin:0 0 .6rem; }
.back-link { color: var(--text-dim); text-decoration:none; font-weight:600; }
.back-link:hover { color: var(--ember); }
h1 { margin:0; font-size:clamp(2.6rem, 8vw, 4.6rem); font-weight:900; letter-spacing:-.035em; line-height:1; }
.tagline { margin:1rem auto 0; display:inline-flex; align-items:center; gap:.6rem; font-size:1.05rem; color:var(--text-dim); flex-wrap:wrap; justify-content:center; }
.section-head { display:flex; align-items:baseline; justify-content:space-between; gap:1rem; margin-top:.25rem; }
.section-head h2 { margin:0; font-size:1.25rem; }
.sep { color:var(--accent-hot); opacity:.7; }
.dot { width:8px; height:8px; border-radius:50%; background:var(--ember); box-shadow:0 0 10px var(--accent-hot); animation:blink 1.9s ease-in-out infinite; }
@keyframes blink { 0%,100%{ transform:scale(.8); opacity:.55;} 50%{ transform:scale(1.25); opacity:1;} }
.modes { display:grid; gap:1.1rem; grid-template-columns:repeat(auto-fit,minmax(min(100%, 300px),1fr)); }
.mode { display:flex; flex-direction:column; align-items:flex-start; gap:.5rem; padding:1.5rem 1.6rem; text-align:left; cursor:pointer; }
.mode::after{ display:none; }
.mode-flare { position:absolute; inset:auto -30% -70% -30%; height:120%; background:radial-gradient(closest-side, color-mix(in srgb, var(--accent) 45%, transparent), transparent 72%); opacity:0; transition:opacity .35s ease, transform .45s ease; transform:translateY(18%) scale(.9); pointer-events:none; }
@media (hover: hover) {
  .mode:hover { border-color:var(--accent); background:color-mix(in srgb, var(--accent) 14%, transparent); transform:translateY(-4px); box-shadow:0 14px 34px rgba(0,0,0,.5), 0 0 30px color-mix(in srgb, var(--accent) 30%, transparent); }
  .mode:hover .mode-flare { opacity:1; transform:translateY(0) scale(1); }
}
.mode-title { font-size:1.4rem; font-weight:800; position:relative; }
.mode-blurb { font-size:1rem; position:relative; }
.mode .tag { margin-top:.3rem; position:relative; }
.note { text-align:center; margin:0; }
@media (max-width: 640px), (hover: none) {
  .mode-flare { display: none; }
}
@media (max-width: 640px) {
  .hero { padding-top: 1.5rem; }
  h1 { overflow-wrap: anywhere; }
  .mode-title, .mode-blurb { overflow-wrap: anywhere; }
  .mode { padding: 1.25rem; }
  .note { text-align: left; }
}
</style>
