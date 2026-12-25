import type { Engine } from './shape.ts';

/** The engine of the Hypercar, for its `CarShape`: a turbocharged V6, and an electric motor that takes it out of the box. */
export const HYPERCAR_ENGINE: Readonly<Engine> = { motor: 'v6', electric: true };
