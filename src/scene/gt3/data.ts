/*
 * The packed mesh of the GT3, kept in memory once it is there: a car is built at once, while the menu is dark. It is a
 * file of its own, so that nobody waits for it at the start: it is fetched when the game already runs, or when the
 * class is chosen before that (see `CarClass.load`). The service worker keeps it for playing without a connection, as it does every built file.
 */
import file from './body.bin?url';
import { unpack } from './pack.ts';
import type { Pack } from './pack.ts';

let pack: Pack | null = null;
let coming: Promise<void> | null = null;

/** For tests, which read the file themselves, too. */
export function keepGt3(bytes: ArrayBuffer): void {
  pack = unpack(bytes);
}

/** Null when it is there. */
export function loadGt3(): Promise<void> | null {
  if (pack) return null;
  coming ??= fetch(file)
    .then((answer) => {
      if (!answer.ok) throw new Error(`the car's body: ${answer.status}`);
      return answer.arrayBuffer();
    })
    .then(keepGt3)
    .catch((error) => {
      // Asked for again next time.
      coming = null;
      throw error;
    });
  return coming;
}

export function gt3Pack(): Pack {
  if (!pack) throw new Error("the GT3's body is not loaded yet");
  return pack;
}
