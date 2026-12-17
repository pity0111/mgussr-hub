<script setup>
/**
 * Ambient background layer. Theme-aware:
 * - dota: embers + warm glow (fire)
 * - minecraft: green spores/fireflies + soft green glow (nature)
 * - hub: neutral dust + soft grey sheen
 */
const props = defineProps({
  theme: { type: String, default: 'hub' },
});

const frac = (i, k) => {
  const s = Math.sin(i * k) * 43758.5453;
  return s - Math.floor(s);
};

const EMBERS = Array.from({ length: 70 }, (_, i) => {
  const a = frac(i + 1, 12.9898);
  const b = frac(i + 1, 78.233);
  const c = frac(i + 1, 39.425);
  return { id: i, left: 3 + (i / 70) * 94 + a * 1.5, size: 1.5 + b * 3.4, dur: 13 + c * 16, delay: -(a * 22), sway: -90 + b * 180, op: 0.12 + c * 0.3 };
});

const DUST = Array.from({ length: 30 }, (_, i) => {
  const a = frac(i + 1, 17.113);
  const b = frac(i + 1, 91.771);
  const c = frac(i + 1, 53.117);
  return { id: i, left: 3 + (i / 30) * 94 + a * 2, size: 14 + b * 34, dur: 40 + c * 45, delay: -(a * 60), sway: -160 + c * 320, op: 0.03 + b * 0.05 };
});
</script>

<template>
  <div class="layers" :class="'theme-' + theme" aria-hidden="true">
    <span
      v-for="e in DUST"
      :key="'d' + e.id"
      class="dust"
      :style="{ left: e.left + '%', width: e.size + 'px', height: e.size + 'px', '--dur': e.dur + 's', '--delay': e.delay + 's', '--sway': e.sway + 'px', '--op': e.op }"
    />

    <span
      v-for="e in EMBERS"
      :key="'e' + e.id"
      class="ember"
      :style="{ left: e.left + '%', width: e.size + 'px', height: e.size + 'px', '--dur': e.dur + 's', '--delay': e.delay + 's', '--sway': e.sway + 'px', '--op': e.op }"
    />

    <span class="floor-glow" />
    <span class="floor-flame" />
  </div>
</template>

<style scoped>
.layers {
  position: fixed;
  inset: 0;
  overflow: clip;
  contain: layout paint style;
  pointer-events: none;
  z-index: 0;
  --particle-a: rgba(255, 154, 31, 0.5);
  --particle-b: #ffd88a;
  --particle-c: #ff6a1f;
  --glow-color: rgba(255, 60, 0, 0.16);
  --flame-color: rgba(255, 140, 30, 0.13);
}

.theme-hub {
  --particle-a: rgba(200, 210, 225, 0.28);
  --particle-b: #eef2f7;
  --particle-c: #aeb8c7;
  --glow-color: rgba(180, 190, 205, 0.08);
  --flame-color: rgba(210, 220, 235, 0.06);
}
.theme-minecraft {
  --particle-a: rgba(120, 220, 120, 0.45);
  --particle-b: #d7ff9a;
  --particle-c: #58c44a;
  --glow-color: rgba(70, 160, 70, 0.16);
  --flame-color: rgba(140, 220, 110, 0.10);
}

.dust {
  position: absolute;
  bottom: -10%;
  border-radius: 50%;
  background: radial-gradient(circle, var(--particle-a), transparent 70%);
  filter: blur(6px);
  opacity: 0;
  animation: driftUp var(--dur, 40s) linear var(--delay, 0s) infinite;
}

.ember {
  position: absolute;
  bottom: -12px;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--particle-b) 0%, var(--particle-c) 55%, transparent 72%);
  box-shadow: 0 0 8px color-mix(in srgb, var(--particle-c) 85%, transparent);
  opacity: 0;
  pointer-events: none;
  animation: rise var(--dur, 14s) linear var(--delay, 0s) infinite;
}

@keyframes rise {
  0% { opacity: 0; transform: translate3d(0, 0, 0) scale(0.7); }
  12% { opacity: var(--op, 0.7); }
  70% { opacity: calc(var(--op, 0.7) * 0.85); }
  100% { opacity: 0; transform: translate3d(clamp(-12vw, var(--sway, 40px), 12vw), -108vh, 0) scale(1.25); }
}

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
  background: linear-gradient(0deg, var(--glow-color), transparent 72%);
  animation: breathe 7s ease-in-out infinite;
}
.floor-flame {
  height: 16vh;
  background: linear-gradient(0deg, var(--flame-color), transparent 75%);
  animation: flicker 3.1s ease-in-out infinite;
}

@keyframes breathe { 0%,100% { opacity: 0.55; } 50% { opacity: 1; } }
@keyframes flicker {
  0%,100% { opacity: 0.5; transform: scaleY(0.94); transform-origin: bottom; }
  30% { opacity: 0.95; transform: scaleY(1.05); transform-origin: bottom; }
  60% { opacity: 0.65; transform: scaleY(0.98); transform-origin: bottom; }
}
@keyframes driftUp {
  0% { opacity: 0; transform: translate3d(0, 0, 0); }
  14% { opacity: var(--op, 0.05); }
  76% { opacity: calc(var(--op, 0.05) * 0.8); }
  100% { opacity: 0; transform: translate3d(clamp(-12vw, var(--sway, 60px), 12vw), -120vh, 0); }
}

/* Phones get a much lighter scene: fewer animated layers, no breathing/flicker
 * on the floor glow, and horizontal drift capped by clamp() above. */
@media (max-width: 640px) {
  .dust:nth-child(n + 13),
  .ember:nth-child(n + 46) { display: none; }
  .dust { filter: blur(4px); }
  .floor-glow { height: 22vh; animation: none; opacity: 0.7; }
  .floor-flame { height: 10vh; animation: none; opacity: 0.6; }
}
</style>
