import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PlaneGeometry,
  type Points,
  type ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  type Texture,
  TorusGeometry,
  type Vector3,
} from "three";
import { TAU } from "../core/math.ts";
import { CITADEL, LUMEN, type StationId } from "../data/quest.ts";
import { SHOWCASE, type ShowcaseShip } from "../data/showcase.ts";
import { shipClass, type ShipId } from "../data/ships.ts";
import { buildEscort, buildPlayer } from "./ships.ts";
import { lumenMats, trafficModel } from "./lumen.ts";
import { flameMaterial, type ShipMaterials } from "./kit.ts";
import { starLayer } from "./scenery.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

/** Centre of each city with a shipyard, and its colours: Lumen teal and warm gold, the Citadel amber. */
const CITIES: Record<"lumen" | "citadel", { at: { x: number; y: number }; glow: number; warm: number }> = {
  lumen: { at: LUMEN, glow: 0x5ff2d6, warm: 0xffd27a },
  citadel: { at: CITADEL, glow: 0xffb74d, warm: 0xff7a4a },
};
const cityOf = (id: StationId) => (id === "citadel" ? CITIES.citadel : CITIES.lumen);

/** Within this distance of a city the camera draws its showroom; beyond, nothing of it is drawn. */
const DRAW_RANGE = 3600;

function hideFlames(root: Object3D): void {
  root.traverse((c) => {
    if (c.name === "flame") c.visible = false;
  });
}

function sprite(glow: Texture, color: number, size: number, k = 3): Sprite {
  const s = new Sprite(
    new SpriteMaterial({
      map: glow,
      color: hdr(color, k),
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

/**
 * A display pad under a showcase ship: a dark disc with a lit rim, a soft glow and four lamps; on the docking arms,
 * a pylon down to the arm. Radius from the ship's length.
 */
function buildPad(glow: Texture, r: number, color: number, pylon: number): Group {
  const g = new Group();
  const metal = new MeshStandardMaterial({ color: 0x1a222d, metalness: 0.8, roughness: 0.45 });
  const disc = new Mesh(new CylinderGeometry(r, r * 1.08, 5, 48), metal);
  disc.position.y = -2.5;
  g.add(disc);
  const rimGeo = new TorusGeometry(r, 1.5, 6, 72);
  rimGeo.rotateX(Math.PI / 2);
  g.add(new Mesh(rimGeo, new MeshBasicMaterial({ color: hdr(color, 2), toneMapped: false })));
  const innerGeo = new TorusGeometry(r * 0.62, 0.7, 4, 64);
  innerGeo.rotateX(Math.PI / 2);
  const inner = new Mesh(innerGeo, new MeshBasicMaterial({ color: hdr(color, 1.6), toneMapped: false }));
  inner.position.y = 0.4;
  g.add(inner);
  const floor = new PlaneGeometry(r * 1.7, r * 1.7);
  floor.rotateX(-Math.PI / 2);
  const wash = new Mesh(
    floor,
    new MeshBasicMaterial({
      map: glow,
      color: hdr(color, 0.7),
      transparent: true,
      opacity: 0.3,
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  wash.position.y = 0.6;
  g.add(wash);
  if (pylon > 0) {
    const p = new Mesh(new CylinderGeometry(4, 7, pylon, 10), metal);
    p.position.y = -5 - pylon / 2;
    g.add(p);
  }
  return g;
}

interface Shown {
  spec: ShowcaseShip;
  city: { x: number; y: number };
  ship: Group;
  drones: { root: Group; spin?: Object3D }[];
}

/**
 * Holographic billboard of the shipyard, floating between the camera and the city: a ship's name, its role and a
 * plan view drawn in light. Additive, so it never hides what is under it; it fades near the pilot's ship anyway.
 */
function adTexture(name: string, role: string, where: string, color: string, warm: string): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  const draw = () => {
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    g.clearRect(0, 0, 512, 256);
    g.fillStyle = "#000";
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = color;
    g.lineWidth = 3;
    g.strokeRect(10, 10, 492, 236);
    // Corner brackets, like the HUD's panels.
    g.lineWidth = 6;
    for (const [x, y, dx, dy] of [
      [10, 10, 1, 1],
      [502, 10, -1, 1],
      [10, 246, 1, -1],
      [502, 246, -1, -1],
    ] as const) {
      g.beginPath();
      g.moveTo(x, y + dy * 34);
      g.lineTo(x, y);
      g.lineTo(x + dx * 34, y);
      g.stroke();
    }
    // Plan view of a ship, in light: hull, swept wings, engines.
    g.save();
    g.translate(118, 128);
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, -86);
    g.lineTo(18, -30);
    g.lineTo(64, 34);
    g.lineTo(64, 56);
    g.lineTo(20, 46);
    g.lineTo(14, 74);
    g.lineTo(-14, 74);
    g.lineTo(-20, 46);
    g.lineTo(-64, 56);
    g.lineTo(-64, 34);
    g.lineTo(-18, -30);
    g.closePath();
    g.stroke();
    g.fillStyle = warm;
    for (const x of [-8, 8]) g.fillRect(x - 4, 74, 8, 12);
    g.beginPath();
    g.moveTo(0, -60);
    g.lineTo(0, 40);
    g.stroke();
    g.restore();
    g.textAlign = "left";
    g.fillStyle = color;
    g.font = "700 64px Rajdhani, sans-serif";
    g.fillText(name.toUpperCase(), 214, 112);
    g.fillStyle = warm;
    g.font = "600 30px Rajdhani, sans-serif";
    g.fillText(role, 216, 152);
    g.fillStyle = color;
    g.font = "600 24px 'Titillium Web', sans-serif";
    g.fillText(where, 216, 196);
    // Scan lines.
    g.fillStyle = "rgba(0,0,0,.35)";
    for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 512, 2);
    tex.needsUpdate = true;
  };
  draw();
  // The game's fonts may still be loading: draw again once they are in.
  void document.fonts?.ready.then(draw);
  return tex;
}

/**
 * Approach gate of a city, floating high over its approach lane: a holographic band with chevrons pointing to the
 * dock, the city's name, and lit posts at both ends. The pilot flies under a row of them.
 */
function gateTexture(name: string, color: string, warm: string): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  const draw = () => {
    const g = c.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = "#000";
    g.fillRect(0, 0, 512, 128);
    // Posts at both ends, warm.
    g.fillStyle = warm;
    for (const x of [6, 490]) g.fillRect(x, 8, 16, 112);
    // Rails.
    g.fillStyle = color;
    g.fillRect(22, 14, 468, 4);
    g.fillRect(22, 110, 468, 4);
    // Chevrons toward the dock (up the texture, north in the world).
    g.strokeStyle = color;
    g.lineWidth = 7;
    for (const x of [120, 392]) {
      for (let i = 0; i < 3; i++) {
        const y = 92 - i * 24;
        g.beginPath();
        g.moveTo(x - 40, y);
        g.lineTo(x, y - 22);
        g.lineTo(x + 40, y);
        g.stroke();
      }
    }
    g.textAlign = "center";
    g.fillStyle = color;
    g.font = "700 40px Rajdhani, sans-serif";
    g.fillText(name.toUpperCase(), 256, 64);
    g.fillStyle = warm;
    g.font = "600 22px Rajdhani, sans-serif";
    g.fillText("APPROCHE · QUAI", 256, 94);
    g.fillStyle = "rgba(0,0,0,.35)";
    for (let y = 0; y < 128; y += 4) g.fillRect(0, y, 512, 2);
    tex.needsUpdate = true;
  };
  draw();
  void document.fonts?.ready.then(draw);
  return tex;
}

/** Approach gates: city, offset from its centre (the lane runs south of the dock), height. */
const GATES: readonly { city: "lumen" | "citadel"; x: number; y: number; h: number }[] = [
  { city: "lumen", x: 0, y: 1080, h: 185 },
  { city: "lumen", x: 0, y: 1380, h: 185 },
  { city: "lumen", x: 0, y: 1680, h: 185 },
  { city: "lumen", x: 0, y: 1980, h: 185 },
  { city: "citadel", x: 0, y: 560, h: 160 },
  { city: "citadel", x: 0, y: 820, h: 160 },
  { city: "citadel", x: 0, y: 1080, h: 160 },
];

interface Ad {
  mesh: Mesh;
  mat: MeshBasicMaterial;
  x: number;
  y: number;
  h: number;
  r: number;
  phase: number;
}

/** Ships of the pilot's classes flying high over a city, between the camera and the plane: foreground traffic. */
interface Sky {
  root: Group;
  mats: Material[];
  /** Position at time t, and how far from the ends of its lane (0 at an end, where it fades out to loop back). */
  at: (t: number) => { x: number; y: number; e: number };
  h: number;
  r: number;
  flames: Mesh[];
}

const ADS: readonly { city: "lumen" | "citadel"; ship: ShipId; x: number; y: number; h: number; turn: number }[] = [
  { city: "lumen", ship: "leviathan", x: -380, y: 1260, h: 120, turn: -0.12 },
  { city: "lumen", ship: "heron", x: 400, y: 1600, h: 130, turn: 0.1 },
  { city: "lumen", ship: "bastion", x: 1180, y: -260, h: 125, turn: 0.4 },
  { city: "lumen", ship: "faucon", x: -1150, y: 380, h: 120, turn: -0.35 },
  { city: "citadel", ship: "heron", x: 300, y: 700, h: 110, turn: 0.08 },
];

/**
 * Opacity of something at height `h` (radius `r`) over the point (x, z), seen from the camera at `cam`, so that it never
 * hides the ship at (px, pz): the camera's ray through it meets the plane near a point; the closer that point to the
 * ship, the fainter it gets (down to `floor`).
 */
export function coverFade(
  cam: Vector3,
  x: number,
  z: number,
  h: number,
  r: number,
  px: number,
  pz: number,
  floor = 0.12,
): number {
  const k = cam.y / Math.max(1, cam.y - h);
  const gx = cam.x + (x - cam.x) * k;
  const gz = cam.z + (z - cam.z) * k;
  const d = Math.hypot(gx - px, gz - pz) - r * k;
  return Math.min(1, Math.max(floor, (d - 20) / 120));
}

/** Showroom of the cities: showcase ships on their pads, the Lumen shipyard hall, billboards and high traffic. */
export class Showroom {
  readonly group = new Group();
  private shown: Shown[] = [];
  private ads: Ad[] = [];
  private gates: Ad[] = [];
  private sky: Sky[] = [];
  private motes: Points;
  private hall: Group;
  private hallRing: Object3D;

  constructor(glow: Texture, flameTex: Texture) {
    for (const spec of SHOWCASE) {
      const city = cityOf(spec.station);
      const len = shipClass(spec.ship).length;
      const color = spec.gold ? 0xffc45a : city.glow;
      // The hall's flagship stands on the hall's own deck; the others on a pad.
      if (spec.h >= 0) {
        const pad = buildPad(glow, len * 0.62, color, spec.station === "lumen" ? 150 : 46);
        pad.position.set(city.at.x + spec.at.x, spec.h - len * 0.09, city.at.y + spec.at.y);
        this.group.add(pad);
      }
      const model = buildPlayer(flameTex, spec.ship, spec.gold);
      hideFlames(model.root);
      const ship = new Group();
      ship.add(model.root);
      ship.position.set(city.at.x + spec.at.x, spec.h, city.at.y + spec.at.y);
      ship.rotation.y = -spec.heading;
      this.group.add(ship);
      const drones: Shown["drones"] = [];
      if (spec.escort)
        for (let i = 0; i < 2; i++) {
          const d = buildEscort(flameTex, spec.gold);
          hideFlames(d.root);
          this.group.add(d.root);
          drones.push({ root: d.root, spin: d.root.getObjectByName("spin") });
        }
      this.shown.push({ spec, city: city.at, ship, drones });
    }

    // The shipyard hall over the Lumen market: a wide octagonal deck, a lit frame and a slow holographic ring.
    const flagship = SHOWCASE.find((s) => s.escort) ?? SHOWCASE[0];
    const hx = LUMEN.x + flagship.at.x;
    const hz = LUMEN.y + flagship.at.y;
    this.hall = new Group();
    const deck = new Mesh(
      new CylinderGeometry(132, 140, 8, 8),
      new MeshStandardMaterial({ color: 0x18202b, metalness: 0.75, roughness: 0.5 }),
    );
    deck.position.y = -6;
    this.hall.add(deck);
    const frameGeo = new TorusGeometry(134, 2, 4, 8);
    frameGeo.rotateX(Math.PI / 2);
    frameGeo.rotateY(Math.PI / 8);
    this.hall.add(new Mesh(frameGeo, new MeshBasicMaterial({ color: hdr(0xffd27a, 1.7), toneMapped: false })));
    const holoGeo = new TorusGeometry(112, 1.2, 4, 96);
    holoGeo.rotateX(Math.PI / 2);
    this.hallRing = new Mesh(
      holoGeo,
      new MeshBasicMaterial({
        color: hdr(0x5ff2d6, 2),
        transparent: true,
        opacity: 0.7,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.hallRing.position.y = 26;
    this.hall.add(this.hallRing);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + TAU / 16;
      const l = sprite(glow, i % 2 ? 0x5ff2d6 : 0xffd27a, 26);
      l.position.set(Math.cos(a) * 134, 2, Math.sin(a) * 134);
      this.hall.add(l);
    }
    this.hall.position.set(hx, flagship.h - shipClass(flagship.ship).length * 0.09 - 10, hz);
    this.group.add(this.hall);

    for (const a of ADS) {
      const c = CITIES[a.city];
      const sc = shipClass(a.ship);
      const where = a.city === "lumen" ? "Chantier naval · Cité Lumen" : "Chantier naval militaire · La Citadelle";
      const tex = adTexture(sc.name, sc.role, where, a.city === "lumen" ? "#5ff2d6" : "#ffb74d", "#ffd27a");
      const mat = new MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.85,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        color: hdr(0xffffff, 1.3),
      });
      const geo = new PlaneGeometry(130, 65);
      geo.rotateX(-Math.PI / 2);
      const mesh = new Mesh(geo, mat);
      mesh.rotation.y = a.turn;
      mesh.renderOrder = 3;
      const x = c.at.x + a.x;
      const y = c.at.y + a.y;
      mesh.position.set(x, a.h, y);
      this.group.add(mesh);
      this.ads.push({ mesh, mat, x, y, h: a.h, r: 75, phase: x * 0.01 });
    }

    for (const gt of GATES) {
      const c = CITIES[gt.city];
      const lumen = gt.city === "lumen";
      const tex = gateTexture(lumen ? "Cité Lumen" : "La Citadelle", lumen ? "#5ff2d6" : "#ffb74d", "#ffd27a");
      const mat = new MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.8,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        color: hdr(0xffffff, 1.2),
      });
      const geo = new PlaneGeometry(180, 45);
      geo.rotateX(-Math.PI / 2);
      const mesh = new Mesh(geo, mat);
      mesh.renderOrder = 3;
      const x = c.at.x + gt.x;
      const y = c.at.y + gt.y;
      mesh.position.set(x, gt.h, y);
      this.group.add(mesh);
      this.gates.push({ mesh, mat, x, y, h: gt.h, r: 90, phase: y * 0.02 });
    }

    // High traffic, between the camera and the plane: Faucons circling Lumen, a gold Héron over the approach, a
    // convoy of city freighters crossing it, Faucons and a Héron over the Citadel. The higher, the faster it slides
    // against the city as the camera moves: that is the depth.
    const orbit = (c: { x: number; y: number }, r: number, speed: number, phase: number) => (t: number) => ({
      x: c.x + Math.cos(t * speed + phase) * r,
      y: c.y + Math.sin(t * speed + phase) * r * 0.8,
      e: 1,
    });
    const lane =
      (ax: number, ay: number, bx: number, by: number, period: number, phase = 0) =>
      (t: number) => {
        const u = (t / period + phase) % 1;
        return { x: ax + (bx - ax) * u, y: ay + (by - ay) * u, e: Math.min(1, u / 0.05, (1 - u) / 0.05) };
      };
    const L = LUMEN;
    const C = CITADEL;
    const skySpecs: [ShipId, boolean, Sky["at"], number][] = [
      ["faucon", false, orbit(L, 1250, 0.05, 0), 150],
      ["faucon", false, orbit(L, 1250, 0.05, 0.09), 165],
      ["heron", true, lane(L.x - 260, L.y + 2600, L.x + 900, L.y - 2400, 70), 195],
      ["heron", false, orbit(C, 620, -0.06, 2), 160],
      ["faucon", false, orbit(C, 900, 0.07, 4), 140],
      ["faucon", false, orbit(C, 900, 0.07, 4.1), 150],
    ];
    for (const [id, gold, at, h] of skySpecs) {
      const model = buildPlayer(flameTex, id, gold);
      this.addSky(model.root, at, h, shipClass(id).length * 0.6);
    }
    // The convoy: three freighters nose to tail on one lane. Each has its own copies of the materials (sharing the
    // textures), so that each fades on its own over the pilot's ship.
    const base = lumenMats(313);
    const flame = flameMaterial(flameTex, 0x5ff2d6);
    const span = Math.hypot(5800, 400);
    for (let i = 0; i < 3; i++) {
      const mats = Object.fromEntries(
        (Object.entries(base) as [string, Material][]).map(([k, m]) => [k, m.clone()]),
      ) as ShipMaterials;
      const at = lane(L.x - 2900, L.y + 1150, L.x + 2900, L.y + 1550, 95, 0.3 - (i * 105) / span);
      this.addSky(trafficModel("freighter", mats, flame), at, 195, 50);
    }

    // Specks of light hanging between the camera and the plane near the cities: the closest layer of all.
    this.motes = starLayer(260, 1600, 300, 170, 1.3, 77);
    const m = this.motes.material as ShaderMaterial;
    m.uniforms.uFade = { value: 0 };
    m.fragmentShader = `uniform float uFade; varying vec3 vC; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(d)); vec3 c = mix(vec3(1.0, 0.85, 0.55), vec3(0.55, 1.0, 0.9), step(0.9, vC.g)); gl_FragColor = vec4(c * 1.3, a * vA * uFade); }`;
    this.motes.frustumCulled = false;
    this.group.add(this.motes);
  }

  /** A flying model of the high traffic: its materials turn see-through, its flames are collected. */
  private addSky(model: Object3D, at: Sky["at"], h: number, r: number): void {
    const root = new Group();
    root.add(model);
    const mats = new Set<Material>();
    const flames: Mesh[] = [];
    model.traverse((c) => {
      if (!(c instanceof Mesh)) return;
      if (c.name === "flame") flames.push(c);
      else {
        const m = c.material as Material;
        m.transparent = true;
        mats.add(m);
      }
    });
    this.group.add(root);
    this.sky.push({ root, mats: [...mats], at, h, r, flames });
  }

  /**
   * Turns the pads, flies the high traffic and fades whatever floats between the camera and the pilot's ship.
   * `cam` is the camera position; `px`, `pz` the ship's.
   */
  update(time: number, cam: Vector3, px: number, pz: number): void {
    const near = (c: { x: number; y: number }) => Math.hypot(cam.x - c.x, cam.z - c.y) < DRAW_RANGE;
    const lumen = near(LUMEN);
    const citadel = near(CITADEL);
    this.group.visible = lumen || citadel;
    if (!this.group.visible) return;
    for (const s of this.shown) {
      const on = s.spec.station === "citadel" ? citadel : lumen;
      s.ship.visible = on;
      if (!on) continue;
      if (s.spec.turn) s.ship.rotation.y = -s.spec.heading - time * 0.18;
      s.ship.position.y = s.spec.h + Math.sin(time * 0.9 + s.spec.at.x) * 1.5;
      const len = shipClass(s.spec.ship).length;
      s.drones.forEach((d, i) => {
        const a = time * 0.6 + i * Math.PI;
        d.root.position.set(
          s.city.x + s.spec.at.x + Math.cos(a) * (len * 0.55 + 26),
          s.spec.h + 10,
          s.city.y + s.spec.at.y + Math.sin(a) * (len * 0.55 + 26),
        );
        d.root.rotation.y = -(a + Math.PI / 2);
        if (d.spin) d.spin.rotation.y = time * 2.6 + i;
      });
    }
    this.hall.visible = lumen;
    this.hallRing.rotation.y = time * 0.25;
    this.hallRing.position.y = 26 + Math.sin(time * 0.8) * 3;

    const fade = (x: number, z: number, h: number, r: number) => coverFade(cam, x, z, h, r, px, pz);
    for (const a of this.ads) {
      a.mesh.visible = near({ x: a.x, y: a.y });
      if (!a.mesh.visible) continue;
      a.mesh.position.y = a.h + Math.sin(time * 0.7 + a.phase) * 4;
      const flicker = 0.9 + 0.1 * Math.sin(time * 13 + a.phase) * Math.sin(time * 3.1);
      a.mat.opacity = 0.85 * flicker * fade(a.x, a.y, a.h, a.r);
    }
    for (const g of this.gates) {
      g.mesh.visible = near({ x: g.x, y: g.y });
      if (!g.mesh.visible) continue;
      g.mesh.position.y = g.h + Math.sin(time * 0.6 + g.phase) * 3;
      g.mat.opacity = (0.7 + 0.1 * Math.sin(time * 2 + g.phase)) * fade(g.x, g.y, g.h, g.r);
    }
    const u = (this.motes.material as ShaderMaterial).uniforms;
    const dc = Math.min(Math.hypot(cam.x - LUMEN.x, cam.z - LUMEN.y), Math.hypot(cam.x - CITADEL.x, cam.z - CITADEL.y));
    u.uFade.value = Math.min(1, Math.max(0, (3000 - dc) / 800));
    u.uCam.value.set(cam.x, 0, cam.z);
    u.uTime.value = time;
    for (const s of this.sky) {
      const p = s.at(time);
      s.root.visible = near(p);
      if (!s.root.visible) continue;
      const q = s.at(time + 0.2);
      s.root.position.set(p.x, s.h + Math.sin(time + p.x * 0.01) * 3, p.y);
      s.root.rotation.y = -Math.atan2(q.y - p.y, q.x - p.x);
      const o = fade(p.x, p.y, s.h, s.r) * p.e;
      for (const m of s.mats) m.opacity = o;
      for (const f of s.flames) {
        const r = f.userData.r as number;
        f.scale.set(r * (3.5 + Math.random()), 1, r * 1.6);
      }
    }
  }
}
