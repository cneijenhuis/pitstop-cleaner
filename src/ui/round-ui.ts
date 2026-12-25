/* The round's things on screen, as plain DOM over the canvas: a hint while playing and the results screen
 * after it. Nothing tells the time or the state of the glass during a stop: the crew does, as in a real one. */
import { GLASS_UV_SIZE } from '../scene/windscreen.ts';
import type { SightZone } from '../dirt/sight-zone.ts';
import { CARD_GUARD } from '../round/round.ts';
import type { Round, RoundRecord } from '../round/round.ts';
import { radioLine } from '../score/radio.ts';
import { score } from '../score/score.ts';
import { button, element, onPress } from './press.ts';
import type { Score } from '../score/score.ts';
import { PICTURE_H, PICTURE_W, glassPixels } from './glass-picture.ts';
import type { PictureCells } from './glass-picture.ts';

export interface Results {
  /** The windscreen as it was made and as it is now. */
  before: PictureCells;
  after: PictureCells;
  zone: Pick<SightZone, 'u' | 'v' | 'radiusU' | 'radiusV' | 'outline'>;
  /** The next stop with a new windscreen. */
  next(): void;
  /** The same stop again. */
  same(): void;
  menu(): void;
  /** The replay: watched without the results, whether it is, and back to them. */
  watch?(): void;
  watching?(): boolean;
  back?(): void;
  /** In a race: which stop was just done, and whether it was the last. Null otherwise. */
  race?(): { title: string; last: boolean } | null;
  /** Takes the points of a finished stop; true if they are a new best. */
  best(points: number): boolean;
}

const lost = (points: number) => (points < 0 ? `−${-points}` : '0');

/** The three parts: what happened, and what it gave or took. */
export function resultParts(record: Readonly<RoundRecord>, { clean, smears, overrun }: Score): [label: string, what: string, points: string][] {
  // All of it only where it gives all the points: never "100%" beside less.
  const cleaned = clean === 100 ? 100 : Math.min(99, Math.floor(record.coverage * 100 + 1e-6));
  const smeared = Math.round((1 - record.quality) * 100);
  return [
    ['Cleaned', `${cleaned}%`, String(clean)],
    ['Smeared', smeared === 0 && smears < 0 ? '<1%' : `${smeared}%`, lost(smears)],
    // Rounded up, as the points are: a second that has begun shows.
    ['Overrun', overrun < 0 ? `${(Math.ceil(record.overrun * 10 - 1e-4) / 10).toFixed(1)} s` : 'none', lost(overrun)],
  ];
}

/** The two sight zones over the picture: the direct one stronger, each named with what it counts. */
function drawZones(context: CanvasRenderingContext2D, { u, v, radiusU, radiusV, outline }: Results['zone']): void {
  const x = u * PICTURE_W;
  const y = (1 - v) * PICTURE_H;
  const rx = (radiusU / (GLASS_UV_SIZE.u * 1000)) * PICTURE_W;
  const ry = (radiusV / (GLASS_UV_SIZE.v * 1000)) * PICTURE_H;
  context.strokeStyle = 'rgba(255, 255, 255, 0.65)';
  context.lineWidth = 2;
  context.setLineDash([8, 7]);
  context.beginPath();
  for (const [pu, pv] of outline) context.lineTo(pu * PICTURE_W, (1 - pv) * PICTURE_H);
  context.closePath();
  context.stroke();
  context.setLineDash([]);
  context.strokeStyle = '#fff';
  context.lineWidth = 3;
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  context.stroke();

  // Pale, so that a speck under the words can still be seen.
  context.font = '500 17px system-ui, -apple-system, sans-serif';
  context.textAlign = 'center';
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(0, 0, 0, 0.35)';
  context.fillStyle = 'rgba(255, 255, 255, 0.75)';
  const label = (text: string, at: number, down: number) => {
    context.strokeText(text, at, down);
    context.fillText(text, at, down);
  };
  // Inside their zones: the roof and the base of the glass leave no room outside.
  label('straight ahead ×3', x, y + 0.6 * ry);
  const left = Math.min(...outline.map((p) => p[0])) * PICTURE_W;
  label('corners ×2', (left + x - rx) / 2, y);
}

export function createRoundUi(overlay: HTMLElement, round: Round, results: Results) {
  const hint = element('div', 'hint', overlay);
  // Without words there is no empty pill.
  hint.hidden = true;
  const screen = element('div', 'results', overlay);
  screen.hidden = true;
  const panel = element('div', 'panel', screen);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Result of the stop');

  const head = element('div', 'head', panel);
  const total = element('div', 'total', head);
  const fresh = element('div', 'fresh', head, 'New best');
  fresh.hidden = true;
  const stop = element('div', 'stop', head);
  stop.hidden = true;
  const radio = element('p', 'radio', panel);
  const figure = element('div', 'picture', panel);
  const canvas = element('canvas', 'glass', figure);
  canvas.width = PICTURE_W;
  canvas.height = PICTURE_H;
  canvas.setAttribute('role', 'img');
  const views = element('div', 'views', figure);
  const list = element('dl', 'parts', panel);
  const actions = element('div', 'actions', panel);
  // The round refuses both while the screen is new, and a second press.
  const same = button('same', actions, 'Same again', () => results.same());
  const next = button('next', actions, 'Next stop', () => results.next());
  // Last here, first on the screen.
  const menu = button('menu-button', actions, 'Menu', () => results.menu());
  const watch = button('watch', actions, 'Watch replay', () => results.watch?.());
  watch.hidden = !results.watch;
  const all = [same, next, menu, watch];
  for (const b of all) b.setAttribute('aria-disabled', 'true');

  let view: 'before' | 'after' = 'after';
  function draw(): void {
    canvas.setAttribute('aria-label', `The windscreen ${view} the stop, with the driver's two sight zones`);
    const context = canvas.getContext('2d');
    if (!context) return;
    // As high as the glass of the class there is.
    if (canvas.height !== PICTURE_H) canvas.height = PICTURE_H;
    context.putImageData(new ImageData(glassPixels(results[view]), PICTURE_W, PICTURE_H), 0, 0);
    drawZones(context, results.zone);
  }
  function show(which: 'before' | 'after'): void {
    view = which;
    before.setAttribute('aria-pressed', String(which === 'before'));
    after.setAttribute('aria-pressed', String(which === 'after'));
    draw();
  }
  // A finger's release and the click after it come here twice: drawn only on a change.
  const choose = (which: 'before' | 'after') => () => {
    if (view !== which) show(which);
  };
  const before = button('view', views, 'Before', choose('before'));
  const after = button('view', views, 'After', choose('after'));

  function open(record: Readonly<RoundRecord>): void {
    // A stop of a race cannot be done again, and after the last one comes the race's result.
    const race = results.race?.() ?? null;
    stop.hidden = !race;
    stop.textContent = race?.title ?? '';
    same.hidden = !!race;
    next.textContent = race?.last ? 'Result of the race' : 'Next stop';
    const points = score(record);
    total.textContent = String(points.total);
    fresh.hidden = !results.best(points.total);
    radio.textContent = `“${radioLine(record, points, round.settings.seed)}”`;
    list.replaceChildren();
    for (const [label, what, value] of resultParts(record, points)) {
      element('dt', '', list, label);
      element('dd', 'what', list, what);
      element('dd', 'points', list, value);
    }
    show('after');
  }

  // The replay in full view: a tap anywhere, the button in it or Escape bring the results back.
  const watching = element('div', 'watching', overlay);
  watching.hidden = true;
  element('div', 'label', watching, 'Replay');
  const toResults = element('button', 'results-back', watching, 'Results');
  toResults.type = 'button';
  onPress(watching, () => results.back?.());
  const escape = (e: KeyboardEvent) => {
    if (e.code === 'Escape' && !e.repeat) results.back?.();
  };
  if (results.watch) window.addEventListener('keydown', escape);

  // Under the results: the short dark moment at the replay's first cut.
  const blink = element('div', 'dark under', overlay);
  blink.setAttribute('aria-hidden', 'true');

  // Over everything, but no tap ever meets it.
  const dark = element('div', 'dark', overlay);
  dark.setAttribute('aria-hidden', 'true');

  const fade = (over: HTMLElement, ms: number) => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) over.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' });
  };
  const shown = { hint: '', results: false, watching: false, ready: false };
  return {
    /** Call once per frame; the DOM is only written when something changed. */
    update(): void {
      const moment = round.moment;
      const words = round.tooEarly ? 'Too early!' : round.canJump && !round.hasJumped ? 'Tap to jump on' : '';
      if (words !== shown.hint) {
        shown.hint = words;
        hint.textContent = words;
        hint.hidden = !words;
      }

      const record = moment.phase === 'over' ? round.record : null;
      if (!!record !== shown.results) {
        shown.results = !!record;
        screen.hidden = !record;
        if (record) {
          open(record);
          next.focus?.({ preventScroll: true });
        }
      }
      const full = !!record && (results.watching?.() ?? false);
      if (full !== shown.watching) {
        shown.watching = full;
        watching.hidden = !full;
        screen.hidden = !record || full;
        // For keys: the way back, and afterwards the way on.
        if (record) (full ? toResults : next).focus?.({ preventScroll: true });
      }
      // Greyed until they take a press.
      const ready = !!record && moment.t >= CARD_GUARD;
      if (ready !== shown.ready) {
        shown.ready = ready;
        for (const b of all) b.setAttribute('aria-disabled', String(!ready));
      }
    },
    /** The box is made ready for the next stop: a short dark moment, in which old wheels and dirt change. */
    cover(): void {
      fade(dark, 240);
    },
    /** A shorter one, under the results. */
    flash(): void {
      fade(shown.watching ? dark : blink, 150);
    },
    dispose(): void {
      window.removeEventListener('keydown', escape);
      for (const e of [blink, hint, screen, watching, dark]) e.remove();
    },
  };
}
