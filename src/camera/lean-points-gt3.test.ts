// All of `lean-points.test.ts`, with the GT3.
import '../cars/use-gt3.ts';
import { Texture } from 'three';
import { vi } from 'vitest';
import './lean-points.test.ts';

// Its livery is drawn on a canvas, which does not exist here.
vi.mock('../scene/gt3/livery.ts', async (original) => ({ ...(await original<object>()), createGt3Livery: () => new Texture(), createGt3Roughness: () => new Texture() }));
