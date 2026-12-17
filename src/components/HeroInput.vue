<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue';
import { useHeroStore } from '../stores/heroes.js';

/** Guess box with hero autocomplete. */
const emit = defineEmits(['submit']);

const heroStore = useHeroStore();
const query = ref('');
const focused = ref(false);
const cursor = ref(0);
const input = ref(null);

/**
 * Take the caret as soon as the box appears.
 *
 * PlayView renders the box only while the round is live, so it is a fresh
 * element on every round — including after "Ещё раунд" or an Enter — and the
 * player would otherwise have to click before typing.
 */
function focusInput() {
  nextTick(() => {
    input.value?.focus();
    // Set the flag directly rather than relying on the DOM focus event: the
    // browser can already have handed focus to this element by the time Vue
    // attaches its listener, and a missed event would leave the suggestion list
    // closed on an otherwise focused, empty box.
    focused.value = true;
  });
}

onMounted(focusInput);

const suggestions = computed(() => {
  if (!focused.value) return [];
  if (heroStore.find(query.value)) return [];
  return heroStore.suggest(query.value);
});

const showList = computed(() => focused.value && suggestions.value.length > 0);

function submit() {
  const text = query.value.trim();
  if (!text) return;
  emit('submit', text);
  query.value = '';
}

function choose(hero) {
  emit('submit', hero);
  query.value = '';
}

function move(delta) {
  const list = suggestions.value;
  if (!list.length) return;
  cursor.value = (cursor.value + delta + list.length) % list.length;
}

function onEnter() {
  const list = suggestions.value;
  if (showList.value && list[cursor.value]) choose(list[cursor.value]);
  else submit();
}

// Keep the highlighted row in sync with what's being typed.
watch(query, () => {
  cursor.value = 0;
});
</script>

<template>
  <div class="guess-box">
    <form @submit.prevent="onEnter">
      <input
        ref="input"
        v-model="query"
        type="text"
        class="input"
        placeholder="Введи имя героя"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-label="Имя героя"
        @focus="focused = true"
        @blur="setTimeout(() => (focused = false), 140)"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.escape="focused = false"
      />
      <button class="btn btn-primary" type="submit" :disabled="!query.trim()">Угадать</button>
    </form>

    <ul v-if="showList" class="suggestions panel">
      <li v-for="(hero, i) in suggestions" :key="hero.internal">
        <button
          type="button"
          :class="{ active: i === cursor }"
          @mousedown.prevent="choose(hero)"
        >
          <img :src="hero.icon" alt="" loading="lazy" />
          <span>{{ hero.name }}</span>
        </button>
      </li>
    </ul>
    <p v-else-if="focused && query.trim() && !heroStore.find(query)" class="dim no-match">
      Нет героя с таким именем
    </p>
  </div>
</template>

