/* The round's few things on screen, as plain DOM over the canvas: a hint, the gauge and the end card. */
import { CARD_GUARD } from '../round/round.ts';
import type { Round, RoundRecord } from '../round/round.ts';
import { gaugeOf } from './gauge.ts';

/** The ring's radius in its 64-unit box. */
const RADIUS = 27;
const LENGTH = 2 * Math.PI * RADIUS;

/** The end card's lines: share cleaned, share smeared, seconds over the stop. */
export function cardLines(record: Readonly<RoundRecord>): [label: string, value: string][] {
  const percent = (share: number) => `${Math.round(share * 100)}%`;
  return [
    ['Cleaned', percent(record.coverage)],
    ['Smeared', percent(1 - record.quality)],
    ['Overrun', record.overrun > 0 ? `+${record.overrun.toFixed(1)} s` : 'none'],
  ];
}

export function createRoundUi(overlay: HTMLElement, round: Round, onNext: () => void) {
  const element = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, parent: HTMLElement) => {
    const e = document.createElement(tag);
    e.className = className;
    parent.append(e);
    return e;
  };
  const hint = element('div', 'hint', overlay);
  const gauge = element('div', 'gauge', overlay);
  gauge.hidden = true;
  gauge.setAttribute('role', 'timer');
  gauge.setAttribute('aria-label', 'Time left in the stop');
  gauge.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="rail" cx="32" cy="32" r="${RADIUS}"/><circle class="left" cx="32" cy="32" r="${RADIUS}" stroke-dasharray="${LENGTH}" transform="rotate(-90 32 32)"/></svg><span></span>`;
  const ring = gauge.querySelector('.left') as SVGCircleElement;
  const count = gauge.querySelector('span') as HTMLSpanElement;

  const card = element('div', 'card', overlay);
  card.hidden = true;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Result of the stop');
  const list = element('dl', 'result', card);
  const next = element('button', 'next', card);
  next.type = 'button';
  next.textContent = 'Next stop';
  next.setAttribute('aria-disabled', 'true');
  // A finger or pen presses on its release, since no click comes while another finger is down (as for hop
  // off); keyboard and mouse click. The round refuses the input while the card is new, and a second time.
  next.addEventListener('click', onNext);
  next.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') return;
    const r = next.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) onNext();
  });

  // Over everything, but no tap ever meets it.
  const dark = element('div', 'dark', overlay);
  dark.setAttribute('aria-hidden', 'true');

  const shown = { hint: '', fill: -1, level: '', text: '', card: false, ready: false };
  return {
    /** Call once per frame; the DOM is only written when something changed. */
    update(): void {
      const moment = round.moment;
      const words = moment.phase === 'ready' ? 'Tap to start' : round.tooEarly ? 'Too early!' : round.canJump && !round.hasJumped ? 'Tap to jump on' : '';
      if (words !== shown.hint) {
        shown.hint = words;
        hint.textContent = words;
        hint.hidden = !words;
      }

      const g = gaugeOf(moment, round.overrun);
      if (!g !== gauge.hidden) gauge.hidden = !g;
      if (g) {
        if (g.fill !== shown.fill) {
          shown.fill = g.fill;
          ring.setAttribute('stroke-dashoffset', String(LENGTH * (1 - g.fill)));
        }
        if (g.level !== shown.level) {
          shown.level = g.level;
          gauge.dataset.level = g.level;
        }
        if (g.text !== shown.text) {
          shown.text = g.text;
          count.textContent = g.text;
        }
      }

      const record = moment.phase === 'over' ? round.record : null;
      if (!!record !== shown.card) {
        shown.card = !!record;
        card.hidden = !record;
        if (record) {
          list.replaceChildren();
          for (const [label, value] of cardLines(record)) {
            element('dt', '', list).textContent = label;
            element('dd', '', list).textContent = value;
          }
        }
      }
      // Greyed until it takes a press.
      const ready = !!record && moment.t >= CARD_GUARD;
      if (ready !== shown.ready) {
        shown.ready = ready;
        next.setAttribute('aria-disabled', String(!ready));
      }
    },
    /** The box is made ready for the next stop: a short dark moment, in which old wheels and dirt change. */
    cover(): void {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) dark.animate([{ opacity: 1 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], { duration: 240, easing: 'ease-out' });
    },
    dispose(): void {
      for (const e of [hint, gauge, card, dark]) e.remove();
    },
  };
}
