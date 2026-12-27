// All of `lean-hold.test.ts`, with the Hypercar.
import '../cars/use-hypercar.ts';
import { Texture } from 'three';
import { vi } from 'vitest';
import './lean-hold.test.ts';

// Its livery is drawn on a canvas, which does not exist here.
vi.mock('../scene/hypercar/livery.ts', async (original) => ({ ...(await original<object>()), createHyperLivery: () => new Texture(), createHyperRoughness: () => new Texture() }));
