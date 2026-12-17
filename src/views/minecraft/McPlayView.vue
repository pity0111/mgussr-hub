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

watch(() => route.params.mode, (m) => { game.start(String(m || 'item')); input.value=''; picked.value=null; message.value=''; }, { immediate: true });
watch(input, (v) => { if (picked.value && v !== picked.value.name) picked.value = null; });

function choose(item) { picked.value = item; input.value = item.name || item.answer || ''; }
function submit() {
  const value = picked.value || input.value;
  const res = game.guess(value);
  if (res.duplicate) message.value = 'Уже пробовал.';
  else if (!res.entity) message.value = 'Не нашёл. Выбери из подсказок.';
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
      <button class="btn btn-sm btn-ghost" @click="router.push('/minecraft')">← Режимы</button>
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
          <img :src="game.answer.icon" :alt="game.isOver ? game.answer.name : 'Предмет'" class="mc-icon" :class="{ blurred: !game.isOver && game.revealed <= 1 }" />
        </div>
        <p v-if="game.revealed >= 2" class="hint">Категория: <strong>{{ game.answer.category }}</strong></p>
      </template>

      <template v-else-if="game.mode === 'craft' && game.answer">
        <p class="dim">Что крафтится из этих ингредиентов? (ингредиенты открываются по одному)</p>
        <ul class="facts">
          <li v-for="(ing, i) in game.craftFacts" :key="i">{{ ing }}</li>
        </ul>
        <p v-if="game.revealed < (game.answer.ingredients?.length || 0) && !game.isOver" class="dim small">Следующий ингредиент откроется после ошибки.</p>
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

      <template v-else-if="game.mode === 'item-facts' && game.answer">
        <p class="dim">Угадай предмет по фактам (факты открываются по одному)</p>
        <div class="icon-wrap small-icon" v-if="game.isOver">
          <img :src="game.answer.icon" :alt="game.answer.name" class="mc-icon" />
        </div>
        <ul class="facts">
          <li v-for="(f, i) in game.itemFacts" :key="i">{{ f }}</li>
        </ul>
        <p v-if="game.revealed < (game.answer.facts?.length || 0) && !game.isOver" class="dim small">Следующий факт откроется после ошибки.</p>
      </template>

      <template v-else-if="game.mode === 'version' && game.answer">
        <p class="dim">В какой версии (major.minor) это появилось?</p>
        <div class="version-prompt">
          <span class="version-name">{{ game.answer.prompt || game.answer.name }}</span>
        </div>
        <p class="dim small">Ответ в формате <strong>1.21</strong> (достаточно major.minor, даже если это было в 1.21.1).</p>
        <p v-if="game.isOver" class="hint">Версия: <strong>{{ game.answer.answer }}</strong><span v-if="game.answer.explain" class="dim"> — {{ game.answer.explain }}</span></p>
      </template>
    </section>

    <section v-if="!game.isOver" class="guess">
      <div class="guess-box">
        <form @submit.prevent="onEnter">
          <input v-model="input" class="input" type="text" :placeholder="game.mode === 'version' ? 'Например: 1.21' : 'Введи название...'" autocomplete="off" spellcheck="false" />
          <button class="btn btn-primary" type="submit" :disabled="!input.trim()">Ответить</button>
        </form>
        <ul v-if="suggestions.length" class="suggestions panel">
          <li v-for="s in suggestions" :key="s.id">
            <button type="button" @mousedown.prevent="choose(s)">
              <img v-if="s.icon" :src="s.icon" alt="" loading="lazy" />
              <span>{{ s.name || s.answer }}</span>
            </button>
          </li>
        </ul>
        <p v-if="message" class="dim no-match">{{ message }}</p>
      </div>
      <button class="btn btn-sm btn-ghost give-up" @click="game.giveUp()">Сдаться</button>
    </section>

    <section v-if="game.guesses.length" class="tries panel">
      <ul class="try-chips">
        <li v-for="(g, i) in game.guesses" :key="g.id + '-' + i">
          <img v-if="g.icon" :src="g.icon" alt="" loading="lazy" />
          <span>{{ g.name }}</span>
          <span v-if="g.correct" class="tag tag-good">Верно</span>
        </li>
      </ul>
    </section>

    <section v-if="game.isOver && game.answer" class="result panel pop" :class="game.status">
      <img v-if="game.answer.icon" :src="game.answer.icon" :alt="game.answer.name" class="result-portrait" />
      <div class="result-body">
        <p class="verdict">
          <template v-if="game.status === 'won'">Верно — это <strong>{{ game.answer.name || game.answer.answer }}</strong></template>
          <template v-else>Нет — это <strong>{{ game.answer.name || game.answer.answer }}</strong></template>
        </p>
        <p class="dim" v-if="game.answer.explain && game.mode === 'version'">{{ game.answer.explain }}</p>
        <p class="dim">{{ game.status === 'won' ? 'Попыток' : 'Попытки закончились' }}: {{ game.guesses.length }}.</p>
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
.head { display:flex; align-items:center; justify-content:space-between; gap:.75rem; flex-wrap:wrap; }
.head > .btn { flex:0 0 auto; }
.head-center { display:flex; align-items:center; gap:.6rem; font-size:.96rem; min-width:0; flex-wrap:wrap; }
.head .tag { overflow-wrap:anywhere; }
.tag-warn { color:var(--close); border-color:var(--close); }
.clue { padding:1.7rem; min-height:170px; display:flex; flex-direction:column; gap:1rem; align-items:flex-start; }
.icon-wrap { width:140px; height:140px; display:grid; place-items:center; background:rgba(0,0,0,.25); border-radius:16px; border:1px solid var(--border-strong); }
.icon-wrap.small-icon { width:96px; height:96px; }
.mc-icon { width:96px; height:96px; image-rendering: pixelated; object-fit:contain; transition: filter .3s ease, transform .3s ease; }
.icon-wrap.small-icon .mc-icon { width:64px; height:64px; }
.mc-icon.blurred { filter: blur(10px) brightness(.8); transform: scale(1.05); }
.facts { margin:0; padding-left:1.2rem; display:flex; flex-direction:column; gap:.45rem; font-size:1.05rem; overflow-wrap:anywhere; }
.fact-label { color: var(--ember); font-weight:700; }
.hint { margin:0; font-size:1rem; }
.small { font-size:.92rem; margin:0; }
.version-prompt { padding: .9rem 1.1rem; border-radius: 12px; background: rgba(0,0,0,.25); border: 1px solid var(--border-strong); }
.version-name { font-size: 1.35rem; font-weight: 800; color: var(--ember); }
.guess { display:flex; align-items:flex-start; gap:.6rem; }
.guess-box { position:relative; flex:1; }
.guess form { display:flex; gap:.6rem; }
.give-up { flex-shrink:0; }
.tries { }
.try-chips { display:flex; flex-wrap:wrap; gap:.55rem; margin:0; padding:1rem; list-style:none; }
.try-chips li { display:flex; align-items:center; gap:.5rem; padding:.35rem .9rem .35rem .35rem; background:linear-gradient(180deg, color-mix(in srgb, var(--panel-solid) 92%, #000 8%), color-mix(in srgb, var(--panel-solid) 82%, #000 18%)); border-radius:999px; font-size:1.02rem; border:1px solid var(--border-strong); }
.try-chips img { width:28px; height:28px; image-rendering:pixelated; object-fit:contain; }
.result { display:flex; gap:1.2rem; padding:1.5rem; align-items:flex-start; }
.result.won { border-color:var(--good); background:linear-gradient(150deg, color-mix(in srgb, var(--good) 14%, transparent), color-mix(in srgb, var(--accent) 8%, transparent)); }
.result.lost { border-color:var(--bad); background:linear-gradient(150deg, color-mix(in srgb, var(--bad) 14%, transparent), color-mix(in srgb, var(--panel-solid) 85%, #000 15%)); }
.result-portrait { width:96px; height:96px; image-rendering:pixelated; object-fit:contain; background:rgba(0,0,0,.25); border-radius:14px; padding:10px; border:1px solid var(--border-strong); }
.verdict { margin:0 0 .35rem; font-size:1.5rem; }
.verdict strong { color:var(--ember); }
.result-actions { display:flex; flex-wrap:wrap; gap:.5rem; margin-top:1rem; }
.result-actions .btn { flex:0 1 auto; }
@media (max-width:560px){
  .result{ flex-direction:column; align-items:center; text-align:center; }
  .clue{ padding:1.15rem; }
  .guess{ flex-direction:column; align-items:stretch; }
  .give-up{ width:100%; }
  .result-actions{ justify-content:center; width:100%; }
  .result-actions .btn{ flex:1 1 auto; }
  .try-chips li{ max-width:100%; }
  .try-chips li > span{ white-space:normal; overflow:visible; text-overflow:clip; overflow-wrap:anywhere; }
  .try-chips li .tag{ white-space:nowrap; }
}
</style>
