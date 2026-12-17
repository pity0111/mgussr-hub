import { createRouter, createWebHistory } from 'vue-router';
import HubView from '../views/HubView.vue';
import MenuView from '../views/MenuView.vue';
import PlayView from '../views/PlayView.vue';
import StatsView from '../views/StatsView.vue';
import McMenuView from '../views/minecraft/McMenuView.vue';
import McPlayView from '../views/minecraft/McPlayView.vue';
import McTriviaView from '../views/minecraft/McTriviaView.vue';
import { TRIVIA } from '../data/minecraft/trivia.js';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'hub', component: HubView },

    // Dota
    { path: '/dota', name: 'dota-menu', component: MenuView },
    {
      path:
        '/dota/play/:mode(ability|stats|quote|loadingscreen|item|ability-numbers|build|addressee|intruder|silhouette|pixel|anatomy|hangman|dispatcher|odd-hero|race|item-text)',
      name: 'dota-play',
      component: PlayView,
    },
    { path: '/dota/stats', name: 'dota-stats', component: StatsView },

    // Minecraft
    { path: '/minecraft', name: 'mc-menu', component: McMenuView },
    { path: '/minecraft/play/:mode(item|item-facts|mob|craft|block|version)', name: 'mc-play', component: McPlayView },
    { path: `/minecraft/trivia/:mode(${Object.keys(TRIVIA).join('|')})`, name: 'mc-trivia', component: McTriviaView },

    // Legacy Dota links
    {
      path: '/play/:mode(.*)',
      redirect: (to) => `/dota/play/${to.params.mode}`,
    },
    { path: '/stats', redirect: '/dota/stats' },

    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

export default router;
