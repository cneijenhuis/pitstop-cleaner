// All of `hand-reach.test.ts`, with the Hypercar.
import '../cars/use-hypercar.ts';
import { Texture } from 'three';
import { vi } from 'vitest';
import './hand-reach.test.ts';

// Its livery is drawn on a canvas, which does not exist here.
vi.mock('./hypercar/livery.ts', async (original) => ({ ...(await original<object>()), createHyperLivery: () => new Texture(), createHyperRoughness: () => new Texture() }));
