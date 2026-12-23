export const MEDIUM_DIRTINESS = 0.6;

export interface DirtParams {
  seed: number;
  dirtiness: number;
}

/**
 * The windscreen chosen by the address: `?seed=` (whole number up to 2^32 - 1) and `?dirt=` (0 to 1).
 * Missing or invalid values fall back to `fallbackSeed` (the caller picks it at random) and medium dirt.
 */
export function parseDirtParams(search: string, fallbackSeed: number): DirtParams {
  const query = new URLSearchParams(search);
  const seed = query.get('seed') ?? '';
  const dirt = query.get('dirt') ?? '';
  return {
    seed: /^\d{1,10}$/.test(seed) && Number(seed) <= 0xffffffff ? Number(seed) : fallbackSeed >>> 0,
    dirtiness: /^(\d+(\.\d*)?|\.\d+)$/.test(dirt) && Number(dirt) <= 1 ? Number(dirt) : MEDIUM_DIRTINESS,
  };
}
