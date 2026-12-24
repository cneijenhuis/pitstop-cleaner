import { describe, expect, it } from 'vitest';
import { canvasHeight } from './standalone.ts';

const phone = { innerWidth: 393, innerHeight: 793, outerHeight: 852, screenWidth: 393, screenHeight: 852, standalone: true };

describe('the height in home-screen mode', () => {
  it('is that of the screen where the viewport is short, and stays so', () => {
    expect(canvasHeight(phone)).toBe(852);
    expect(canvasHeight({ ...phone, innerHeight: 852 })).toBe(852);
    expect(canvasHeight({ ...phone, innerWidth: 852, innerHeight: 393, outerHeight: 393 })).toBe(393);
  });

  it('is left alone in the browser and where the gap is no bar', () => {
    expect(canvasHeight({ ...phone, standalone: false })).toBeNull();
    expect(canvasHeight({ ...phone, innerHeight: 500 })).toBeNull();
  });
});
