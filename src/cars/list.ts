/*
 * The classes, in the order of the menu, and which of them are offered. Pure: the menu and the storage know no car.
 * A class is offered once its car is built: then it is named here and in `scene/classes.ts`.
 */
import type { ClassId } from './shape.ts';

export const CLASS_IDS: readonly ClassId[] = ['gt3', 'lmp2', 'hypercar'];
export const CLASS_NAMES: Readonly<Record<ClassId, string>> = { gt3: 'GT3', lmp2: 'LMP2', hypercar: 'Hypercar' };
export const OFFERED: readonly ClassId[] = ['gt3', 'lmp2', 'hypercar'];

export const isClass = (id: unknown, among: readonly ClassId[] = CLASS_IDS): id is ClassId => (among as readonly unknown[]).includes(id);
