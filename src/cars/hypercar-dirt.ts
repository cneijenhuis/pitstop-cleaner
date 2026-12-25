import type { Difficulty } from '../dirt/levels.ts';

/*
 * The dirt of the Hypercar, for its `CarShape`: more bugs than on the LMP2, which hold more firmly, so that one soaked
 * pass of the cloth takes not all of them; specks of rubber hold as on the old Hard, dust a little more than ever.
 * Found with the scripted stops (`hypercar-dirt.test.ts`): the good one comes to about 96 points where it has 100 on
 * the LMP2.
 */
export const HYPERCAR_DIRT: Readonly<Difficulty> = { bugs: 1.7, grip: { dust: 0.88, rubber: 0.45, bugs: 0.6 } };
