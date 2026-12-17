<script setup>
import { useRouter } from 'vue-router';
import { MC_MODE_LIST } from '../stores/minecraft.js';
import { TRIVIA } from '../data/minecraft/trivia.js';

const router = useRouter();
const mcModeCount = MC_MODE_LIST.length + Object.keys(TRIVIA).length;

const games = [
  {
    id: 'dota',
    name: 'Dota Guesser',
    desc: 'Угадай героя Dota 2 по способностям, цитатам, характеристикам и другим подсказкам.',
    tag: '17 режимов',
    to: '/dota',
    ready: true,
  },
  {
    id: 'minecraft',
    name: 'Minecraft Guesser',
    desc: 'Угадай предмет, блок или моба и проверь знания механик Minecraft.',
    tag: `${mcModeCount} режимов`,
    to: '/minecraft',
    ready: true,
  },
  {
    id: 'next',
    name: 'Скоро',
    desc: 'Слот под следующую угадайку.',
    tag: 'скоро',
    to: '/',
    ready: false,
  },
];
</script>

<template>
  <div class="hub">
    <div class="hero">
      <p class="eyebrow">Игровой хаб</p>
      <h1 class="brand-text">Guessr Hub</h1>
      <p class="tagline dim">Выбери игру</p>
    </div>

    <div class="games">
      <button
        v-for="(game, i) in games"
        :key="game.id"
        class="game-card panel enter"
        :class="'card-' + game.id"
        :style="{ '--i': i + 1 }"
        :disabled="!game.ready"
        @click="router.push(game.to)"
      >
        <span class="game-flare" aria-hidden="true" />
        <div class="game-top">
          <span class="game-icon" aria-hidden="true">{{ game.id === 'dota' ? '🔥' : game.id === 'minecraft' ? '⛏️' : '🎮' }}</span>
          <span class="tag" :class="game.ready ? 'tag-accent' : ''">{{ game.tag }}</span>
        </div>
        <span class="game-title">{{ game.name }}</span>
        <span class="dim game-desc">{{ game.desc }}</span>
        <span class="game-cta">{{ game.ready ? 'Играть →' : 'Скоро' }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.hub { display:flex; flex-direction:column; gap:1.75rem; }
.hero { text-align:center; padding-top:2.25rem; }
.eyebrow { margin:0 0 .6rem; color:var(--text-dim); font-weight:700; letter-spacing:.12em; text-transform:uppercase; font-size:.86rem; }
h1 { margin:0; font-size:clamp(2.8rem, 8vw, 5rem); letter-spacing:-.035em; line-height:1; }
.tagline { margin:1rem auto 0; font-size:1.05rem; letter-spacing:.04em; }
.games { display:grid; gap:1.1rem; grid-template-columns:repeat(auto-fit,minmax(min(100%, 320px),1fr)); }
.game-card { display:flex; flex-direction:column; align-items:flex-start; gap:.65rem; padding:1.6rem; text-align:left; cursor:pointer; min-height:220px; }
.game-card::after { display:none; }
.game-flare { position:absolute; inset:auto -30% -70% -30%; height:120%; background:radial-gradient(closest-side, rgba(200,210,225,.25), transparent 72%); opacity:0; transition:opacity .35s ease, transform .45s ease; transform:translateY(18%) scale(.9); pointer-events:none; }
@media (hover: hover) {
  .game-card:hover:not(:disabled) { transform:translateY(-4px); box-shadow:0 14px 34px rgba(0,0,0,.45), 0 0 24px rgba(180,190,205,.12); }
  .game-card:hover:not(:disabled) .game-flare { opacity:1; transform:translateY(0) scale(1); }
}
.game-top { display:flex; align-items:center; justify-content:space-between; width:100%; gap:1rem; }
.game-icon { font-size:2rem; line-height:1; }
.game-title { font-size:1.7rem; font-weight:800; position:relative; }
.game-desc { font-size:1rem; position:relative; max-width:36ch; }
.game-cta { margin-top:auto; color:var(--ember); font-weight:700; position:relative; }

/* Game-specific accents inside neutral hub */
.card-dota { border-color: rgba(255, 122, 24, 0.28); }
.card-dota .game-flare { background: radial-gradient(closest-side, rgba(255,90,0,.45), transparent 72%); }
@media (hover: hover) {
  .card-dota:hover:not(:disabled) { border-color: rgba(255,122,24,.55); box-shadow:0 14px 34px rgba(0,0,0,.5), 0 0 30px rgba(255,90,0,.20); }
}
.card-dota .game-cta, .card-dota .tag-accent { color:#ffb03a; }
.card-dota .tag-accent { border-color: rgba(255,122,24,.45); background: rgba(255,122,24,.12); }

.card-minecraft { border-color: rgba(107, 196, 95, 0.28); }
.card-minecraft .game-flare { background: radial-gradient(closest-side, rgba(90,180,80,.45), transparent 72%); }
@media (hover: hover) {
  .card-minecraft:hover:not(:disabled) { border-color: rgba(107,196,95,.55); box-shadow:0 14px 34px rgba(0,0,0,.5), 0 0 30px rgba(90,180,80,.18); }
}
.card-minecraft .game-cta, .card-minecraft .tag-accent { color:#b7f07a; }
.card-minecraft .tag-accent { border-color: rgba(107,196,95,.45); background: rgba(107,196,95,.12); }

.card-next { opacity: .72; }
@media (max-width: 640px), (hover: none) {
  .game-flare { display: none; }
}
@media (max-width: 640px) {
  .hero { padding-top: 1.5rem; }
  .game-title, .game-desc, .game-cta { overflow-wrap: anywhere; }
  .game-card { min-height: 0; padding: 1.25rem; }
}
</style>
