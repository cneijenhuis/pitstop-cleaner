/* The small button that pauses a round, and the pause screen. */
import { button, element } from './press.ts';

export interface PauseActions {
  pause(): void;
  resume(): void;
  restart(): void;
  menu(): void;
  sound(): void;
  help(): void;
}

export function createPause(overlay: HTMLElement, actions: PauseActions) {
  const corner = button('pause-button', overlay, '', () => actions.pause());
  corner.setAttribute('aria-label', 'Pause');
  corner.hidden = true;
  // A mouse click must not leave the focus here: Space sprays.
  corner.addEventListener('mousedown', (e) => e.preventDefault());

  const screen = element('div', 'screen shade', overlay);
  screen.hidden = true;
  const panel = element('div', 'panel', screen);
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Paused');
  element('h2', '', panel, 'Paused');
  const go = button('primary', panel, 'Go on', () => actions.resume());
  const restart = button('outline', panel, 'Start again', () => actions.restart());
  button('outline', panel, 'Menu', () => actions.menu());
  const row = element('div', 'row', panel);
  const sound = button('quiet', row, '', () => actions.sound());
  button('quiet', row, 'How to play', () => actions.help());

  return {
    focus(): void {
      go.focus({ preventScroll: true });
    },
    /** `open`: the pause screen; `able`: the corner button; `again`: the stop may be started again. */
    show(open: boolean, able: boolean, soundOn: boolean, again = true): void {
      restart.hidden = !again;
      screen.hidden = !open;
      corner.hidden = !able;
      sound.textContent = soundOn ? 'Sound on' : 'Sound off';
    },
  };
}
