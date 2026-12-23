/** Amount of `soak` that loosens each type fully; 1 is 2.5 seconds on fully wet glass. */
export const SOAK_NEED = { dust: 0.12, smear: 0.12, rubber: 0.4, bugs: 1 } as const;
