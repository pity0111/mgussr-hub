<script setup>
import StatIcon from './StatIcon.vue';

/**
 * Deduced answer profile: one plate per property the player has pinned down.
 * Each plate reads label on top, the deduced value on the left and the
 * property's glyph on the right. Some properties carry no separate value — the
 * glyph itself is the answer (hero attribute, attack type), so it fills the
 * plate on its own.
 *
 * Shared by the hero-stats and ability-numbers modes; the only per-mode knobs
 * are which keys render icon-only or drop to body size, and the empty hint.
 */
const props = defineProps({
  profile: { type: Array, default: () => [] },
  iconOnlyKeys: { type: Array, default: () => ['primaryAttribute', 'attackType'] },
  wideKeys: { type: Array, default: () => ['roles'] },
  emptyHint: { type: String, default: 'Сделай первую попытку — здесь появятся выведенные характеристики.' },
});

// A known property whose icon *is* the value needs no text.
const iconOnly = (p) => p.state === 'exact' && props.iconOnlyKeys.includes(p.key);

// Text-only facts (ruled-out values, shared roles) can't take the display size.
const wide = (p) => props.wideKeys.includes(p.key) || p.state === 'known' || p.state === 'eliminated';
</script>

<template>
  <div class="profile-wrap">
    <div v-if="profile.length" class="profile">
      <div
        v-for="p in profile"
        :key="p.key"
        class="p-card"
        :class="['p-' + p.state, { 'p-icononly': iconOnly(p), 'p-wide': wide(p) }]"
      >
        <span class="p-label">{{ p.label }}</span>
        <div class="p-body">
          <span v-if="!iconOnly(p)" class="p-value">{{ p.text }}</span>
          <StatIcon class="p-glyph" :name="p.icon" :size="iconOnly(p) ? 56 : 38" />
        </div>
      </div>
    </div>
    <p v-else class="dim hint">
      {{ emptyHint }}
    </p>
    <p v-if="profile.length" class="dim legend">
      значение — угадано точно · <span class="lg-range">&gt; / &lt; / ~</span> — примерный
      ориентир · <span class="lg-elim">не …</span> — исключено
    </p>
  </div>
</template>

<style scoped>
.profile {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 0.65rem;
}

.p-card {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  min-height: 116px;
  padding: 0.7rem 0.9rem 0.85rem;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.035);
  border: 1px solid transparent;
  transition: transform 0.18s ease, box-shadow 0.25s ease, border-color 0.25s ease;
}

.p-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.38);
}

.p-label {
  color: var(--text-dim);
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.p-body {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  min-width: 0;
}

.p-value {
  min-width: 0;
  font-size: clamp(1.45rem, 2.1vw, 1.9rem);
  font-weight: 800;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  overflow-wrap: break-word;
}

/* Long text facts (roles, ruled-out lists) drop to body size. */
.p-wide .p-value {
  font-size: 1rem;
  font-weight: 600;
}

.p-glyph {
  opacity: 1;
  color: var(--ember);
}

.p-icononly .p-body {
  justify-content: center;
}

/* Colour by how firm the deduction is. */
.p-exact {
  background: var(--good-dim);
  border-color: rgba(255, 190, 61, 0.4);
}

.p-exact .p-value {
  color: var(--good);
}

.p-range,
.p-bound,
.p-approx {
  background: var(--close-dim);
  border-color: rgba(255, 140, 66, 0.35);
}

.p-range .p-value,
.p-bound .p-value,
.p-approx .p-value {
  color: var(--close);
}

.p-known {
  background: var(--accent-dim);
  border-color: var(--border-strong);
}

.p-known .p-value {
  color: var(--ember);
}

.p-eliminated {
  background: rgba(255, 77, 94, 0.1);
}

.p-eliminated .p-value {
  color: var(--bad);
  opacity: 0.9;
}

.hint {
  margin: 0.5rem 0 0;
  font-size: 0.94rem;
}

.legend {
  margin: 0.7rem 0 0;
  font-size: 0.86rem;
}

.lg-range {
  color: var(--close);
}

.lg-elim {
  color: var(--bad);
}
</style>
