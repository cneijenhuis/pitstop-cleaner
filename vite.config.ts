import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  // The game, and a page to listen to its sounds one by one.
  build: { rollupOptions: { input: ['index.html', 'sounds.html'] } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
