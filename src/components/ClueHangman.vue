<script setup>
import { computed } from 'vue';

/**
 * Hangman clue.
 *
 * The clue is one of the hero's own voice lines, in Russian — the same kind of
 * hint the "quote" mode deals, but here it is the spelling that is asked for.
 * Letters that land reveal their blanks, letters that miss cost one of the eight
 * lives. The keyboard is the guess box; there is no text field.
 */
const props = defineProps({
  hero: { type: Object, default: null },
  /** The hero's own line shown as the clue. */
  quote: { type: Object, default: null },
  /** Letters already called this round. */
  guessed: { type: Array, default: () => [] },
  /** Letters that were not in the name. */
  wrong: { type: Array, default: () => [] },
  solved: { type: Boolean, default: false },
  won: { type: Boolean, default: false },
});

const emit = defineEmits(['letter']);

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

const name = computed(() => (props.hero?.name ?? '').toUpperCase());
const guessedSet = computed(() => new Set(props.guessed));
const wrongSet = computed(() => new Set(props.wrong));

const cells = computed(() =>
  name.value.split('').map((c, i) => {
    const isLetter = /[A-Z]/.test(c);
    const hit = isLetter && guessedSet.value.has(c);
    // A letter is only "missed" once the round is lost: then the blanks of the
    // letters never called are filled in so the answer is readable.
    const revealed = !isLetter || hit || (props.solved && !props.won);
    return { key: `${i}-${c}`, char: isLetter ? (revealed ? c : '') : c, isLetter, hit };
  })
);

function state(letter) {
  if (guessedSet.value.has(letter)) return wrongSet.value.has(letter) ? 'wrong' : 'hit';
  return '';
}

function pick(letter) {
  if (props.solved || guessedSet.value.has(letter)) return;
  emit('letter', letter);
}
</script>

<template>
  <div class="hangman">
    <div class="subject">
      <span class="quote-mark" aria-hidden="true">“</span>
      <blockquote v-if="quote?.text" class="quote">{{ quote.text }}</blockquote>
      <p v-else class="dim quote">Реплики нет — угадай по буквам.</p>
    </div>

    <div class="wrong-row">
      <span class="dim sub">Промахи:</span>
      <span class="wrong-list">
        <span v-if="!wrong.length" class="dim">пока нет</span>
        <span v-for="l in wrong" v-else :key="l" class="miss">{{ l }}</span>
      </span>
    </div>

    <div class="word" aria-label="Имя героя">
      <span
        v-for="cell in cells"
        :key="cell.key"
        class="cell"
        :class="{ blank: cell.isLetter, hit: cell.hit, gap: !cell.isLetter }"
        >{{ cell.char }}</span
      >
    </div>

    <div class="keyboard">
      <button
        v-for="letter in LETTERS"
        :key="letter"
        type="button"
        class="key"
        :class="state(letter)"
        :disabled="solved || guessed.includes(letter)"
        @click="pick(letter)"
      >
        {{ letter }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.hangman {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
}

.subject {
  position: relative;
  max-width: 560px;
  padding: 1rem 1.4rem 1rem 2.2rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: rgba(255, 255, 255, 0.035);
}

.quote-mark {
  position: absolute;
  top: -0.2rem;
  left: 0.5rem;
  font-size: 3rem;
  line-height: 1;
  color: var(--accent);
  opacity: 0.55;
}

.quote {
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.4;
  font-style: italic;
}

.wrong-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.sub {
  font-size: 0.9rem;
}

.wrong-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  font-size: 0.9rem;
  max-width: 320px;
}

.miss {
  display: inline-grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 6px;
  font-weight: 700;
  color: var(--bad);
  border: 1px solid rgba(255, 77, 94, 0.5);
  background: rgba(255, 77, 94, 0.12);
}

.word {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.3rem;
  font-size: 1.9rem;
  font-weight: 800;
  letter-spacing: 0.02em;
}

.cell {
  display: inline-grid;
  place-items: center;
  min-width: 1.4rem;
  height: 2.4rem;
  line-height: 1;
}

.cell.blank {
  border-bottom: 3px solid var(--border-strong);
}

.cell.hit {
  border-bottom-color: var(--accent);
  color: var(--accent-hot);
}

.cell.gap {
  min-width: 0.8rem;
  opacity: 0.75;
}

.keyboard {
  display: grid;
  grid-template-columns: repeat(9, 1fr);
  gap: 0.35rem;
  width: 100%;
  max-width: 520px;
}

.key {
  padding: 0.5rem 0;
  border-radius: 8px;
  border: 1px solid var(--border-strong);
  background: rgba(0, 0, 0, 0.3);
  color: inherit;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.12s ease;
}

.key:not(:disabled):hover {
  border-color: var(--accent);
  background: rgba(255, 90, 0, 0.14);
  transform: translateY(-2px);
}

.key.hit {
  border-color: rgba(255, 190, 61, 0.6);
  color: var(--good);
}

.key.wrong {
  border-color: rgba(255, 77, 94, 0.5);
  color: var(--bad);
  opacity: 0.7;
}

.key:disabled {
  cursor: default;
  opacity: 0.55;
}
</style>
