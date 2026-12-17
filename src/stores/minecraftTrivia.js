import { defineStore } from 'pinia';
import { TRIVIA, TRIVIA_MODES } from '../data/minecraft/trivia.js';
import { load, save } from '../lib/storage.js';

const ROUND_SIZE = 8;

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function loadBest() {
  const value = load('mc-trivia-best', {});
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export const useMinecraftTriviaStore = defineStore('minecraft-trivia', {
  state: () => ({
    mode: 'fall',
    queue: [],
    index: 0,
    current: null,
    picked: null,
    score: 0,
    status: 'idle',
    round: 0,
    recentByMode: {},
    best: loadBest(),
  }),
  getters: {
    modeDef: (s) => TRIVIA_MODES[s.mode] ?? TRIVIA_MODES.fall,
    roundSize: () => ROUND_SIZE,
    questionNumber: (s) => Math.min(s.index + 1, s.queue.length),
    isAnswered: (s) => s.status === 'answered',
    isDone: (s) => s.status === 'done',
    isCorrect: (s) => Boolean(s.current) && s.picked === s.current.answer,
    bestScore: (s) => s.best[s.mode] || 0,
  },
  actions: {
    start(modeId) {
      this.mode = TRIVIA_MODES[modeId] ? modeId : 'fall';
      const pool = TRIVIA[this.mode] || [];
      const recent = this.recentByMode[this.mode] || [];
      const fresh = pool.filter((item) => !recent.includes(item.id));
      const source = fresh.length >= ROUND_SIZE ? fresh : pool;
      const chosen = shuffled(source).slice(0, ROUND_SIZE);
      if (chosen.length < ROUND_SIZE) {
        chosen.push(...shuffled(pool).slice(0, ROUND_SIZE - chosen.length));
      }

      this.queue = chosen.map((item) => ({ ...item, choices: shuffled(item.options) }));
      this.recentByMode = {
        ...this.recentByMode,
        [this.mode]: [...chosen.map((item) => item.id), ...recent].slice(0, 20),
      };
      this.index = 0;
      this.current = this.queue[0] || null;
      this.picked = null;
      this.score = 0;
      this.status = this.current ? 'idle' : 'done';
      this.round += 1;
    },
    answer(option) {
      if (this.status !== 'idle' || !this.current) return;
      this.picked = option;
      if (option === this.current.answer) this.score += 1;
      this.status = 'answered';
    },
    next() {
      if (this.status !== 'answered') return;
      if (this.index + 1 >= this.queue.length) {
        this.status = 'done';
        this.current = null;
        if (this.score > (this.best[this.mode] || 0)) {
          this.best = { ...this.best, [this.mode]: this.score };
          save('mc-trivia-best', this.best);
        }
        return;
      }
      this.index += 1;
      this.current = this.queue[this.index];
      this.picked = null;
      this.status = 'idle';
    },
    resetBest() {
      this.best = {};
      save('mc-trivia-best', {});
    },
  },
});
