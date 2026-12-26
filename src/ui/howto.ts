/* The instructions: five steps with a small picture each, and what the career is. One tap closes them. */
import { element, onPress } from './press.ts';

const svg = (paths: string) =>
  `<svg viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

/** A car's nose with an arrow onto it; a pump bottle; a clock of drops; a cloth; a foot down beside the car. */
export const PICTURES = [
  svg('<path d="M3 26h26M6 26c0-5 4-8 10-8s10 3 10 8"/><path d="M16 3v11M11 10l5 5 5-5"/>'),
  svg('<path d="M10 14h10v14H10zM12 14V9h6v5M12 9V5h10v4M22 5l2 3"/><path d="M26 11l3-1M26 15l3 1M26 7l3-3"/>'),
  svg('<path d="M10 4c4 6 6 9 6 12a6 6 0 0 1-12 0c0-3 2-6 6-12z"/><path d="M24 14c2.500 4 4 6 4 8a4 4 0 0 1-8 0c0-2 1.500-4 4-8z"/>'),
  svg('<path d="M7 9l18 3-3 15-18-3z"/><path d="M11 6l17 3-2 10"/>'),
  svg('<path d="M4 28h24M16 5v17M10 16l6 6 6-6"/>'),
];

export const STEPS = {
  touch: [
    'When the car has stopped, tap to jump on.',
    'Tap the glass to spray: the bottle is ready. Every tap is one pump.',
    'Let it soak a moment. Bugs take longest.',
    'Tap the cloth and wipe with your finger.',
    'Tap “Hop off” before the crew is done.',
  ],
  mouse: [
    'When the car has stopped, click or press Space to jump on.',
    'Right-click or press Space to pump. Every press is one squirt.',
    'Let it soak a moment. Bugs take longest.',
    'Hold the left button and wipe.',
    'Press E or “Hop off” before the crew is done.',
  ],
} as const;

export const CAREER = 'Career: a trophy for each class, from GT3 to Hypercar. Reach the points asked for in its three races. Too few? Drive that race again.';

export type Input = keyof typeof STEPS;

export function createHowto(overlay: HTMLElement, input: Input, close: () => void) {
  const screen = element('div', 'screen shade howto', overlay);
  screen.hidden = true;
  const panel = element('div', 'panel', screen);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'How to play');
  element('h2', '', panel, 'How to play');
  const list = element('ol', '', panel);
  STEPS[input].forEach((words, i) => {
    const item = element('li', '', list);
    element('span', 'icon', item).innerHTML = PICTURES[i]!;
    element('span', '', item, words);
  });
  element('p', 'aside', panel, CAREER);
  // Looks like the way on; the whole screen is one.
  const go = element('button', 'primary', panel, 'Got it');
  go.type = 'button';
  onPress(screen, close);

  return {
    focus(): void {
      go.focus({ preventScroll: true });
    },
    show(open: boolean): void {
      screen.hidden = !open;
    },
  };
}
