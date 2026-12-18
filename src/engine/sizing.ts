export const MAX_PIXEL_RATIO = 2;

export interface Viewport {
  width: number;
  height: number;
}

export interface SizeSources {
  innerWidth: number;
  innerHeight: number;
  devicePixelRatio: number;
  visualViewport?: { width: number; height: number } | null;
}

export interface CanvasSize {
  width: number;
  height: number;
  pixelRatio: number;
  aspect: number;
}

/** Viewport in CSS pixels: the visual viewport when available, else the window. */
export function viewportOf(src: SizeSources): Viewport {
  const vv = src.visualViewport;
  const width = vv && vv.width > 0 ? vv.width : src.innerWidth;
  const height = vv && vv.height > 0 ? vv.height : src.innerHeight;
  return { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) };
}

export function computeSize(src: SizeSources): CanvasSize {
  const { width, height } = viewportOf(src);
  const dpr = src.devicePixelRatio > 0 ? src.devicePixelRatio : 1;
  return { width, height, pixelRatio: Math.min(dpr, MAX_PIXEL_RATIO), aspect: width / height };
}
