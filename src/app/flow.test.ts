import { describe, expect, it } from 'vitest';
import { advance, frozen, startFlow } from './flow.ts';
import type { Flow, FlowEvent } from './flow.ts';

/** The screen and the effect after each of `events`. */
function run(flow: Flow, ...events: FlowEvent[]) {
  return events.map((event) => {
    const next = advance(flow, event);
    flow = next.flow;
    return next.effect ? `${flow.screen} ${next.effect}` : flow.screen;
  });
}

describe('the screens', () => {
  it('shows the instructions before the first round only', () => {
    expect(run(startFlow(false), 'quick', 'close')).toEqual(['howto', 'playing begin']);
    expect(run(startFlow(false), 'quick', 'close', 'over', 'menu', 'quick')).toEqual(['howto', 'playing begin', 'results', 'menu idle', 'playing begin']);
    expect(run(startFlow(true), 'quick')).toEqual(['playing begin']);
  });

  it('brings the instructions back to where they were opened', () => {
    expect(run(startFlow(false), 'help', 'close', 'quick')).toEqual(['howto', 'menu', 'playing begin']);
    expect(run(startFlow(true), 'quick', 'pause', 'help', 'close', 'resume')).toEqual(['playing begin', 'paused', 'howto', 'paused', 'playing']);
  });

  it('pauses a round by button, key or a hidden page, and leads on from there', () => {
    for (const event of ['pause', 'back', 'hidden'] as const) expect(run(startFlow(true), 'quick', event)).toEqual(['playing begin', 'paused']);
    expect(run(startFlow(true), 'quick', 'back', 'back')).toEqual(['playing begin', 'paused', 'playing']);
    expect(run(startFlow(true), 'quick', 'pause', 'restart')).toEqual(['playing begin', 'paused', 'playing same']);
    expect(run(startFlow(true), 'quick', 'pause', 'menu')).toEqual(['playing begin', 'paused', 'menu idle']);
  });

  it('pauses nothing before or after a round', () => {
    expect(run(startFlow(true), 'hidden', 'pause', 'back')).toEqual(['menu', 'menu', 'menu']);
    expect(run(startFlow(true), 'quick', 'over', 'hidden', 'back', 'again')).toEqual(['playing begin', 'results', 'results', 'results', 'playing']);
  });

  it('stands time still in the pause and in its instructions', () => {
    const at = (...events: FlowEvent[]) => frozen(events.reduce((flow, e) => advance(flow, e).flow, startFlow(true)));
    expect([at(), at('quick'), at('quick', 'pause'), at('quick', 'pause', 'help'), at('help')]).toEqual([false, false, true, true, false]);
  });
});

describe('the screens of a race', () => {
  it('goes straight to every stop, and shows the result after the last', () => {
    expect(run(startFlow(true), 'race', 'over', 'next', 'over', 'total', 'menu')).toEqual([
      'playing stop', 'results', 'playing stop', 'results', 'total clear', 'menu idle',
    ]);
    expect(run(startFlow(false), 'race', 'close')).toEqual(['howto', 'playing stop']);
    expect(run(startFlow(true), 'race', 'over', 'total', 'race')).toEqual(['playing stop', 'results', 'total clear', 'playing stop']);
  });

  it('has no starting again, and leads from pause and result to the menu', () => {
    expect(run(startFlow(true), 'race', 'pause', 'restart', 'menu')).toEqual(['playing stop', 'paused', 'paused', 'menu idle']);
    expect(run(startFlow(true), 'race', 'over', 'total', 'back')).toEqual(['playing stop', 'results', 'total clear', 'menu idle']);
  });

  it('leads from the result of a race to a trophy, and from there to the menu', () => {
    const race = ['race', 'over', 'total', 'won'] as const;
    expect(run(startFlow(true), ...race, 'won', 'menu')).toEqual(['playing stop', 'results', 'total clear', 'won', 'won', 'menu idle']);
    expect(run(startFlow(true), ...race, 'back')).toEqual(['playing stop', 'results', 'total clear', 'won', 'menu idle']);
    expect(run(startFlow(true), 'won', 'race', 'won')).toEqual(['menu', 'playing stop', 'playing']);
  });

  it('lets nothing of a race happen to a single stop', () => {
    expect(run(startFlow(true), 'quick', 'over', 'next', 'total', 'again')).toEqual(['playing begin', 'results', 'results', 'results', 'playing']);
  });
});
