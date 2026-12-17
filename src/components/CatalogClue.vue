<script setup>
import { computed } from 'vue';
import { VERDICT } from '../lib/compare.js';

const props = defineProps({
  rows: { type: Array, default: () => [] },
  solved: { type: Boolean, default: false },
  labels: { type: Object, default: null },
});

/** Row order and reveal schedule, per mode. */
const SCHEMES = {
  item: [
    { key: 'cost', label: 'Цена', at: 1 },
    { key: 'category', label: 'Категория', at: 1 },
    { key: 'stats', label: 'Характеристики', at: 2 },
    { key: 'hasActive', label: 'Активная', at: 2 },
  ],
  ability: [
    { key: 'damage', label: 'Урон', at: 1 },
    { key: 'cooldown', label: 'Перезарядка', at: 1 },
    { key: 'manaCost', label: 'Мана', at: 2 },
    { key: 'duration', label: 'Длительность', at: 3 },
    { key: 'castRange', label: 'Дальность', at: 3 },
    { key: 'isUltimate', label: 'Ульта', at: 4 },
    { key: 'isPassive', label: 'Пассивная', at: 4 },
    { key: 'upgradedByScepter', label: 'Аганим', at: 5 },
  ],
};

const scheme = computed(() => (props.labels?.kind === 'item' ? SCHEMES.item : SCHEMES.ability));
const revealed = computed(() => props.labels?.revealed ?? 1);

const arrow = (verdict) => {
  if (verdict === VERDICT.HIGHER) return '↑';
  if (verdict === VERDICT.LOWER) return '↓';
  if (verdict === VERDICT.CLOSE) return '≈';
  if (verdict === VERDICT.EXACT) return '=';
  return '';
};

function fmt(value, key, row) {
  if (row.format) return row.format(value);
  if (typeof value === 'boolean') return value ? 'да' : 'нет';
  return value ?? '—';
}

const columns = computed(() =>
  props.rows.map((r) => {
    const byKey = new Map(r.rows.map((x) => [x.key, x]));
    return {
      entity: r.entity,
      get(key) {
        const row = byKey.get(key);
        if (!row) return null;
        return {
          text: fmt(row.guess, key, row),
          verdict: row.verdict,
          arrow: arrow(row.verdict),
        };
      },
    };
  })
);

const visible = (def) => def.at <= revealed.value;

const columnTitle = (entity) => entity.name ?? entity.label ?? '';
</script>

<template>
  <div class="cmp">
    <table class="table">
      <thead>
        <tr>
          <th class="corner">Свойство</th>
          <th v-for="c in columns" :key="c.entity.id ?? c.entity.internal" class="col">
            {{ columnTitle(c.entity) }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="def in scheme" :key="def.key">
          <th class="row-label">{{ def.label }}</th>
          <template v-for="c in columns" :key="c.entity.id + def.key">
            <td v-if="visible(def) && c.get(def.key)" :class="'v-' + c.get(def.key).verdict">
              <span class="val">{{ c.get(def.key).text }}</span>
              <span class="arrow">{{ c.get(def.key).arrow }}</span>
            </td>
            <td v-else class="locked">·</td>
          </template>
        </tr>
      </tbody>
    </table>

    <p v-if="!rows.length" class="dim hint">Сделай первую попытку — сравнение появится здесь.</p>
    <p v-else class="dim hint">
      ↑ больше, чем у ответа · ↓ меньше · ≈ почти так же · = совпало
    </p>
  </div>
</template>

<style scoped>
.cmp {
  overflow-x: auto;
}

.table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0 2px;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;
}

.table th,
.table td {
  padding: 0.45rem 0.6rem;
  text-align: left;
  background: var(--panel);
  white-space: nowrap;
}

.table thead th {
  background: transparent;
  font-size: 0.9rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-faint);
  font-weight: 600;
}

.row-label {
  background: transparent !important;
  color: var(--text-dim);
  font-weight: 500;
  position: sticky;
  left: 0;
  z-index: 1;
}

.corner {
  background: transparent !important;
  position: sticky;
  left: 0;
  z-index: 2;
}

.col {
  min-width: 5.5rem;
}

.val {
  margin-right: 0.35rem;
}

.arrow {
  font-weight: 700;
}

.v-exact {
  background: var(--good-dim);
  color: var(--good);
}

.v-close {
  background: var(--close-dim);
  color: var(--close);
}

.v-higher,
.v-lower {
  background: var(--bad-dim);
  color: var(--bad);
}

.v-none,
.locked {
  color: var(--text-faint);
  text-align: center;
}

.hint {
  margin: 0.6rem 0 0;
  font-size: 0.93rem;
}
</style>