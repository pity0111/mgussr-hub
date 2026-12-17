<script setup>
import { ref, computed, onMounted, watch } from 'vue';

/**
 * Pixel clue.
 *
 * The portrait crushed down to a handful of colour blocks and then blown back
 * up with nearest-neighbour scaling, so the first look is a mosaic of six by
 * six. The grid gets finer with every miss until the full picture lands.
 *
 * Drawing it needs a canvas: CSS `image-rendering: pixelated` only controls how
 * a bitmap is *upscaled*, and the source CDN image is far larger than the grid
 * we want. Downscaling to a tiny offscreen canvas and then scaling that back up
 * is what actually produces the blocks.
 */
const props = defineProps({
  image: { type: String, default: null },
  revealed: { type: Number, default: 1 },
  solved: { type: Boolean, default: false },
});

/** Grid size per tier; 0 means the untouched portrait. */
const GRIDS = [6, 9, 14, 24, 0];

const canvas = ref(null);
const grid = computed(() => GRIDS[Math.min(props.revealed, GRIDS.length) - 1]);
const full = computed(() => props.solved || grid.value === 0);

let bitmap = null;

function draw() {
  if (full.value || !canvas.value || !bitmap) return;
  const size = grid.value;
  const c = canvas.value;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const display = c.clientWidth || 280;
  c.width = display * dpr;
  c.height = display * dpr;

  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = true;
  octx.drawImage(bitmap, 0, 0, size, size);

  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.drawImage(off, 0, 0, size, size, 0, 0, c.width, c.height);
}

function load() {
  if (!props.image) {
    bitmap = null;
    return;
  }
  const im = new Image();
  im.onload = () => {
    bitmap = im;
    draw();
  };
  im.onerror = () => {
    bitmap = null;
  };
  im.src = props.image;
}

onMounted(load);
watch(() => props.image, load);
watch([grid, full], draw);
</script>

<template>
  <div class="pixel">
    <div class="frame">
      <img v-if="full && image" :src="image" alt="" aria-hidden="true" class="full" />
      <canvas v-else-if="image" ref="canvas" class="blocks" aria-hidden="true" />
      <span v-else class="dim">Нет портрета</span>
    </div>
    <p v-if="!solved" class="dim hint">
      Сколько точек нужно, чтобы узнать героя? Каждая попытка добавляет деталей.
    </p>
  </div>
</template>

<style scoped>
.pixel {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.9rem;
}

.frame {
  width: 280px;
  max-width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius);
  border: 1px solid var(--border-strong);
  background: #0d0908;
  overflow: hidden;
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 40px rgba(0, 0, 0, 0.7);
}

.frame img,
.frame canvas {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  image-rendering: pixelated;
}

.hint {
  margin: 0;
  font-size: 0.93rem;
  text-align: center;
}
</style>
