/* No player meets the name of a real track, race, team or sponsor: the built game is searched for them. */
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import page from '../../index.html?raw';
import manifest from '../../public/manifest.webmanifest?raw';

const REAL =
  /le ?mans|lemans|francorchamps|spa-|n(ü|ue|u)rburg|nordschleife|daytona|l[ou]sail|mulsanne|arnage|raidillon|eau rouge|\b(dunlop|michelin|rolex|porsche|ferrari|toyota|qatar airways|dhl)\b/i;
/** As a word, and written as a name: inside other words it is harmless. */
const SPA = /\bSpa\b/;

describe('the names a player can meet', () => {
  it('are none of a real track, in the built texts, the page and the description', async () => {
    const result = (await build({ logLevel: 'silent', build: { write: false } })) as unknown as { output: { fileName: string; code?: string; source?: unknown }[] };
    const texts = result.output.map((o) => [o.fileName, o.code ?? (typeof o.source === 'string' ? o.source : '')] as const);
    expect(texts.some(([, text]) => text.includes('Spank-Old-Champs'))).toBe(true);
    for (const [file, text] of [...texts, ['index.html', page], ['manifest.webmanifest', manifest]] as const) {
      expect([file, text.match(REAL)?.[0], text.match(SPA)?.[0]]).toEqual([file, undefined, undefined]);
    }
  }, 60_000);
});
