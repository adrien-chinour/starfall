import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PMREMGenerator,
  type Scene,
  Scene as EnvScene,
  SRGBColorSpace,
  type Texture,
  Vector2,
  type WebGLRenderer,
} from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

/** Glow strength: soft, so that lights read without blooming over the scene. */
export const BLOOM = 0.5;

const C = (hex: number, k = 1) => new Color(hex).multiplyScalar(k);

/** Colour pipeline shared by the game and the design board: sRGB output, filmic tone mapping, deep-space clear. */
export function setupRenderer(renderer: WebGLRenderer): void {
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.97;
  renderer.setClearColor(0x02040a);
}

/** Dark studio for metal reflections: warm key from the sun side, cool fill from the planet side. */
export function studioEnvironment(renderer: WebGLRenderer): Texture {
  const env = new EnvScene();
  env.background = new Color(0x010204);
  const panel = (color: Color, x: number, y: number, z: number, s: number) => {
    const m = new Mesh(new PlaneGeometry(s, s), new MeshBasicMaterial({ color, side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  panel(C(0xfff0dc, 7), -6, 9, -5, 7);
  panel(C(0x4a7ab8, 1.6), 8, 1, 7, 12);
  panel(C(0x9ac8ff, 2.2), 0, 3, 10, 5);
  panel(C(0x1a2436, 1), 0, -10, 0, 30);
  const pm = new PMREMGenerator(renderer);
  const t = pm.fromScene(env, 0.03).texture;
  pm.dispose();
  return t;
}

/** Studio environment, distant sun, blue ambient and planet-side rim light. */
export function lightScene(scene: Scene, renderer: WebGLRenderer): void {
  scene.environment = studioEnvironment(renderer);
  scene.environmentIntensity = 0.9;
  const sun = new DirectionalLight(0xfff1dc, 3.2);
  sun.position.set(-0.7, 1, -0.55);
  scene.add(sun, new AmbientLight(0x30486a, 0.35));
  const rim = new DirectionalLight(0x5aa0ff, 0.8);
  rim.position.set(0.6, 0.4, 0.8);
  scene.add(rim);
}

/** Threshold above 1: only HDR lights (engines, beacons, energy lines) bloom, not sunlit hulls. */
export const bloomPass = (): UnrealBloomPass => new UnrealBloomPass(new Vector2(256, 256), BLOOM, 0.45, 1.1);
