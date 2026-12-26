/*
 * The pictures of the trophies on the screens. They are made when they are first to be seen, after the screen itself has
 * been painted; the small ones are then kept, a large one only as long as it is shown.
 */
import { CHAMPIONSHIPS } from '../career/career.ts';
import type { Metal } from '../career/career.ts';

export type Look = Metal | 'outline';
/** Draws trophies as pictures `size` pixels wide and high, and gives their addresses. */
export type TrophyPictures = (looks: readonly Look[], size: number) => string[];

/** Of the small pictures (px): for 52 px on a screen of three pixels to one. */
const SMALL = 156;
const LARGE = 960;

const LOOKS: readonly Look[] = ['outline', ...CHAMPIONSHIPS.map((c) => c.trophy)];

export function createTrophies(draw: TrophyPictures | undefined, afterPaint: (run: () => void) => void) {
  const small = new Map<Look, string>();
  /** What each image is to show; a picture that comes too late is not put in. */
  const wanted = new Map<HTMLImageElement, Look>();
  const make = (looks: readonly Look[], size: number): string[] => {
    try {
      return draw?.(looks, size) ?? [];
    } catch (error) {
      // A screen without its picture still says everything in words.
      console.error(error);
      return [];
    }
  };
  return {
    small(image: HTMLImageElement, look: Look): void {
      if (wanted.get(image) === look) return;
      wanted.set(image, look);
      const put = () => {
        const src = small.get(wanted.get(image)!);
        if (src) image.src = src;
      };
      if (small.size) return put();
      afterPaint(() => {
        if (!small.size) make(LOOKS, SMALL).forEach((src, i) => small.set(LOOKS[i]!, src));
        put();
      });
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
        const [src] = make([look], LARGE);
        if (src) image.src = src;
      });
    },
  };
}

export type Trophies = ReturnType<typeof createTrophies>;
