import type { Difficulty } from '../dirt/levels.ts';

/*
 * The dirt of the Hypercar, for its `CarShape`: more bugs than on the LMP2, which hold more firmly, so that one soaked
 * pass of the cloth takes not all of them; specks of rubber a little more firmly too, and dust nearly as ever. About
 * halfway from Normal to Hard. Found with the scripted stops (`hypercar-dirt.test.ts`): the good one comes to about 90
 * points where it has 100 on the LMP2.
 */
export const HYPERCAR_DIRT: Readonly<Difficulty> = { bugs: 1.35, grip: { dust: 0.97, rubber: 0.75, bugs: 0.6 } };
