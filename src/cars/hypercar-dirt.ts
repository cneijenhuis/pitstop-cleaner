import type { Difficulty } from '../dirt/levels.ts';

/*
 * The dirt of the Hypercar, for its `CarShape`: a little more of everything than on the LMP2, each between Normal and
 * the old Hard, which was very tough. More bugs that hold more firmly, so that one soaked pass of the cloth leaves a
 * good part of them; specks of rubber more firmly too, and dust a little. Found with the scripted stops
 * (`hypercar-dirt.test.ts`) on its own glass: the good one comes to 95 points where it has 100 on the LMP2, the best
 * one to 94.
 */
export const HYPERCAR_DIRT: Readonly<Difficulty> = { bugs: 1.4, grip: { dust: 0.94, rubber: 0.62, bugs: 0.48 } };
