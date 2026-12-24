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
    expect(run(startFlow(false), 'play', 'close')).toEqual(['howto', 'playing begin']);
    expect(run(startFlow(false), 'play', 'close', 'over', 'menu', 'play')).toEqual(['howto', 'playing begin', 'results', 'menu idle', 'playing begin']);
    expect(run(startFlow(true), 'play')).toEqual(['playing begin']);
  });

  it('brings the instructions back to where they were opened', () => {
    expect(run(startFlow(false), 'help', 'close', 'play')).toEqual(['howto', 'menu', 'playing begin']);
    expect(run(startFlow(true), 'play', 'pause', 'help', 'close', 'resume')).toEqual(['playing begin', 'paused', 'howto', 'paused', 'playing']);
  });

  it('pauses a round by button, key or a hidden page, and leads on from there', () => {
    for (const event of ['pause', 'back', 'hidden'] as const) expect(run(startFlow(true), 'play', event)).toEqual(['playing begin', 'paused']);
    expect(run(startFlow(true), 'play', 'back', 'back')).toEqual(['playing begin', 'paused', 'playing']);
    expect(run(startFlow(true), 'play', 'pause', 'restart')).toEqual(['playing begin', 'paused', 'playing same']);
    expect(run(startFlow(true), 'play', 'pause', 'menu')).toEqual(['playing begin', 'paused', 'menu idle']);
  });

  it('pauses nothing before or after a round', () => {
    expect(run(startFlow(true), 'hidden', 'pause', 'back')).toEqual(['menu', 'menu', 'menu']);
    expect(run(startFlow(true), 'play', 'over', 'hidden', 'back', 'again')).toEqual(['playing begin', 'results', 'results', 'results', 'playing']);
  });

  it('stands time still in the pause and in its instructions', () => {
    const at = (...events: FlowEvent[]) => frozen(events.reduce((flow, e) => advance(flow, e).flow, startFlow(true)));
    expect([at(), at('play'), at('play', 'pause'), at('play', 'pause', 'help'), at('help')]).toEqual([false, false, true, true, false]);
  });
});
