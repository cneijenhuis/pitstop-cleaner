import { describe, expect, it } from 'vitest';
import { MEDIUM_DIRTINESS, parseDirtParams } from './params.ts';

describe('parseDirtParams', () => {
  it('reads seed and dirt', () => {
    expect(parseDirtParams('?seed=7&dirt=0.8', 1)).toEqual({ seed: 7, dirtiness: 0.8 });
    expect(parseDirtParams('?debug&dirt=0&seed=0', 1)).toEqual({ seed: 0, dirtiness: 0 });
    expect(parseDirtParams('?dirt=.5&seed=4294967295', 1)).toEqual({ seed: 4294967295, dirtiness: 0.5 });
    expect(parseDirtParams('?dirt=1', 1).dirtiness).toBe(1);
  });

  it('uses the given seed and medium dirt when missing', () => {
    expect(MEDIUM_DIRTINESS).toBe(0.6);
    expect(parseDirtParams('', 42)).toEqual({ seed: 42, dirtiness: 0.6 });
  });

  it('ignores invalid values', () => {
    for (const bad of ['abc', '', '-1', '1.5', '2', 'NaN', 'Infinity', '1e-1', '0x1', '%20']) {
      expect(parseDirtParams(`?dirt=${bad}`, 42).dirtiness).toBe(0.6);
    }
    for (const bad of ['abc', '', '-1', '1.5', '4294967296', '1e3', '0x10']) {
      expect(parseDirtParams(`?seed=${bad}`, 42).seed).toBe(42);
    }
  });
});
