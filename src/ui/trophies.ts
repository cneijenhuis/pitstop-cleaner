/*
 * The pictures of the trophies on the screens. The small ones are files (`tools/draw-trophies.mjs` makes them), so that
 * the career comes up at once. The large one is drawn when it is first to be seen, after the screen itself has been
 * painted, and kept only as long as it is shown.
 */
import type { Metal } from '../career/career.ts';
import bronze2 from './trophies/bronze-2x.webp?url';
import bronze3 from './trophies/bronze-3x.webp?url';
import gold2 from './trophies/gold-2x.webp?url';
import gold3 from './trophies/gold-3x.webp?url';
import outline2 from './trophies/outline-2x.webp?url';
import outline3 from './trophies/outline-3x.webp?url';
import silver2 from './trophies/silver-2x.webp?url';
import silver3 from './trophies/silver-3x.webp?url';

export type Look = Metal | 'outline';
/** Draws trophies as pictures `size` pixels wide and high, and gives their addresses. */
export type TrophyPictures = (looks: readonly Look[], size: number) => string[];

/** For screens of two and of three pixels to one. */
const SMALL: Readonly<Record<Look, readonly [string, string]>> = {
  outline: [outline2, outline3],
  bronze: [bronze2, bronze3],
  silver: [silver2, silver3],
  gold: [gold2, gold3],
};
const LARGE = 960;

export function createTrophies(draw: TrophyPictures | undefined, afterPaint: (run: () => void) => void) {
  /** What an image is to show; a picture that comes too late is not put in. */
  const wanted = new Map<HTMLImageElement, Look>();
  return {
    small(image: HTMLImageElement, look: Look): void {
      if (wanted.get(image) === look) return;
      wanted.set(image, look);
      const [two, three] = SMALL[look];
      image.srcset = `${two} 2x, ${three} 3x`;
      image.src = two;
    },
    large(image: HTMLImageElement, look: Look | null): void {
      if (wanted.get(image) === (look ?? undefined)) return;
      if (!look) {
        wanted.delete(image);
        image.removeAttribute('src');
        return;
      }
      wanted.set(image, look);
      afterPaint(() => {
        if (wanted.get(image) !== look) return;
        try {
          const [src] = draw?.([look], LARGE) ?? [];
          if (src) image.src = src;
        } catch (error) {
          // A screen without its picture still says everything in words.
          console.error(error);
        }
      });
    },
  };
}

export type Trophies = ReturnType<typeof createTrophies>;
