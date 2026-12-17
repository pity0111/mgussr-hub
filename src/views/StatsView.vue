<script setup>
import { computed } from 'vue';
import { useGameStore, MODE_LIST } from '../stores/game.js';
import { useHeroStore } from '../stores/heroes.js';

const game = useGameStore();
const heroStore = useHeroStore();

const rows = computed(() =>
  MODE_LIST.map((mode) => {
    const played = game.history.filter((h) => h.mode === mode.id);
    const won = played.filter((h) => h.won).length;
    return {
      mode,
      played: played.length,
      won,
      rate: played.length ? Math.round((won / played.length) * 100) : null,
      avg: won && played.length
        ? (played.filter((h) => h.won).reduce((n, h) => n + h.guesses, 0) / won).toFixed(1)
        : null,
    };
  })
);

const totalPlayed = computed(() => game.history.length);
const totalWon = computed(() => game.history.filter((h) => h.won).length);

/** Hero pool health: what each mode can actually be dealt. */
const pool = computed(() => ({
  total: heroStore.heroes.length,
  abilities: heroStore.withAbilities.length,
  quotes: heroStore.withQuotes.length,
  years: heroStore.withYear.length,
}));

function reset() {
  if (confirm('Сбросить всю статистику?')) game.resetHistory();
}
</script>

<template>
  <div class="stats-view">
    <h1>Статистика</h1>

    <section class="panel block">
      <h2>База героев</h2>
      <dl class="pool">
        <div><dt>Всего героев</dt><dd>{{ pool.total }}</dd></div>
        <div><dt>Со способностями</dt><dd>{{ pool.abilities }}</dd></div>
        <div><dt>С цитатами</dt><dd>{{ pool.quotes }}</dd></div>
        <div><dt>С годом выхода</dt><dd>{{ pool.years }}</dd></div>
      </dl>
    </section>

    <section class="panel block">
      <h2>Раунды</h2>
      <p v-if="!totalPlayed" class="dim">Ещё не сыграно ни одного раунда.</p>
      <template v-else>
          <p class="summary">
            Сыграно <strong>{{ totalPlayed }}</strong>, угадано
            <strong>{{ totalWon }}</strong>
          </p>
          <table class="table">
            <thead>
              <tr>
                <th>Режим</th>
                <th>Сыграно</th>
                <th>Угадано</th>
                <th>Точность</th>
                <th>Ср. попыток</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rows" :key="r.mode.id">
                <td>{{ r.mode.title }}</td>
                <td>{{ r.played }}</td>
                <td>{{ r.won }}</td>
                <td class="rate">
                  <span v-if="r.rate === null">—</span>
                  <template v-else>
                    <span class="bar">
                      <span
                        class="bar-fill"
                        :style="{ '--w': r.rate + '%' }"
                      />
                    </span>
                    <span class="rate-num">{{ r.rate }}%</span>
                  </template>
                </td>
                <td>{{ r.avg ?? '—' }}</td>
              </tr>
            </tbody>
          </table>
        <button class="btn btn-sm btn-ghost" @click="reset">Сбросить</button>
      </template>
    </section>

    <section v-if="game.history.length" class="panel block">
      <h2>История</h2>
      <ol class="history">
        <li v-for="(h, i) in game.history" :key="i" :style="{ '--i': i }">
          <span class="tag" :class="h.won ? 'tag-good' : 'tag-bad'">
            {{ h.won ? 'угадан' : 'мимо' }}
          </span>
          <span class="dim">{{ h.answer }}</span>
          <span class="faint">{{ h.guesses }}</span>
        </li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.stats-view {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding-top: 1rem;
}

h1 {
  margin: 0;
  font-size: 2.1rem;
}

.block {
  padding: 1.6rem;
}

.block:nth-of-type(1) {
  animation: riseIn 0.4s 0.02s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
}
.block:nth-of-type(2) {
  animation: riseIn 0.4s 0.1s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
}
.block:nth-of-type(3) {
  animation: riseIn 0.4s 0.18s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
}

h2 {
  margin: 0 0 0.9rem;
  font-size: 0.93rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--text-faint);
}

.pool {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 0.75rem;
  margin: 0;
}

.pool > div {
  padding: 0.7rem 0.85rem;
  border-radius: var(--radius-sm);
  background: linear-gradient(160deg, rgba(255, 122, 24, 0.1), rgba(30, 12, 8, 0.2));
  border: 1px solid var(--border);
  transition: transform 0.2s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}

.pool > div:hover {
  transform: translateY(-3px);
  border-color: var(--accent);
  box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45), 0 0 22px rgba(255, 90, 0, 0.28);
}

.pool dt {
  font-size: 0.92rem;
  color: var(--text-faint);
}

.pool dd {
  margin: 0.15rem 0 0;
  font-size: 1.9rem;
  font-weight: 800;
  background: var(--fire);
  background-size: 220% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: fireSweep 6s linear infinite;
}

.summary {
  margin: 0 0 0.9rem;
  font-size: 0.92rem;
  color: var(--text-dim);
}

.summary strong {
  color: var(--ember);
}

.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 1rem;
  margin-bottom: 1rem;
}

.table th,
.table td {
  padding: 0.5rem;
  text-align: left;
  border-bottom: 1px solid var(--border);
}

.table tbody tr {
  transition: background 0.18s ease, transform 0.18s ease;
}

.table tbody tr:hover {
  background: rgba(255, 90, 0, 0.1);
  transform: translateX(3px);
}

.table thead th {
  font-size: 0.87rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-faint);
  font-weight: 600;
}

/* Accuracy is a gradient-filled track that fills to the value on mount. */
.rate {
  min-width: 150px;
}

.bar {
  display: inline-block;
  vertical-align: middle;
  width: 82px;
  height: 8px;
  margin-right: 0.5rem;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  overflow: hidden;
}

.bar-fill {
  display: block;
  height: 100%;
  width: var(--w, 0%);
  border-radius: inherit;
  background: var(--fire);
  background-size: 220% 100%;
  animation: fireSweep 4s linear infinite, grow 0.9s 0.2s cubic-bezier(0.2, 0.9, 0.3, 1)
    backwards;
  box-shadow: 0 0 12px rgba(255, 90, 0, 0.65);
}

@keyframes grow {
  from {
    width: 0;
  }
}

.rate-num {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--ember);
}

.history {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.history li {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 1rem;
  padding: 0.3rem 0.5rem;
  border-radius: var(--radius-sm);
  animation: riseIn 0.35s cubic-bezier(0.2, 0.9, 0.3, 1) backwards;
  animation-delay: calc(var(--i, 0) * 45ms);
  transition: background 0.18s ease, transform 0.18s ease;
}

.history li:hover {
  background: rgba(255, 90, 0, 0.1);
  transform: translateX(4px);
}

.tag-bad {
  background: var(--bad-dim);
  border-color: rgba(255, 77, 94, 0.5);
  color: var(--bad);
  box-shadow: 0 0 14px rgba(255, 77, 94, 0.3);
}
@media (max-width: 640px) {
  .block { padding: 1.15rem; }
  .pool { grid-template-columns: repeat(auto-fit, minmax(min(100%, 140px), 1fr)); }
  .table { display: block; overflow-x: auto; font-size: 0.9rem; }
  .rate { min-width: 90px; }
  .bar { width: 48px; }
  .history li > span { min-width: 0; overflow-wrap: anywhere; }
}
@media (hover: none) {
  .pool > div:hover, .table tbody tr:hover, .history li:hover { transform: none; }
}
</style>