import { defineStore } from 'pinia';
import mcData from '../data/minecraft/items.js';
import { loadList, save, wipe } from '../lib/storage.js';

export const MC_MODES = {
  item: { id: 'item', path: '/play/item', title: 'Предмет по иконке', blurb: 'Угадай предмет Minecraft по его текстуре.', unit: 'попытка' },
  mob: { id: 'mob', path: '/play/mob', title: 'Моб по фактам', blurb: 'Угадай моба по подсказкам о его свойствах.', unit: 'попытка' },
  craft: { id: 'craft', path: '/play/craft', title: 'Крафт', blurb: 'Угадай предмет по ингредиентам рецепта.', unit: 'попытка' },
  block: { id: 'block', path: '/play/block', title: 'Блок по фактам', blurb: 'Угадай блок по его свойствам.', unit: 'попытка' },
};
export const MC_MODE_LIST = Object.values(MC_MODES);
const MAX = 6;

function norm(s) {
  return String(s || '').toLowerCase().trim().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s_-]/gi, '').replace(/\s+/g, ' ');
}
function pick(arr, recent = []) {
  const banned = new Set(recent);
  const fresh = arr.filter((x) => !banned.has(x.id));
  const pool = fresh.length ? fresh : arr;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const useMinecraftStore = defineStore('minecraft', {
  state: () => ({
    mode: 'item',
    answer: null,
    guesses: [],
    revealed: 1,
    status: 'idle',
    round: 0,
    history: loadList('mc-history'),
    recentByMode: {},
  }),
  getters: {
    modeDef: (s) => MC_MODES[s.mode] ?? MC_MODES.item,
    isOver: (s) => s.status === 'won' || s.status === 'lost',
    attemptsLeft: (s) => Math.max(0, MAX - s.guesses.length),
    poolItems: () => mcData.items.filter((i) => i.icon),
    poolMobs: () => mcData.mobs,
    poolCrafts: () => mcData.recipes.filter((r) => r.icon),
    poolBlocks: () => mcData.blocks,
    pool(s) {
      if (s.mode === 'mob') return this.poolMobs;
      if (s.mode === 'craft') return this.poolCrafts;
      if (s.mode === 'block') return this.poolBlocks;
      return this.poolItems;
    },
    mobFacts(s) {
      if (s.mode !== 'mob' || !s.answer) return [];
      const a = s.answer;
      const facts = [
        { label: 'Тип', text: a.type },
        { label: 'Здоровье', text: `${a.hp} HP` },
        { label: 'Спавн', text: a.spawn },
        { label: 'Особенность', text: a.trait },
      ];
      return facts.slice(0, s.revealed);
    },
    blockFacts(s) {
      if (s.mode !== 'block' || !s.answer) return [];
      const a = s.answer;
      const facts = [
        { label: 'Категория', text: a.category },
        { label: 'Прочность', text: a.hardness },
        { label: 'Добыча', text: a.tool },
        { label: 'Особенность', text: a.trait },
      ];
      return facts.slice(0, s.revealed);
    },
  },
  actions: {
    start(modeId) {
      this.mode = MC_MODES[modeId] ? modeId : 'item';
      const pool = this.pool;
      const recent = this.recentByMode[this.mode] ?? [];
      this.answer = pool.length ? pick(pool, recent) : null;
      this.recentByMode = { ...this.recentByMode, [this.mode]: [this.answer?.id, ...recent].slice(0, 12) };
      this.guesses = [];
      this.revealed = 1;
      this.status = 'playing';
      this.round += 1;
    },
    resolve(value) {
      const q = norm(typeof value === 'object' && value ? value.name : value);
      if (!q) return null;
      return this.pool.find((e) => [e.name, e.id, ...(e.aliases || [])].some((n) => norm(n) === q))
        || this.pool.find((e) => [e.name, e.id, ...(e.aliases || [])].some((n) => norm(n).includes(q) || q.includes(norm(n))))
        || null;
    },
    suggest(query, limit = 8) {
      const q = norm(query);
      if (!q) return [];
      return this.pool
        .map((e) => ({ e, score: [e.name, e.id, ...(e.aliases || [])].reduce((best, n) => {
          const nn = norm(n); if (!nn) return best;
          if (nn === q) return Math.max(best, 1000);
          if (nn.startsWith(q)) return Math.max(best, 500 - (nn.length - q.length));
          if (nn.includes(q)) return Math.max(best, 200);
          return best;
        }, -1) }))
        .filter((r) => r.score >= 0)
        .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name))
        .slice(0, limit).map((r) => r.e);
    },
    guess(input) {
      if (this.status !== 'playing' || !this.answer) return { correct: false, duplicate: false, entity: null };
      const entity = this.resolve(input);
      if (!entity) return { correct: false, duplicate: false, entity: null };
      if (this.guesses.some((g) => g.id === entity.id)) return { correct: false, duplicate: true, entity };
      const correct = entity.id === this.answer.id;
      this.guesses.push({ id: entity.id, name: entity.name, icon: entity.icon || null, correct });
      if (correct) {
        this.status = 'won';
        this.revealed = 99;
        this.record(true);
      } else if (this.guesses.length >= MAX) {
        this.status = 'lost';
        this.revealed = 99;
        this.record(false);
      } else {
        this.revealed += 1;
      }
      return { correct, duplicate: false, entity };
    },
    giveUp() {
      if (this.status !== 'playing') return;
      this.status = 'lost';
      this.revealed = 99;
      this.record(false);
    },
    record(won) {
      this.history.unshift({ mode: this.mode, answer: this.answer?.name ?? '?', won, guesses: this.guesses.length, at: Date.now() });
      this.history = this.history.slice(0, 50);
      save('mc-history', this.history);
    },
    resetHistory() { this.history = []; wipe('mc-history'); },
  },
});

