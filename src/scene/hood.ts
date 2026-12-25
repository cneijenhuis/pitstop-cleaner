import { onShape } from '../cars/current.ts';
import { sectionTrack } from './loft.ts';

/**
 * The hood, from the nose lip to the windscreen, rising in one continuous line. It carries on under the glass, whose
 * lower edge is where the two surfaces meet, so it is shared by the bodywork and the glass (`windscreen.ts`).
 * Pure: no Three.js.
 */
export let hoodSection: ReturnType<typeof sectionTrack>;
onShape(({ hood }) => (hoodSection = sectionTrack(hood)));
