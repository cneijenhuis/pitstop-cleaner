import { defineConfig } from 'vitest/config';
import { swPlugin } from './build/sw-plugin.ts';

export default defineConfig({
  base: './',
  plugins: [swPlugin()],
  // The game, and a page to listen to its sounds one by one.
  build: { rollupOptions: { input: ['index.html', 'sounds.html'] } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
