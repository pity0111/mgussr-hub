<script setup>
/**
 * Race clue.
 *
 * The hero is named and pictured; the question is purely whether you know the
 * lore taxonomy. Only three attempts are allowed — there are four options, so
 * the round is a knowledge, not a process-of-elimination, test.
 */
const props = defineProps({
  hero: { type: Object, default: null },
  options: { type: Array, default: () => [] },
  solved: { type: Boolean, default: false },
  /** Race ids already clicked, so a wrong pick can be marked. */
  tried: { type: Array, default: () => [] },
  answerId: { type: String, default: null },
});

const emit = defineEmits(['guess']);

function state(option) {
  if (props.solved) {
    if (option.id === props.answerId) return 'right';
    if (props.tried.includes(option.id)) return 'wrong';
    return 'dimmed';
  }
  return props.tried.includes(option.id) ? 'wrong' : '';
}

function pick(option) {
  if (props.solved || props.tried.includes(option.id)) return;
  emit('guess', option);
}
</script>

<template>
  <div class="race">
    <div class="subject">
      <img v-if="hero?.icon || hero?.image" :src="hero.icon ?? hero.image" :alt="hero.name" loading="lazy" />
      <div class="subject-body">
        <span class="dim sub">К какой расе принадлежит герой?</span>
        <span class="who">{{ hero?.name }}</span>
      </div>
    </div>

    <div class="options">
      <button
        v-for="option in options"
        :key="option.id"
        type="button"
        class="race-opt"
        :class="state(option)"
        :disabled="solved"
        @click="pick(option)"
      >
        {{ option.label }}
        <span v-if="solved && option.id === answerId" class="badge">верно</span>
        <span v-else-if="solved && tried.includes(option.id)" class="badge">мимо</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.race {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.1rem;
}

.subject {
  display: flex;
  align-items: center;
  gap: 0.9rem;
}

.subject img {
  width: 78px;
  height: 78px;
  border-radius: 12px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
  background: var(--panel-deep, #1b1310);
}

.subject-body {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.sub {
  font-size: 0.9rem;
}

.who {
  font-size: 1.25rem;
  font-weight: 800;
}

.options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.5rem;
  width: 100%;
  max-width: 480px;
}

.race-opt {
  padding: 0.6rem 0.9rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: rgba(0, 0, 0, 0.3);
  color: inherit;
  font: inherit;
  font-size: 1rem;
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease, transform 0.12s ease;
}

.race-opt:not(:disabled):hover {
  border-color: var(--accent);
  background: rgba(255, 90, 0, 0.14);
  transform: translateY(-2px);
}

.race-opt.right {
  border-color: var(--good);
  background: rgba(255, 190, 61, 0.12);
  box-shadow: 0 0 18px rgba(255, 190, 61, 0.3);
}

.race-opt.wrong {
  border-color: rgba(255, 77, 94, 0.5);
  color: var(--bad);
}

.race-opt.dimmed {
  opacity: 0.55;
}

.race-opt:disabled {
  cursor: default;
}

.badge {
  font-size: 0.76rem;
  margin-left: 0.35rem;
  padding: 0.08rem 0.45rem;
  border-radius: 999px;
  border: 1px solid var(--border);
}
</style>