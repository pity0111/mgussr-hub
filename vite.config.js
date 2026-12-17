import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  // For GitHub Pages project site set BASE_PATH=/<repo>/
  // For local dev/custom domain keep '/'.
  base: process.env.BASE_PATH || '/',
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        // The hero table is ~590 KB of JSON that never changes between deploys,
        // so it gets its own long-cached chunk instead of bloating the app code.
        manualChunks(id) {
          if (id.includes('/src/data/')) return 'hero-data';
          if (id.includes('node_modules')) return 'vendor';
          return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
});
