<script setup>
/**
 * Everything that moves behind the page.
 *
 * Three layers, each doing a different job:
 *
 *   - embers: small motes rising from the bottom edge, the visible "fire";
 *   - dust: big, heavily blurred specks drifting slowly, purely for depth;
 *   - glow: a faint flame along the bottom of the viewport that flickers.
 *
 * Rendered as plain divs rather than a canvas: a hundred elements cost nothing,
 * each carries its own timing in CSS custom properties, and the whole layer is
 * pointer-events: none so it can never intercept a click.
 *
 * Positions come from a seeded walk instead of Math.random() so a hot reload
 * doesn't rearrange the entire background while you're looking at it.
 */

const frac = (i, k) => {
  const s = Math.sin(i * k) * 43758.5453;
  return s - Math.floor(s);
};

const EMBERS = Array.from({ length: 70 }, (_, i) => {
  const a = frac(i + 1, 12.9898);
  const b = frac(i + 1, 78.233);
  const c = frac(i + 1, 39.425);
  return {
    id: i,
    left: (i / 70) * 100 + a * 2.4,
    size: 1.5 + b * 3.4,
    dur: 13 + c * 16,
    delay: -(a * 22),
    sway: -90 + b * 180,
    // Kept low: the brief asks for plenty of particles that stay dim.
    op: 0.12 + c * 0.3,
  };
});

const DUST = Array.from({ length: 30 }, (_, i) => {
  const a = frac(i + 1, 17.113);
  const b = frac(i + 1, 91.771);
  const c = frac(i + 1, 53.117);
  return {
    id: i,
    left: (i / 30) * 100 + a * 4,
    size: 14 + b * 34,
    dur: 40 + c * 45,
    delay: -(a * 60),
    sway: -160 + c * 320,
    op: 0.03 + b * 0.05,
  };
});
</script>

<template>
  <div class="layers" aria-hidden="true">
    <span
      v-for="e in DUST"
      :key="'d' + e.id"
      class="dust"
      :style="{
        left: e.left + '%',
        width: e.size + 'px',
        height: e.size + 'px',
        '--dur': e.dur + 's',
        '--delay': e.delay + 's',
        '--sway': e.sway + 'px',
        '--op': e.op,
      }"
    />

    <span
      v-for="e in EMBERS"
      :key="'e' + e.id"
      class="ember"
      :style="{
        left: e.left + '%',
        width: e.size + 'px',
        height: e.size + 'px',
        '--dur': e.dur + 's',
        '--delay': e.delay + 's',
        '--sway': e.sway + 'px',
        '--op': e.op,
      }"
    />

    <span class="floor-glow" />
    <span class="floor-flame" />
  </div>
</template>

<style scoped>
.layers {
  position: fixed;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  z-index: 0;
}

.dust {
  position: absolute;
  bottom: -10%;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 154, 31, 0.5), transparent 70%);
  filter: blur(6px);
  opacity: 0;
  animation: driftUp var(--dur, 40s) linear var(--delay, 0s) infinite;
}

/* Low warm band along the bottom: the source the embers rise out of. */
.floor-glow,
.floor-flame {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
}

.floor-glow {
  height: 34vh;
  background: linear-gradient(0deg, rgba(255, 60, 0, 0.16), transparent 72%);
  animation: breathe 7s ease-in-out infinite;
}

.floor-flame {
  height: 16vh;
  background: linear-gradient(0deg, rgba(255, 140, 30, 0.13), transparent 75%);
  animation: flicker 3.1s ease-in-out infinite;
}

@keyframes breathe {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

@keyframes flicker {
  0%,
  100% {
    opacity: 0.5;
    transform: scaleY(0.94);
    transform-origin: bottom;
  }
  30% {
    opacity: 0.95;
    transform: scaleY(1.05);
    transform-origin: bottom;
  }
  60% {
    opacity: 0.65;
    transform: scaleY(0.98);
    transform-origin: bottom;
  }
}

@keyframes driftUp {
  0% {
    opacity: 0;
    transform: translate3d(0, 0, 0);
  }
  14% {
    opacity: var(--op, 0.05);
  }
  76% {
    opacity: calc(var(--op, 0.05) * 0.8);
  }
  100% {
    opacity: 0;
    transform: translate3d(var(--sway, 60px), -120vh, 0);
  }
}
</style>
