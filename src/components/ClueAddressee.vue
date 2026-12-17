<script setup>
import { computed } from 'vue';

/**
 * Addressee clue.
 *
 * The inverse of the quote mode: instead of "who says this", the board shows
 * lines *said at* the hidden hero and asks who the speaker was talking to. The
 * speaker is named — that is the joint the puzzle hinges on, since knowing who
 * snarls "Хладнокровная гадина" is what points at the ice mage.
 *
 * Lines that named their own target were filtered out before the round began,
 * so none of them is a giveaway. Each miss uncovers one more voice.
 */
const props = defineProps({
  lines: { type: Array, default: () => [] },
  revealed: { type: Number, default: 1 },
  max: { type: Number, default: 4 },
  solved: { type: Boolean, default: false },
});

const hidden = computed(() => Math.max(0, props.max - props.lines.length));
</script>

<template>
  <div class="addressee">
    <p class="dim intro">Реплики, сказанные загаданному герою прямо в лицо.</p>

    <p v-if="!lines.length" class="dim">Для этого героя реплик в базе нет.</p>

    <blockquote v-for="(line, i) in lines" :key="i" class="line">
      <img
        v-if="line.speaker?.icon"
        class="speaker-icon"
        :src="line.speaker.icon"
        :alt="line.speaker.name"
        loading="lazy"
      />
      <div class="body">
        <p class="text">{{ line.text }}</p>
        <cite>
          <span v-if="line.speaker" class="who">{{ line.speaker.name }}</span>
          <span v-if="line.section" class="section">{{ line.section }}</span>
        </cite>
      </div>
    </blockquote>

    <p v-if="revealed < max && !solved" class="dim more">
      Каждая неудачная попытка добавляет ещё одну реплику.
    </p>
    <p v-else-if="hidden > 0" class="dim more">Больше реплик в базе нет.</p>
  </div>
</template>

<style scoped>
.addressee {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.intro {
  margin: 0;
  font-size: 0.95rem;
}

.line {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin: 0;
  padding: 0.85rem 1.1rem;
  border-left: 3px solid var(--accent);
  background: var(--panel);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  animation: riseIn 0.35s ease backwards;
}

.speaker-icon {
  width: 52px;
  height: 52px;
  border-radius: 10px;
  object-fit: cover;
  flex-shrink: 0;
  border: 1px solid var(--border-strong);
  background: var(--panel-deep, #1b1310);
}

.body {
  flex: 1;
  min-width: 0;
}

.text {
  margin: 0;
  font-size: 1.1rem;
  font-style: italic;
  line-height: 1.45;
}

cite {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: baseline;
  margin-top: 0.35rem;
  font-style: normal;
}

.who {
  font-weight: 700;
  color: var(--ember);
}

.section {
  font-size: 0.82rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-faint);
}

.more {
  margin: 0;
  font-size: 0.93rem;
}
</style>
