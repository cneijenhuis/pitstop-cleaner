/** Linear colour. */
export type Rgb = [r: number, g: number, b: number];

/** How the dirt is drawn. Amounts per cell go from 0 to 1; opacities are the most a layer reaches. */
export interface DirtLook {
  /** How far noise moves the edges, millimetres. */
  warp: number;
  /** Film: `gain` is how fast it builds up; grain, runs (streaks by the wind), clots (1 to 3 cm)
   * and broad patches break it up. */
  dust: { color: Rgb; opacity: number; gain: number; grain: number; runs: number; clots: number; patches: number; mottle: number };
  /** Streaks between the amounts `from` (invisible) and `to` (full), split into threads. */
  rubber: { color: Rgb; opacity: number; from: number; to: number; threads: number; grain: number };
  /** Splats: colour in the middle, on the rim and in the core of the big ones (between the amounts `core`). */
  bugs: { color: Rgb; rim: Rgb; coreColor: Rgb; opacity: number; from: number; to: number; core: [number, number]; grain: number };
  /** Provisional until the tools make smears. */
  smear: { color: Rgb; opacity: number };
}

const smear: DirtLook['smear'] = { color: [0.05, 0.05, 0.045], opacity: 0.35 };

/** Three proposals; the user picks one and the others go. */
export const DIRT_LOOKS = {
  /** Realistic and fine: a thin pale film, cream splats, soft brown-grey streaks. */
  A: {
    warp: 2.2,
    dust: { color: [0.092, 0.09, 0.08], opacity: 0.6, gain: 1.7, grain: 0.35, runs: 0.7, clots: 0.5, patches: 0.9, mottle: 0.25 },
    rubber: { color: [0.008, 0.007, 0.005], opacity: 0.88, from: 0.03, to: 0.24, threads: 1.6, grain: 0.6 },
    bugs: { color: [0.13, 0.12, 0.05], rim: [0.17, 0.155, 0.09], coreColor: [0.03, 0.026, 0.008], opacity: 0.92, from: 0.16, to: 0.5, core: [0.8, 1.05], grain: 0.4 },
    smear,
  },
  /** Graphic: an even light film, yellow-green splats with dark cores, crisp black streaks. */
  B: {
    warp: 2.6,
    dust: { color: [0.075, 0.082, 0.08], opacity: 0.5, gain: 1.9, grain: 0, runs: 0.2, clots: 0, patches: 0.4, mottle: 0 },
    rubber: { color: [0.002, 0.002, 0.002], opacity: 0.96, from: 0.1, to: 0.17, threads: 0.7, grain: 0 },
    bugs: { color: [0.17, 0.23, 0.015], rim: [0.27, 0.32, 0.09], coreColor: [0.014, 0.02, 0.004], opacity: 1, from: 0.24, to: 0.32, core: [0.8, 0.98], grain: 0 },
    smear,
  },
  /** Heavy grime: thick clotted road dirt with wind runs, broad sooty streaks. */
  C: {
    warp: 3,
    dust: { color: [0.062, 0.05, 0.028], opacity: 0.92, gain: 2.2, grain: 0.5, runs: 1.1, clots: 2.6, patches: 2, mottle: 0.35 },
    rubber: { color: [0.004, 0.0035, 0.0025], opacity: 0.96, from: 0.03, to: 0.22, threads: 1.4, grain: 0.8 },
    bugs: { color: [0.2, 0.18, 0.06], rim: [0.25, 0.23, 0.13], coreColor: [0.02, 0.016, 0.005], opacity: 1, from: 0.16, to: 0.36, core: [0.75, 1], grain: 0.5 },
    smear,
  },
} satisfies Record<string, DirtLook>;

/** The look in use; B until the user has chosen. */
export const DIRT_LOOK: DirtLook = DIRT_LOOKS.B;
