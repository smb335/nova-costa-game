import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // гра працює і в підпапці
  build: {
    chunkSizeWarningLimit: 900, // Three.js великий сам по собі
  },
});
