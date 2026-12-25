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
    // Time limits are only against a hang: many tests build whole cars and crews, and take many times longer while
    // the machine is busy.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
