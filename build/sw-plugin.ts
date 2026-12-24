/* After a production build: writes `sw.js`, which keeps exactly the built files. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { buildServiceWorker, CACHE_PREFIX } from '../src/pwa/sw-source.ts';

export const SW_FILE = 'sw.js';

/** Every file under `dir` but the worker itself, sorted. */
export function listFiles(dir: string, under = ''): string[] {
  return readdirSync(join(dir, under), { withFileTypes: true })
    .flatMap((entry) => {
      const path = under ? `${under}/${entry.name}` : entry.name;
      return entry.isDirectory() ? listFiles(dir, path) : path === SW_FILE ? [] : [path];
    })
    .sort();
}

export function writeServiceWorker(dir: string): void {
  const files = listFiles(dir);
  // Over the contents too: index.html, the manifest and the icons keep their names.
  const hash = createHash('sha256');
  const listed = files.map((path) => {
    const bytes = readFileSync(join(dir, path));
    hash.update(path).update(bytes);
    return { path, integrity: `sha256-${createHash('sha256').update(bytes).digest('base64')}` };
  });
  writeFileSync(join(dir, SW_FILE), buildServiceWorker({ cacheName: CACHE_PREFIX + hash.digest('hex').slice(0, 12), files: listed }));
}

export function swPlugin(): Plugin {
  let out = '';
  return {
    name: 'pitstop-sw',
    apply: 'build',
    configResolved(config) {
      out = resolve(config.root, config.build.outDir);
    },
    closeBundle: {
      order: 'post',
      handler() {
        if (out && existsSync(out)) writeServiceWorker(out);
      },
    },
  };
}
