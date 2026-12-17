<script setup>
import { ref, computed, onMounted, nextTick } from 'vue';
import { useCatalogStore } from '../stores/catalog.js';

/**
 * Guess box shared by the item and ability modes.
 *
 * These modes answer with a catalogue entry rather than a hero, so the store
 * and the suggestion lookup differ; everything else matches HeroInput.
 */
const emit = defineEmits(['submit']);

const props = defineProps({
  /** 'item' | 'ability' — picks the lookup and the placeholder. */
  kind: { type: String, required: true },
  disabled: { type: Boolean, default: false },
});

const catalog = useCatalogStore();
const query = ref('');
const focused = ref(false);
const cursor = ref(0);
const input = ref(null);

// Same reason as HeroInput: PlayView mounts this fresh on every round, so the
// caret belongs in the box without a click.
onMounted(() =>
  nextTick(() => {
    input.value?.focus();
    // Set the flag directly: a focus event that fires before Vue attaches its
    // listener would otherwise leave the suggestion list closed.
    focused.value = true;
  })
);

const resolved = computed(() => {
  if (!query.value.trim()) return null;
  return props.kind === 'item'
    ? catalog.findItem(query.value)
    : catalog.findAbility(query.value);
});

const suggestions = computed(() => {
  if (!focused.value) return [];
  if (resolved.value) return [];
  const q = query.value.trim();
  if (!q) return [];
  return props.kind === 'item' ? catalog.suggestItems(q) : catalog.suggestAbilities(q);
});

const showList = computed(() => focused.value && suggestions.value.length > 0);

function submit() {
  const text = query.value.trim();
  if (!text) return;
  emit('submit', text);
  query.value = '';
}

function choose(entry) {
  emit('submit', entry);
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

function label(entry) {
  return props.kind === 'item' ? entry.name : entry.label;
}

function thumb(entry) {
  return props.kind === 'item' ? entry.image : entry.image ?? entry.heroImage;
}
</script>

<template>
  <div class="guess-box">
    <form @submit.prevent="onEnter">
      <input
        ref="input"
        v-model="query"
        type="text"
        class="input"
        :placeholder="kind === 'item' ? 'Введи название предмета' : 'Введи название способности'"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        :disabled="disabled"
        :aria-label="kind === 'item' ? 'Название предмета' : 'Название способности'"
        @focus="focused = true"
        @blur="setTimeout(() => (focused = false), 140)"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.escape="focused = false"
      />
      <button class="btn btn-primary" type="submit" :disabled="!query.trim() || disabled">
        Угадать
      </button>
    </form>

    <ul v-if="showList" class="suggestions panel">
      <li v-for="(entry, i) in suggestions" :key="entry.id ?? entry.internal">
        <button type="button" :class="{ active: i === cursor }" @mousedown.prevent="choose(entry)">
          <img v-if="thumb(entry)" :src="thumb(entry)" alt="" loading="lazy" />
          <span class="label">{{ label(entry) }}</span>
          <span v-if="kind === 'item'" class="price">{{ entry.cost }} зол.</span>
        </button>
      </li>
    </ul>
    <p v-else-if="focused && query.trim() && !resolved" class="dim no-match">
      Ничего не найдено
    </p>
  </div>
</template>

<style scoped>
.label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.price {
  font-size: 0.92rem;
  color: var(--text-faint);
  font-variant-numeric: tabular-nums;
}
</style>
