import {
  AmbientLight,
  BackSide,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  FogExp2,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PointLight,
  Scene,
  SphereGeometry,
  SpotLight,
} from 'three';
import type { Texture, WebGLRenderer } from 'three';
import { GARAGE, TRACK } from '../sides.ts';
import type { Side } from '../sides.ts';
import { isSunny, lightSky, setHour } from './daylight.ts';
import { box } from './geo.ts';
import type { LightingParams } from './time-of-day.ts';

/** Light strengths in Three.js units per unit of the pure lighting parameters. */
const SPOT_K = 260;
const SUN_K = 2.2;
const POINT_WARM_K = 70;
const POINT_COOL_K = 22;
const SKY_RADIUS = 150;
const SPILL = 1;

export interface LightRig {
  sun: DirectionalLight;
  spot: SpotLight;
  warm: PointLight;
  cool: PointLight;
  hemi: HemisphereLight;
  fill: AmbientLight;
  sky: Mesh;
  /** Unlit lamp material: its colour is scaled by the floodlight strength. */
  lampMaterial: MeshBasicMaterial;
}

export function createLightRig(scene: Scene, lampMaterial: MeshBasicMaterial): LightRig {
  const sun = new DirectionalLight(0xffffff, 1);
  const spot = new SpotLight(0xffffff, 1, 40, 0.62, 0.75, 1.6);
  spot.position.set(GARAGE * 3.2, 7.2, -2.4);
  spot.target.position.set(0, 0.2, 0.2);
  spot.castShadow = true;
  spot.shadow.mapSize.set(1024, 1024);
  spot.shadow.camera.near = 3;
  spot.shadow.camera.far = 20;
  spot.shadow.bias = -0.0004;
  spot.shadow.normalBias = 0.03;
  const warm = new PointLight(0xffc27a, 1, 16, 2);
  warm.position.set(GARAGE * 3.8, 2.4, -3.2);
  const cool = new PointLight(0xc6d6ee, 1, 14, 2);
  cool.position.set(TRACK * 4.6, 2.6, -5.5);
  const hemi = new HemisphereLight(0xffffff, 0x222222, 1);
  const fill = new AmbientLight(0xffffff, 0.2);

  const skyGeo = new SphereGeometry(SKY_RADIUS, 32, 48);
  skyGeo.setAttribute('color', new Float32BufferAttribute(new Float32Array(skyGeo.getAttribute('position').count * 3), 3));
  const sky = new Mesh(skyGeo, new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false, toneMapped: false }));
  lightSky(sky.material);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.name = 'sky';

  scene.add(sun, sun.target, spot, spot.target, warm, cool, hemi, fill, sky);
  return { sun, spot, warm, cool, hemi, fill, sky, lampMaterial };
}

/** The colour of the sky by height: 0 at the horizon, 1 overhead. */
function skyColour(p: LightingParams): (h: number, out: Color) => Color {
  const stops = ([[0, p.skyHorizon], [0.14, p.skyLow], [0.34, p.skyMiddle], [0.72, p.skyTop], [1, p.skyTop]] as const).map(([h, hex]) => [h, new Color(hex)] as const);
  return (h, out) => {
    const k = Math.max(1, stops.findIndex(([to]) => h <= to));
    const [[h0, a], [h1, b]] = [stops[k - 1]!, stops[k]!];
    return out.copy(a).lerp(b, Math.min(1, (h - h0) / (h1 - h0)));
  };
}

/** So far away the sun is (m): near enough to parallel light. Its shadows reach this far around the box. */
const SUN_FAR = 400;
const SUN_REACH = 11;

/**
 * The one light that throws shadows: the lamp over the box, or the sun. It stays the same light, so that no shader has to
 * be compiled for another hour; `focus` keeps the shadow map to the box while the sun shines on everything.
 */
function throwShadows(p: LightingParams, spot: SpotLight, sunny: boolean, side: Side): void {
  const { shadow } = spot;
  const camera = shadow.camera;
  if (sunny) {
    const [x, y, z] = p.sunDirection;
    spot.target.position.set(0, 0.5, 0);
    spot.position.set(x * SUN_FAR, 0.5 + y * SUN_FAR, z * SUN_FAR);
    spot.color.set(p.sunColor);
    spot.intensity = p.sunIntensity * SUN_K;
    [spot.distance, spot.decay, spot.angle, spot.penumbra] = [0, 0, 0.8, 0];
    shadow.focus = Math.atan(SUN_REACH / SUN_FAR) / spot.angle;
    [camera.near, camera.far] = [SUN_FAR - 25, SUN_FAR + 25];
  } else {
    spot.target.position.set(0, 0.2, 0.2);
    spot.position.set(side * GARAGE * 3.2, 7.2, -2.4);
    spot.color.set(p.floodColor);
    spot.intensity = p.floodStrength * SPOT_K;
    [spot.distance, spot.decay, spot.angle, spot.penumbra] = [40, 1.6, ...p.pool];
    shadow.focus = 1;
    [camera.near, camera.far] = [3, 20];
  }
  camera.updateProjectionMatrix();
}

/** Push the pure lighting parameters into the Three.js lights, sky, fog and exposure. */
/** `side`: -1 where the box is on the left of the car, and the lamps with it. The sun stays where it is. */
export function applyLighting(p: LightingParams, rig: LightRig, scene: Scene, renderer: WebGLRenderer, side: Side = 1): void {
  const [dx, dy, dz] = p.sunDirection;
  setHour(p);
  const sunny = isSunny(p);
  throwShadows(p, rig.spot, sunny, side);
  rig.warm.position.x = side * GARAGE * 3.8;
  rig.cool.position.x = side * TRACK * 4.6;
  rig.sun.color.set(p.sunColor);
  // By day the light that throws the shadows is the sun.
  rig.sun.intensity = sunny ? 0 : p.sunIntensity * SUN_K;
  rig.sun.position.set(dx * 50, dy * 50, dz * 50);
  // With the sun below the horizon it is what the lamps along the garages throw as far as the lane.
  if (dy < 0) {
    rig.sun.color.set(p.floodColor);
    rig.sun.intensity = p.floodStrength * SPILL;
    rig.sun.position.set(side * GARAGE * 34, 34, -14);
  }
  rig.warm.intensity = p.floodStrength * p.garage * POINT_WARM_K;
  rig.cool.intensity = p.floodStrength * p.track * POINT_COOL_K;
  rig.hemi.color.set(p.skyMiddle).lerp(new Color(p.skyLow), 0.5);
  rig.hemi.groundColor.set(p.groundColor);
  rig.hemi.intensity = p.ambientIntensity;
  rig.fill.color.set(p.skyHorizon);
  rig.fill.intensity = p.ambientIntensity * 0.1;
  rig.lampMaterial.color.set(p.floodColor).multiplyScalar(1 + p.floodStrength * 0.9);
  scene.fog = new FogExp2(p.fogColor, p.fogDensity);
  scene.environmentIntensity = p.reflections;
  renderer.toneMappingExposure = p.exposure;

  // Sky dome: from the horizon upwards, warmest where the lane leads to; below the horizon it fades to fog.
  const attr = rig.sky.geometry.getAttribute('color');
  const pos = rig.sky.geometry.getAttribute('position');
  const at = skyColour(p);
  const low = new Color(p.fogColor);
  const c = new Color();
  for (let i = 0; i < attr.count; i++) {
    const h = pos.getY(i) / SKY_RADIUS; // -1..1
    at(Math.max(0, h), c);
    if (h >= 0) c.lerp(new Color(p.skyLow), 0.5 * (Math.abs(pos.getX(i)) / SKY_RADIUS) * Math.max(0, 1 - h * 4));
    else c.lerp(low, Math.min(1, -h * 8));
    attr.setXYZ(i, c.r, c.g, c.b);
  }
  attr.needsUpdate = true;
}

/** Kept, as its shaders take longest: another hour then compiles nothing. */
const generators = new WeakMap<WebGLRenderer, PMREMGenerator>();

/**
 * Small generated environment map for reflections: dusk sky with an overhead floodlight gantry and
 * the glow of the garage, filtered once with PMREM. Cheap and needs no image files.
 */
export function createEnvironment(renderer: WebGLRenderer, p: LightingParams, side: Side = 1): Texture {
  const env = new Scene();
  const sky = new Mesh(
    new SphereGeometry(50, 24, 16),
    new MeshBasicMaterial({ vertexColors: true, side: BackSide }),
  );
  const pos = sky.geometry.getAttribute('position');
  const cols: number[] = [];
  const top = new Color(p.skyTop);
  const hor = new Color(p.skyHorizon);
  const low = new Color(p.groundColor);
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 50;
    if (h >= 0) c.copy(hor).lerp(top, Math.min(1, Math.pow(h, 0.5)));
    else c.copy(hor).lerp(low, Math.min(1, -h * 4));
    cols.push(c.r, c.g, c.b);
  }
  sky.geometry.setAttribute('color', new Float32BufferAttribute(cols, 3));
  env.add(sky);

  const panel = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, k: number) => {
    const m = new Mesh(box(w, h, d, x, y, z), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k) }));
    env.add(m);
  };
  const flood = p.floodStrength;
  // Overhead gantry lights (what the windscreen reflects from the hood) and garage glow.
  panel(8, 0.4, 2.5, 0, 15, -3, p.floodColor, 2.6 * flood);
  panel(3, 0.4, 8, side * GARAGE * 9, 11, 0, p.floodColor, 2 * flood);
  panel(0.4, 5, 10, side * GARAGE * 30, 6, 0, 0xffc27a, 0.8 * flood * p.garage);
  panel(0.4, 3, 12, side * TRACK * 30, 4, 0, 0x9ec0ff, 0.4 * flood);

  const pmrem = generators.get(renderer) ?? new PMREMGenerator(renderer);
  generators.set(renderer, pmrem);
  const tex = pmrem.fromScene(env, 0.02).texture;
  env.traverse((o) => {
    if (o instanceof Mesh) {
      o.geometry.dispose();
      (o.material as MeshBasicMaterial).dispose();
    }
  });
  return tex;
}
