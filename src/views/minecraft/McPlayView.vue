<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useMinecraftStore } from '../../stores/minecraft.js';

const route = useRoute();
const router = useRouter();
const game = useMinecraftStore();
const input = ref('');
const picked = ref(null);
const message = ref('');

const suggestions = computed(() => {
  if (picked.value) return [];
  return game.suggest(input.value, 8);
});

watch(() => route.params.mode, (m) => { game.start(String(m || 'item')); input.value=''; picked.value=null; message=''; }, { immediate: true });
watch(input, (v) => { if (picked.value && v !== picked.value.name) picked.value = null; });

function choose(item) { picked.value = item; input.value = item.name; }
function submit() {
  const value = picked.value || input.value;
  const res = game.guess(value);
  if (res.duplicate) message.value = 'Уже пробовали.';
  else if (!res.entity) message.value = 'Не найдено. Выберите из подсказок.';
  else message.value = '';
  input.value = '';
  picked.value = null;
}
function onEnter() {
  if (!picked.value && suggestions.value.length) { choose(suggestions.value[0]); return; }
  submit();
}
</script>

<template>
  <div class="play">
    <header class="head">
      <button class="btn btn-sm btn-ghost" @click="router.push('/minecraft')">← режимы</button>
      <div class="head-center">
        <span class="tag tag-accent">{{ game.modeDef.title }}</span>
        <span class="dim">Раунд {{ game.round }}</span>
      </div>
      <span class="tag" :class="game.attemptsLeft <= 2 && !game.isOver ? 'tag-warn' : ''">
        {{ game.isOver ? 'Раунд окончен' : `Осталось ${game.attemptsLeft}` }}
      </span>
    </header>

    <section class="clue panel">
      <template v-if="game.mode === 'item' && game.answer">
        <p class="dim">Что это за предмет?</p>
        <div class="icon-wrap">
          <img :src="game.answer.icon" :alt="game.isOver ? game.answer.name : 'предмет'" class="mc-icon" :class="{ blurred: !game.isOver && game.revealed <= 1 }" />
        </div>
        <p v-if="game.revealed >= 2" class="hint">Категория: <strong>{{ game.answer.category }}</strong></p>
      </template>

      <template v-else-if="game.mode === 'craft' && game.answer">
        <p class="dim">Что крафтится из этих ингредиентов?</p>
        <ul class="facts">
          <li v-for="(ing, i) in game.answer.ingredients" :key="i">{{ ing }}</li>
        </ul>
        <p v-if="game.isOver" class="hint">Ответ: <strong>{{ game.answer.name }}</strong></p>
      </template>

      <template v-else-if="game.mode === 'mob' && game.answer">
        <p class="dim">Какой это моб?</p>
        <ul class="facts">
          <li v-for="(f, i) in game.mobFacts" :key="i"><span class="fact-label">{{ f.label }}:</span> {{ f.text }}</li>
        </ul>
        <p v-if="game.revealed < 4 && !game.isOver" class="dim small">Следующая подсказка откроется после ошибки.</p>
      </template>

      <template v-else-if="game.mode === 'block' && game.answer">
        <p class="dim">Какой это блок?</p>
        <ul class="facts">
          <li v-for="(f, i) in game.blockFacts" :key="i"><span class="fact-label">{{ f.label }}:</span> {{ f.text }}</li>
        </ul>
        <p v-if="game.revealed < 4 && !game.isOver" class="dim small">Следующая подсказка откроется после ошибки.</p>
      </template>
    </section>

    <section v-if="!game.isOver" class="guess">
      <div class="guess-box">
        <form @submit.prevent="onEnter">
          <input v-model="input" class="input" type="text" placeholder="Введите название..." autocomplete="off" spellcheck="false" />
          <button class="btn btn-primary" type="submit" :disabled="!input.trim()">Угадать</button>
        </form>
        <ul v-if="suggestions.length" class="suggestions panel">
          <li v-for="s in suggestions" :key="s.id">
            <button type="button" @mousedown.prevent="choose(s)">
              <img v-if="s.icon" :src="s.icon" alt="" loading="lazy" />
              <span>{{ s.name }}</span>
            </button>
          </li>
        </ul>
        <p v-if="message" class="dim no-match">{{ message }}</p>
      </div>
      <button class="btn btn-sm btn-ghost give-up" @click="game.giveUp()">Сдаться</button>
    </section>

    <section v-if="game.guesses.length" class="tries panel">
      <ul class="try-chips">
        <li v-for="g in game.guesses" :key="g.id + g.name">
          <img v-if="g.icon" :src="g.icon" alt="" loading="lazy" />
          <span>{{ g.name }}</span>
          <span v-if="g.correct" class="tag tag-good">верно</span>
        </li>
      </ul>
    </section>

    <section v-if="game.isOver && game.answer" class="result panel pop" :class="game.status">
      <img v-if="game.answer.icon" :src="game.answer.icon" :alt="game.answer.name" class="result-portrait" />
      <div class="result-body">
        <p class="verdict">
          <template v-if="game.status === 'won'">Верно — это <strong>{{ game.answer.name }}</strong></template>
          <template v-else>Это был <strong>{{ game.answer.name }}</strong></template>
        </p>
        <p class="dim">{{ game.status === 'won' ? 'Угадано' : 'Попытки закончились' }} за {{ game.guesses.length }} попыт.</p>
        <div class="result-actions">
          <button class="btn btn-primary" @click="game.start(game.mode)">Ещё раунд</button>
          <button class="btn btn-ghost" @click="router.push('/minecraft')">К режимам</button>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.play { display:flex; flex-direction:column; gap:1rem; padding-top:1rem; }
.head { display:flex; align-items:center; justify-content:space-between; gap:.75rem; }
.head-center { display:flex; align-items:center; gap:.6rem; font-size:.96rem; }
.tag-warn { color:var(--close); border-color:var(--close); }
.clue { padding:1.7rem; min-height:170px; display:flex; flex-direction:column; gap:1rem; align-items:flex-start; }
.icon-wrap { width:140px; height:140px; display:grid; place-items:center; background:rgba(0,0,0,.25); border-radius:16px; border:1px solid var(--border-strong); }
.mc-icon { width:96px; height:96px; image-rendering: pixelated; object-fit:contain; transition: filter .3s ease, transform .3s ease; }
.mc-icon.blurred { filter: blur(10px) brightness(.8); transform: scale(1.05); }
.facts { margin:0; padding-left:1.2rem; display:flex; flex-direction:column; gap:.45rem; font-size:1.05rem; }
.fact-label { color: var(--ember); font-weight:700; }
.hint { margin:0; font-size:1rem; }
.small { font-size:.92rem; margin:0; }
.guess { display:flex; align-items:flex-start; gap:.6rem; }
.guess-box { position:relative; flex:1; }
.guess form { display:flex; gap:.6rem; }
.give-up { flex-shrink:0; }
.tries { }
.try-chips { display:flex; flex-wrap:wrap; gap:.55rem; margin:0; padding:1rem; list-style:none; }
.try-chips li { display:flex; align-items:center; gap:.5rem; padding:.35rem .9rem .35rem .35rem; background:linear-gradient(180deg, rgba(70,30,16,.85), rgba(38,15,9,.85)); border-radius:999px; font-size:1.02rem; border:1px solid var(--border-strong); }
.try-chips img { width:28px; height:28px; image-rendering:pixelated; object-fit:contain; }
.result { display:flex; gap:1.2rem; padding:1.5rem; align-items:flex-start; }
.result.won { border-color:var(--good); background:linear-gradient(150deg, rgba(255,190,61,.12), rgba(255,90,0,.06)); }
.result.lost { border-color:var(--bad); background:linear-gradient(150deg, rgba(255,77,94,.12), rgba(40,14,10,.6)); }
.result-portrait { width:96px; height:96px; image-rendering:pixelated; object-fit:contain; background:rgba(0,0,0,.25); border-radius:14px; padding:10px; border:1px solid var(--border-strong); }
.verdict { margin:0 0 .35rem; font-size:1.5rem; }
.verdict strong { color:var(--ember); }
.result-actions { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:1rem; }
@media (max-width:560px){ .result{ flex-direction:column; align-items:center; text-align:center; } .guess{ flex-direction:column; align-items:stretch; } .result-actions{ justify-content:center; } }
</style>
