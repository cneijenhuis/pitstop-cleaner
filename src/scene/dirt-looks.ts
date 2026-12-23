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

const smear: DirtLook['smear'] = { color: [0.085, 0.09, 0.085], opacity: 0.4 };

/** Three proposals; the user picks one and the others go. */
export const DIRT_LOOKS = {
  /** Realistic and fine: a thin pale film with wind runs, small soft cream splats, thready brown-grey streaks. */
  A: {
    warp: 2.2,
    dust: { color: [0.092, 0.09, 0.08], opacity: 0.6, gain: 1.7, grain: 0.35, runs: 0.9, clots: 0.4, patches: 0.9, mottle: 0.2 },
    rubber: { color: [0.008, 0.007, 0.0055], opacity: 0.9, from: 0.03, to: 0.26, threads: 5, grain: 0.6 },
    bugs: { color: [0.13, 0.12, 0.05], rim: [0.16, 0.148, 0.085], coreColor: [0.03, 0.026, 0.008], opacity: 0.85, from: 0.2, to: 0.62, core: [0.8, 1.05], grain: 0.6 },
    smear,
  },
  /** Graphic: an even light film, bold yellow splats with dark cores, solid dark streaks. */
  B: {
    warp: 2.6,
    dust: { color: [0.078, 0.08, 0.072], opacity: 0.5, gain: 1.9, grain: 0.15, runs: 0.4, clots: 0, patches: 0.7, mottle: 0.08 },
    rubber: { color: [0.004, 0.0036, 0.003], opacity: 0.96, from: 0.05, to: 0.2, threads: 1.3, grain: 0.4 },
    bugs: { color: [0.2, 0.2, 0.045], rim: [0.2, 0.2, 0.07], coreColor: [0.035, 0.034, 0.008], opacity: 1, from: 0.2, to: 0.34, core: [0.75, 1.02], grain: 0.3 },
    smear,
  },
  /** Heavy grime: thick dry grey-brown road dirt, finely speckled and streaked by the wind, broad sooty streaks. */
  C: {
    warp: 3,
    dust: { color: [0.064, 0.061, 0.053], opacity: 0.82, gain: 2.5, grain: 0.7, runs: 0.9, clots: 0.6, patches: 1.8, mottle: 0.3 },
    rubber: { color: [0.004, 0.0036, 0.003], opacity: 0.97, from: 0.03, to: 0.2, threads: 1.4, grain: 0.8 },
    bugs: { color: [0.18, 0.165, 0.07], rim: [0.2, 0.185, 0.11], coreColor: [0.02, 0.017, 0.007], opacity: 1, from: 0.16, to: 0.36, core: [0.75, 1], grain: 0.5 },
    smear,
  },
} satisfies Record<string, DirtLook>;

/** The look in use; B until the user has chosen. */
export const DIRT_LOOK: DirtLook = DIRT_LOOKS.B;
