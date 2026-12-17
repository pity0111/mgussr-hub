import { defineStore } from 'pinia';
import mcData from '../data/minecraft/items.js';
import { loadList, save, wipe } from '../lib/storage.js';

export const MC_MODES = {
  item: { id: 'item', path: '/play/item', title: 'Предмет по иконке', blurb: 'Угадай предмет Minecraft по его текстуре.', unit: 'попытка' },
  'item-facts': { id: 'item-facts', path: '/play/item-facts', title: 'Предмет по фактам', blurb: 'Факты открываются по одному — угадай предмет.', unit: 'попытка' },
  mob: { id: 'mob', path: '/play/mob', title: 'Моб по фактам', blurb: 'Угадай моба по подсказкам о его свойствах.', unit: 'попытка' },
  craft: { id: 'craft', path: '/play/craft', title: 'Крафт по ингредиентам', blurb: 'Ингредиенты открываются по одному — угадай, что крафтится.', unit: 'попытка' },
  block: { id: 'block', path: '/play/block', title: 'Блок по фактам', blurb: 'Угадай блок по его свойствам.', unit: 'попытка' },
  version: { id: 'version', path: '/play/version', title: 'Когда добавили?', blurb: 'Угадай версию (major.minor), в которой появился контент.', unit: 'попытка' },
};
export const MC_MODE_LIST = Object.values(MC_MODES);
const MAX = 6;

function norm(s) {
  return String(s || '').toLowerCase().trim().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s._-]/gi, '').replace(/\s+/g, ' ');
}

function normVersion(s) {
  const m = String(s || '').trim().match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return norm(s);
  // accept major.minor (ignore patch) per user request
  return `${m[1]}.${m[2]}`;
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
    poolCrafts: () => mcData.recipes.filter((r) => r.icon && (r.ingredients || []).length),
    poolBlocks: () => mcData.blocks,
    poolItemFacts: () => mcData.items.filter((i) => (i.facts || []).length >= 3),
    poolVersions: () => mcData.versions || [],
    pool(s) {
      if (s.mode === 'mob') return this.poolMobs;
      if (s.mode === 'craft') return this.poolCrafts;
      if (s.mode === 'block') return this.poolBlocks;
      if (s.mode === 'item-facts') return this.poolItemFacts;
      if (s.mode === 'version') return this.poolVersions;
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
    craftFacts(s) {
      if (s.mode !== 'craft' || !s.answer) return [];
      return (s.answer.ingredients || []).slice(0, s.revealed);
    },
    itemFacts(s) {
      if (s.mode !== 'item-facts' || !s.answer) return [];
      return (s.answer.facts || []).slice(0, s.revealed);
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
      const raw = typeof value === 'object' && value ? (value.name ?? value.answer ?? value.id ?? value) : value;
      const q = norm(raw);
      if (!q) return null;

      if (this.mode === 'version') {
        const vq = normVersion(raw);
        if (/^\d+\.\d+$/.test(vq)) {
          return { id: `ver:${vq}`, name: vq, answer: vq, isVersionInput: true };
        }
        // allow picking a named entry suggestion (maps to its version)
        const byName = this.pool.find((e) => [e.name, e.id, ...(e.aliases || []), e.prompt || ''].some((n) => norm(n) === q));
        if (byName) return { id: `ver:${normVersion(byName.answer)}`, name: normVersion(byName.answer), answer: byName.answer, isVersionInput: true };
        return null;
      }

      return this.pool.find((e) => [e.name, e.id, ...(e.aliases || [])].some((n) => norm(n) === q))
        || this.pool.find((e) => [e.name, e.id, ...(e.aliases || [])].some((n) => norm(n).includes(q) || q.includes(norm(n))))
        || null;
    },
    suggest(query, limit = 8) {
      const q = norm(query);
      if (!q) return [];
      if (this.mode === 'version') {
        // Version mode: accept typed version; suggest known version labels/names only when text matches.
        const vq = normVersion(query);
        const seen = new Set();
        const out = [];
        // suggest exact typed version as a virtual pick if it looks like a version
        if (/^\d+\.\d+(?:\.\d+)?$/.test(String(query).trim())) {
          out.push({ id: `ver:${vq}`, name: vq, answer: vq, isVersionInput: true });
          seen.add(vq);
        }
        for (const e of this.pool) {
          const hay = [e.name, e.prompt, ...(e.aliases || [])];
          const score = hay.reduce((best, n) => {
            const nn = norm(n); if (!nn) return best;
            if (nn === q) return Math.max(best, 1000);
            if (nn.startsWith(q)) return Math.max(best, 500);
            if (nn.includes(q)) return Math.max(best, 200);
            return best;
          }, -1);
          if (score < 0) continue;
          const key = normVersion(e.answer);
          if (seen.has(`name:${e.id}`)) continue;
          seen.add(`name:${e.id}`);
          out.push({ ...e, _score: score });
        }
        return out
          .sort((a, b) => (b._score || 0) - (a._score || 0) || String(a.name || a.answer).localeCompare(String(b.name || b.answer)))
          .slice(0, limit);
      }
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
      const raw = typeof input === 'object' && input ? input : { name: input };
      let entity = this.resolve(raw);
      if (!entity && this.mode === 'version') {
        const vq = normVersion(raw.name ?? raw.answer ?? raw);
        if (/^\d+\.\d+$/.test(vq)) {
          // wrong version attempt; keep as a synthetic guess entity for feedback
          entity = { id: `ver:${vq}`, name: vq, answer: vq };
        }
      }
      if (!entity) return { correct: false, duplicate: false, entity: null };
      const guessId = entity.id || norm(entity.name);
      if (this.guesses.some((g) => g.id === guessId)) return { correct: false, duplicate: true, entity };

      let correct = false;
      if (this.mode === 'version') {
        const accepted = this.answer.accepted && this.answer.accepted.length ? this.answer.accepted : [this.answer.answer];
        const vq = normVersion(entity.answer ?? entity.name);
        correct = accepted.some((a) => normVersion(a) === vq);
      } else {
        correct = entity.id === this.answer.id;
      }

      this.guesses.push({ id: guessId, name: entity.name || entity.answer, icon: entity.icon || null, correct });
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

