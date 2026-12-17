<script setup>
import { useRouter } from 'vue-router';

const router = useRouter();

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
    desc: 'Угадай предмет, блок или моба Minecraft по картинке, крафту и фактам.',
    tag: '4 режима',
    to: '/minecraft',
    ready: true,
  },
  {
    id: 'next',
    name: 'Следующая игра',
    desc: 'Слот для ещё одной угадайки (CS2 / Valorant / LoL и т.д.). Добавляется по тому же шаблону.',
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
      <h1 class="fire-text">Guessr Hub</h1>
      <p class="tagline">
        <span class="dot" />
        Один сайт <span class="sep">·</span> несколько угадаек
        <span class="sep">·</span> выбирай игру
      </p>
    </div>

    <div class="games">
      <button
        v-for="(game, i) in games"
        :key="game.id"
        class="game-card panel enter"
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

    <p class="dim hub-note">
      Dota-режимы уже работают. Minecraft — MVP, который можно расширять новыми режимами и данными.
    </p>
  </div>
</template>

<style scoped>
.hub { display:flex; flex-direction:column; gap:1.75rem; }
.hero { text-align:center; padding-top:2.25rem; }
.eyebrow { margin:0 0 .6rem; color:var(--ember); font-weight:700; letter-spacing:.12em; text-transform:uppercase; font-size:.86rem; }
h1 { margin:0; font-size:clamp(2.8rem, 8vw, 5rem); font-weight:900; letter-spacing:-.035em; line-height:1; }
.tagline { margin:1rem auto 0; display:inline-flex; align-items:center; gap:.6rem; font-size:1.05rem; color:var(--text-dim); letter-spacing:.04em; flex-wrap:wrap; justify-content:center; }
.sep { color:var(--accent-hot); opacity:.7; }
.dot { width:8px; height:8px; border-radius:50%; background:var(--ember); box-shadow:0 0 10px var(--accent-hot); animation:blink 1.9s ease-in-out infinite; }
@keyframes blink { 0%,100%{ transform:scale(.8); opacity:.55;} 50%{ transform:scale(1.25); opacity:1;} }
.games { display:grid; gap:1.1rem; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); }
.game-card { display:flex; flex-direction:column; align-items:flex-start; gap:.65rem; padding:1.6rem; text-align:left; cursor:pointer; min-height:220px; }
.game-card::after { display:none; }
.game-flare { position:absolute; inset:auto -30% -70% -30%; height:120%; background:radial-gradient(closest-side, rgba(255,90,0,.45), transparent 72%); opacity:0; transition:opacity .35s ease, transform .45s ease; transform:translateY(18%) scale(.9); pointer-events:none; }
.game-card:hover:not(:disabled) { border-color:var(--accent); background:rgba(255,90,0,.1); transform:translateY(-4px); box-shadow:0 14px 34px rgba(0,0,0,.5), 0 0 30px rgba(255,90,0,.25); }
.game-card:hover:not(:disabled) .game-flare { opacity:1; transform:translateY(0) scale(1); }
.game-top { display:flex; align-items:center; justify-content:space-between; width:100%; gap:1rem; }
.game-icon { font-size:2rem; line-height:1; filter: drop-shadow(0 0 12px rgba(255,122,24,.35)); }
.game-title { font-size:1.7rem; font-weight:800; position:relative; }
.game-desc { font-size:1rem; position:relative; max-width:36ch; }
.game-cta { margin-top:auto; color:var(--ember); font-weight:700; position:relative; }
.hub-note { margin:0; text-align:center; font-size:.95rem; }
</style>
