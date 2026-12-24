/*
 * Which screen is up: menu, instructions, a round, its pause or its results. Pure; the round itself knows
 * nothing of it.
 */
export type Screen = 'menu' | 'howto' | 'playing' | 'paused' | 'results';
/** Where closing the instructions leads. */
export type After = 'play' | 'menu' | 'paused';

export interface Flow {
  screen: Screen;
  after: After;
  /** The instructions have been shown. */
  seen: boolean;
}

/**
 * `over`: the car has left. `again`: the results' buttons have started the next round. `hidden`: the page is
 * no longer seen. `back`: Escape or P.
 */
export type FlowEvent = 'play' | 'help' | 'close' | 'pause' | 'back' | 'hidden' | 'resume' | 'restart' | 'menu' | 'over' | 'again';

/** What the scene has to do: a new round, the same one from its start, or the empty box behind the menu. */
export type Effect = 'begin' | 'same' | 'idle' | null;

export const startFlow = (seen: boolean): Flow => ({ screen: 'menu', after: 'menu', seen });

/** Time and sound of the round stand still. */
export const frozen = ({ screen, after }: Flow): boolean => screen === 'paused' || (screen === 'howto' && after === 'paused');

/** The next screen. An event that means nothing on this one changes nothing and gives back the same object. */
export function advance(flow: Flow, event: FlowEvent): { flow: Flow; effect: Effect } {
  const to = (screen: Screen, effect: Effect = null, more: Partial<Flow> = {}) => ({ flow: { ...flow, ...more, screen }, effect });
  const { screen } = flow;
  switch (event) {
    case 'play':
      if (screen !== 'menu') break;
      return flow.seen ? to('playing', 'begin') : to('howto', null, { after: 'play', seen: true });
    case 'help':
      if (screen !== 'menu' && screen !== 'paused') break;
      return to('howto', null, { after: screen, seen: true });
    case 'close':
      if (screen !== 'howto') break;
      return flow.after === 'play' ? to('playing', 'begin') : to(flow.after);
    case 'pause':
    case 'hidden':
      if (screen !== 'playing') break;
      return to('paused');
    case 'back':
      if (screen === 'playing') return to('paused');
      if (screen === 'paused') return to('playing');
      if (screen === 'howto') return to(flow.after === 'paused' ? 'paused' : 'menu');
      break;
    case 'resume':
      if (screen !== 'paused') break;
      return to('playing');
    case 'restart':
      if (screen !== 'paused') break;
      return to('playing', 'same');
    case 'menu':
      if (screen !== 'paused' && screen !== 'results') break;
      return to('menu', 'idle');
    case 'over':
      if (screen !== 'playing') break;
      return to('results');
    case 'again':
      if (screen !== 'results') break;
      return to('playing');
  }
  return { flow, effect: null };
}
