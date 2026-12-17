<script setup>
import { watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useMinecraftTriviaStore } from '../../stores/minecraftTrivia.js';

const route = useRoute();
const router = useRouter();
const game = useMinecraftTriviaStore();
const letters = ['А', 'Б', 'В', 'Г'];

watch(() => route.params.mode, (m) => game.start(String(m || 'fall')), { immediate: true });

function optionClass(option) {
  if (!game.isAnswered) return '';
  if (option === game.current?.answer) return 'correct';
  if (option === game.picked) return 'wrong';
  return '';
}
</script>

<template>
  <div class="trivia">
    <header class="head">
      <button class="btn btn-sm btn-ghost" @click="router.push('/minecraft')">← Режимы</button>
      <div class="head-center">
        <span class="tag tag-accent">{{ game.modeDef.title }}</span>
        <span class="dim">Раунд {{ game.round }}</span>
      </div>
      <span class="tag">Вопрос {{ game.questionNumber }} / {{ game.roundSize }}</span>
    </header>

    <section v-if="game.current" class="quiz panel">
      <p class="eyebrow">Викторина · {{ game.score }} верно · рекорд {{ game.bestScore }}/{{ game.roundSize }}</p>
      <h1>{{ game.current.q }}</h1>

      <div class="options">
        <button
          v-for="(option, i) in game.current.choices"
          :key="i"
          class="option"
          :class="optionClass(option)"
          :disabled="game.isAnswered"
          @click="game.answer(option)"
        >
          <span class="option-key">{{ letters[i] }}</span>
          <span>{{ option }}</span>
        </button>
      </div>

      <div v-if="game.isAnswered" class="feedback" :class="game.isCorrect ? 'good' : 'bad'">
        <strong>{{ game.isCorrect ? 'Верно!' : 'Неверно' }}</strong>
        <span>Правильный ответ: <b>{{ game.current.answer }}</b></span>
        <span class="dim">{{ game.current.explain }}</span>
      </div>

      <button v-if="game.isAnswered" class="btn btn-primary next-btn" @click="game.next()">
        {{ game.index + 1 >= game.queue.length ? 'Завершить раунд' : 'Следующий вопрос' }}
      </button>
    </section>

    <section v-else class="result panel pop">
      <p class="eyebrow">Раунд завершён</p>
      <h1 class="score">{{ game.score }} / {{ game.roundSize }}</h1>
      <p class="dim">Лучший результат в этом режиме: {{ game.bestScore }} / {{ game.roundSize }}.</p>
      <div class="result-actions">
        <button class="btn btn-primary" @click="game.start(game.mode)">Ещё раунд</button>
        <button class="btn btn-ghost" @click="router.push('/minecraft')">К режимам</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.trivia { display:flex; flex-direction:column; gap:1rem; padding-top:1rem; }
.head { display:flex; align-items:center; justify-content:space-between; gap:.75rem; flex-wrap:wrap; }
.head > .btn { flex:0 0 auto; }
.head-center { display:flex; align-items:center; gap:.6rem; font-size:.96rem; min-width:0; flex-wrap:wrap; }
.head .tag { overflow-wrap:anywhere; }

.quiz { padding:1.6rem; display:flex; flex-direction:column; gap:1.2rem; }
.eyebrow { margin:0; color:var(--text-dim); font-size:.86rem; font-weight:700; letter-spacing:.1em; text-transform:uppercase; }
h1 { margin:0; font-size:clamp(1.5rem, 4vw, 2.2rem); line-height:1.25; }
.options { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.75rem; }
.option {
  display:flex; align-items:center; gap:.8rem; width:100%; min-width:0; padding:.95rem 1rem;
  text-align:left; border:1px solid var(--border); border-radius:var(--radius-sm);
  background:rgba(0,0,0,.18); transition:border-color .2s ease, background .2s ease, transform .2s ease;
}
.option > span:last-child { min-width:0; overflow-wrap:anywhere; }
.option:hover:not(:disabled) { border-color:var(--accent); background:var(--accent-dim); transform:translateY(-2px); }
.option.correct { border-color:var(--good); background:var(--good-dim); }
.option.wrong { border-color:var(--bad); background:var(--bad-dim); }
.option-key {
  flex:0 0 2rem; width:2rem; height:2rem; display:grid; place-items:center;
  border-radius:8px; border:1px solid var(--border-strong); color:var(--text-dim); font-weight:800; font-size:.85rem;
}
.feedback { display:flex; flex-direction:column; gap:.25rem; padding:1rem 1.1rem; border-radius:var(--radius-sm); border-left:3px solid; }
.feedback.good { border-color:var(--good); background:var(--good-dim); }
.feedback.bad { border-color:var(--bad); background:var(--bad-dim); }
.next-btn { align-self:flex-end; }

.result { padding:2rem 1.5rem; text-align:center; display:flex; flex-direction:column; align-items:center; gap:.6rem; }
.result h1.score { margin:0; font-size:clamp(2.6rem, 8vw, 4rem); color:var(--ember); }
.result-actions { display:flex; flex-wrap:wrap; gap:.75rem; justify-content:center; margin-top:.6rem; }

@media (hover: none) {
  .option:hover:not(:disabled) { transform:none; }
}
@media (max-width:640px) {
  .quiz { padding:1.15rem; }
  .options { grid-template-columns:1fr; }
  .option { padding:.8rem .85rem; }
  .option-key { flex-basis:1.8rem; width:1.8rem; height:1.8rem; }
  .next-btn { align-self:stretch; width:100%; }
  .result-actions .btn { flex:1 1 auto; }
}
</style>
