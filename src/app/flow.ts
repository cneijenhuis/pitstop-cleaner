/*
 * Which screen is up: menu, instructions, a round, its pause or its results; in a race also the card before a
 * stop and the race's result. Pure; the round itself knows nothing of it.
 */
export type Screen = 'menu' | 'howto' | 'card' | 'playing' | 'paused' | 'results' | 'total';
/** A single stop, or a race. */
export type Mode = 'quick' | 'race';
/** Where closing the instructions leads. */
export type After = Mode | 'menu' | 'paused';

export interface Flow {
  screen: Screen;
  mode: Mode;
  after: After;
  /** The instructions have been shown. */
  seen: boolean;
}

/**
 * `quick` and `race`: the menu's two ways. `go`: the card has been seen. `next` and `total`: on from the results
 * in a race. `over`: the car has left. `again`: the results' buttons have started the next round. `hidden`: the
 * page is no longer seen. `back`: Escape or P.
 */
export type FlowEvent = 'quick' | 'race' | 'go' | 'next' | 'total' | 'help' | 'close' | 'pause' | 'back' | 'hidden' | 'resume' | 'restart' | 'menu' | 'over' | 'again';

/**
 * What the scene has to do: a new round, the same one from its start, make ready behind the card, send the car of
 * a race's stop, clear the box behind the race's result, or the empty box behind the menu.
 */
export type Effect = 'begin' | 'same' | 'card' | 'go' | 'clear' | 'idle' | null;

export const startFlow = (seen: boolean): Flow => ({ screen: 'menu', mode: 'quick', after: 'menu', seen });

/** Time and sound of the round stand still. */
export const frozen = ({ screen, after }: Flow): boolean => screen === 'paused' || (screen === 'howto' && after === 'paused');

/** The next screen. An event that means nothing on this one changes nothing and gives back the same object. */
export function advance(flow: Flow, event: FlowEvent): { flow: Flow; effect: Effect } {
  const to = (screen: Screen, effect: Effect = null, more: Partial<Flow> = {}) => ({ flow: { ...flow, ...more, screen }, effect });
  const start = (mode: Mode) => (mode === 'race' ? to('card', 'card', { mode }) : to('playing', 'begin', { mode }));
  const { screen, mode } = flow;
  const racing = mode === 'race';
  switch (event) {
    case 'quick':
    case 'race':
      // From the race's result only a new race starts.
      if (screen !== 'menu' && !(screen === 'total' && event === 'race')) break;
      return flow.seen ? start(event) : to('howto', null, { after: event, seen: true });
    case 'help':
      if (screen !== 'menu' && screen !== 'paused') break;
      return to('howto', null, { after: screen, seen: true });
    case 'close':
      if (screen !== 'howto') break;
      return flow.after === 'quick' || flow.after === 'race' ? start(flow.after) : to(flow.after);
    case 'go':
      if (screen !== 'card') break;
      return to('playing', 'go');
    case 'next':
      if (screen !== 'results' || !racing) break;
      return to('card', 'card');
    case 'total':
      // From the pause too: "Menu" while the car of the last stop leaves.
      if ((screen !== 'results' && screen !== 'paused') || !racing) break;
      return to('total', 'clear');
    case 'pause':
    case 'hidden':
      if (screen !== 'playing') break;
      return to('paused');
    case 'back':
      if (screen === 'playing') return to('paused');
      if (screen === 'paused') return to('playing');
      if (screen === 'howto') return to(flow.after === 'paused' ? 'paused' : 'menu');
      if (screen === 'card' || screen === 'total') return to('menu', 'idle');
      break;
    case 'resume':
      if (screen !== 'paused') break;
      return to('playing');
    case 'restart':
      // A stop of a race cannot be tried again.
      if (screen !== 'paused' || racing) break;
      return to('playing', 'same');
    case 'menu':
      if (screen !== 'paused' && screen !== 'results' && screen !== 'total') break;
      return to('menu', 'idle');
    case 'over':
      if (screen !== 'playing') break;
      return to('results');
    case 'again':
      if (screen !== 'results' || racing) break;
      return to('playing');
  }
  return { flow, effect: null };
}
