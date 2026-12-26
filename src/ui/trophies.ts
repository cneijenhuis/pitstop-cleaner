/*
 * The pictures of the trophies on the screens: files that `tools/draw-trophies.mjs` makes, so that no screen waits for them
 * and the game draws nothing twice.
 */
import type { Metal } from '../career/career.ts';
import bronze2 from './trophies/bronze-2x.webp?url';
import bronze3 from './trophies/bronze-3x.webp?url';
import bronzeLarge from './trophies/bronze-large.webp?url';
import gold2 from './trophies/gold-2x.webp?url';
import gold3 from './trophies/gold-3x.webp?url';
import goldLarge from './trophies/gold-large.webp?url';
import outline2 from './trophies/outline-2x.webp?url';
import outline3 from './trophies/outline-3x.webp?url';
import silver2 from './trophies/silver-2x.webp?url';
import silver3 from './trophies/silver-3x.webp?url';
import silverLarge from './trophies/silver-large.webp?url';

export type Look = Metal | 'outline';

/** For screens of two and of three pixels to one. */
const SMALL: Readonly<Record<Look, readonly [string, string]>> = {
  outline: [outline2, outline3],
  bronze: [bronze2, bronze3],
  silver: [silver2, silver3],
  gold: [gold2, gold3],
};
const LARGE: Readonly<Record<Metal, string>> = { bronze: bronzeLarge, silver: silverLarge, gold: goldLarge };

export function createTrophies() {
  return {
    small(image: HTMLImageElement, look: Look): void {
      const [two, three] = SMALL[look];
      const both = `${two} 2x, ${three} 3x`;
      if (image.srcset === both) return;
      image.srcset = both;
      image.src = two;
    },
    /** Null: it is no longer seen, and lets go of its memory. */
    large(image: HTMLImageElement, metal: Metal | null): void {
      if (metal) image.src = LARGE[metal];
      else image.removeAttribute('src');
    },
    /** Loads a large one that will be wanted soon. */
    prepare(metal: Metal): void {
      const image = document.createElement('img');
      image.src = LARGE[metal];
    },
  };
}

export type Trophies = ReturnType<typeof createTrophies>;
