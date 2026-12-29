import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  Color,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  Line,
  LineDashedMaterial,
  type Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  type Points,
  Raycaster,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import type { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { clamp, type Vec } from "../core/math.ts";
import { HIVE, KAPPA, RELAY, stationDef, VIGILANT } from "../data/quest.ts";
import type { ShipId } from "../data/ships.ts";
import { gradeAt, LIVERY_GRADE } from "../data/grades.ts";
import { PLAYER, STATION_RULES } from "../data/tuning.ts";
import { foeRadius } from "../game/combat.ts";
import { beamsOf } from "../game/abyss.ts";
import { IncidentProps } from "./incidents.ts";
import { ExploreProps } from "./exploration.ts";
import { ROVERS } from "../data/endgame.ts";
import { activeMission, beaconsLit, fragmentsTaken, missionDone, relaysHeld, riftsProbed } from "../game/progress.ts";
import { maxHull } from "../game/ship.ts";
import { REGIONS, STORM } from "../data/regions.ts";
import { weeklyWreck } from "../game/regions.ts";
import { salvageTime } from "../game/salvage.ts";
import { rockOre } from "../game/industry.ts";
import { EFFECTS, oreDef } from "../data/industry.ts";
import type { Foe, GameEvent, GameState } from "../game/state.ts";
import { nearestStation } from "../game/station.ts";
import { rockRadius } from "../game/world.ts";
import { BoltField, Bursts, Particles, SpeedLines } from "./fx.ts";
import { BLOOM, bloomPass, lightScene, setupRenderer } from "./lighting.ts";
import { buildCity, Traffic, type City } from "./lumen.ts";
import { Billboards } from "./billboards.ts";
import { coverFade, Showroom } from "./showroom.ts";
import {
  buildGraveyard,
  buildTradingPost,
  buildWestRelays,
  updateGraveyard,
  Veins,
  type Graveyard,
  type TradingPost,
  type WestRelay,
} from "./ouest.ts";
import { buildFiefPosts, updateFiefs, type FiefPost } from "./fiefs.ts";
import { Storm } from "./storm.ts";
import { MirrorPlace, reflectModel } from "./mirror.ts";
import { AshClouds, buildBeacons, buildForge, type Beacon, type Forge } from "./nebula.ts";
import { buildCitadel, buildLineRelays, type Citadel, type LineRelay } from "./frontier.ts";
import {
  animateRift,
  Beams,
  buildFragments,
  buildPhare,
  buildRifts,
  buildWell,
  type Fragment,
  type Phare,
  type Rift,
  type Well,
} from "./abyss.ts";
import {
  buildEscort,
  buildFoeTemplates,
  buildPlayer,
  lairMaterials,
  type FoeModelKey,
  type ShipModel,
} from "./ships.ts";
import {
  abyssCrystal,
  buildHive,
  buildOutpost,
  buildPlanet,
  PLANETS,
  buildRelay,
  buildStation,
  buildVigilant,
  debrisDust,
  nebulaPlane,
  RockField,
  starLayer,
  sunSprite,
  type Outpost,
  type Relay,
  type Station,
  type Wreckage,
} from "./scenery.ts";
import { boltTexture, flameTexture, glowTexture, ringTexture } from "./textures.ts";

const FOV = 38;
const TILT = 0.42;
const VIEW_AREA = 235000;

interface FoeView {
  obj: Group;
  flames: Mesh[];
  key: FoeModelKey;
  roll: number;
  prevA: number;
  hit: Sprite;
  head: Object3D | null;
  base: number;
  /** Own materials of a cloaking foe, faded with its opacity. */
  fadeMats: Material[];
  fade: number;
}

const C = (hex: number, k = 1) => new Color(hex).multiplyScalar(k);

const flamesIn = (o: Object3D): Mesh[] => {
  const list: Mesh[] = [];
  o.traverse((c) => {
    if (c.name === "flame" && c instanceof Mesh) list.push(c);
  });
  return list;
};

export interface Quality {
  bloom: boolean;
  dpr: number;
}

/** Three.js view of the game: top-down perspective, real lighting, bloom. Reads the state, never writes it. */
export class View {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 10, 40000);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private W = 1;
  private H = 1;
  zoom = 1;
  /** 0 → 1 while a boss fight widens the frame. */
  private bossFrame = 0;
  private D = 600;
  private cam = new Vector3(0, 0, 300);
  private az = 0;
  private shakeT = 0;
  private fov = FOV;
  private glow: Texture;
  private player: ShipModel;
  private playerShip: ShipId = "moucheron";
  private playerGold = false;
  private escorts: { model: ShipModel; flames: Mesh[]; spin?: Object3D }[] = [];
  private flameTex: Texture;
  private playerRoot = new Group();
  private playerFlames: Mesh[];
  private playerRoll = 0;
  private boostGlow = 0;
  private playerPrevA = 0;
  private shield: Mesh;
  private shieldHit = 0;
  private templates: Record<FoeModelKey, ShipModel>;
  private foes = new Map<number, FoeView>();
  private loot = new Map<number, Object3D>();
  private lootGeo = {
    xp: new IcosahedronGeometry(2.6, 0),
    scrap: new DodecahedronGeometry(3.2, 0),
    part: new BoxGeometry(4.4, 2.2, 3.4),
  };
  private lootMat: { xp: MeshBasicMaterial; scrap: MeshStandardMaterial; part: MeshStandardMaterial };
  private rocks: RockField;
  private station: Station;
  private relay: Relay;
  private outpost: Outpost;
  private vigilant: Wreckage;
  private hive: Group;
  private city: City;
  private traffic: Traffic;
  private showroom: Showroom;
  private billboards: Billboards;
  private beacons: Beacon[];
  private forge: Forge;
  private citadel: Citadel;
  private relays: LineRelay[];
  private nebulaFrontier = new Color(0x7a6a9a);
  private nebulaAbyss = new Color(0x3e7280);
  private phare: Phare;
  private post: TradingPost;
  private westRelays: WestRelay[];
  private graveyard: Graveyard;
  private fiefs: FiefPost[];
  private storm: Storm;
  private veins: Veins | null = null;
  private rifts: Rift[];
  private fragments: Fragment[];
  private well: Well;
  private mirror: MirrorPlace;
  /** Models of the pilot's ships, for the reflections that copy them. */
  private copies = new Map<ShipId, ShipModel>();
  private incidents: IncidentProps;
  private explore: ExploreProps;
  private beams = new Beams();
  private ash: AshClouds | null = null;
  private nebulaBase = new Color(0x6e7a90);
  private nebulaAsh = new Color(0x9a7462);
  private dust: Points;
  private beam: Mesh;
  private beamRing: Mesh;
  private planets: { group: Group; body: Mesh; base: Vector3 }[] = [];
  private stars: Points[] = [];
  private nebula: Mesh;
  private sun: Group;
  private particles: Particles;
  private bolts: BoltField;
  private bursts: Bursts;
  private speed: SpeedLines;
  private destRing: Mesh;
  private dockRing: Mesh;
  private orbit: Line;
  private charge: Mesh;
  private chargeGlow: Sprite;
  private raycaster = new Raycaster();
  private plane = new Plane(new Vector3(0, 1, 0), 0);
  private tmp = new Vector3();
  private time = 0;
  private quality: Quality;

  constructor(canvas: HTMLCanvasElement, quality: Quality) {
    this.quality = quality;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    // Counted over the whole frame (scene, bloom, output), not only the last pass: reset in render().
    this.renderer.info.autoReset = false;
    setupRenderer(this.renderer);
    lightScene(this.scene, this.renderer);

    this.glow = glowTexture();
    const flame = flameTexture();
    this.flameTex = flame;
    this.nebula = nebulaPlane();
    this.scene.add(this.nebula);
    this.sun = sunSprite(this.glow);
    this.scene.add(this.sun);
    for (const [n, tile, top, span, size, seed] of [
      [2400, 26000, -5200, 1600, 9, 11],
      [2000, 12000, -2200, 900, 4.2, 12],
      [1400, 6000, -700, 500, 2.4, 13],
      [500, 1800, 90, 260, 1.2, 14],
    ] as const) {
      const p = starLayer(n, tile, top, span, size, seed);
      this.stars.push(p);
      this.scene.add(p);
    }
    for (const def of PLANETS) {
      const p = buildPlanet(def.seed, def.palette, def.radius, def.atmo);
      p.group.position.set(...def.at);
      this.planets.push({ ...p, base: p.group.position.clone() });
    }
    const eye = new Vector3(0, 500, 300);
    for (const p of this.planets) {
      // Keep the poles out of sight: the axis is perpendicular to the line of sight, bands read horizontal.
      const d = p.group.position.clone().sub(eye).normalize();
      const pole = new Vector3().crossVectors(d, new Vector3(1, 0, 0)).normalize();
      p.body.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), pole);
      this.scene.add(p.group);
    }

    this.station = buildStation(this.glow, flame);
    this.scene.add(this.station.group);
    this.relay = buildRelay(this.glow, flame);
    this.relay.group.position.x = RELAY.x;
    this.relay.group.position.z = RELAY.y;
    this.scene.add(this.relay.group);
    this.outpost = buildOutpost(this.glow, flame);
    this.outpost.group.position.x = KAPPA.x;
    this.outpost.group.position.z = KAPPA.y;
    this.scene.add(this.outpost.group);
    this.vigilant = buildVigilant(this.glow, flame);
    this.vigilant.group.position.x = VIGILANT.x;
    this.vigilant.group.position.z = VIGILANT.y;
    this.scene.add(this.vigilant.group);
    this.hive = buildHive(this.glow, flame, lairMaterials());
    this.hive.position.x = HIVE.x;
    this.hive.position.z = HIVE.y;
    this.scene.add(this.hive);
    this.city = buildCity(this.glow, flame);
    this.scene.add(this.city.group);
    this.scene.add(this.city.spire.group);
    this.traffic = new Traffic(flame);
    this.scene.add(this.traffic.group);
    this.showroom = new Showroom(this.glow, flame);
    this.scene.add(this.showroom.group);
    this.billboards = new Billboards(flame);
    this.scene.add(this.billboards.group);
    this.beacons = buildBeacons(this.glow, flame);
    for (const b of this.beacons) this.scene.add(b.group);
    this.forge = buildForge(this.glow, flame);
    this.scene.add(this.forge.group);
    this.citadel = buildCitadel(this.glow, flame);
    this.scene.add(this.citadel.group);
    this.relays = buildLineRelays(this.glow, flame);
    for (const r of this.relays) this.scene.add(r.group);
    this.phare = buildPhare(this.glow, flame);
    this.scene.add(this.phare.group);
    this.post = buildTradingPost(this.glow, flame);
    this.scene.add(this.post.group);
    this.westRelays = buildWestRelays(this.glow, flame);
    for (const r of this.westRelays) this.scene.add(r.group);
    this.graveyard = buildGraveyard(this.glow, flame);
    this.scene.add(this.graveyard.group);
    this.fiefs = buildFiefPosts(this.glow, flame);
    for (const f of this.fiefs) this.scene.add(f.group);
    this.storm = new Storm(this.glow, flame);
    this.scene.add(this.storm.group);
    this.rifts = buildRifts(this.glow);
    for (const r of this.rifts) this.scene.add(r.group);
    this.fragments = buildFragments(this.glow);
    for (const f of this.fragments) this.scene.add(f.group);
    this.well = buildWell(abyssCrystal());
    this.scene.add(this.well.group);
    this.mirror = new MirrorPlace(this.glow, flame);
    this.scene.add(this.mirror.group);
    this.incidents = new IncidentProps(this.glow, flame);
    this.scene.add(this.incidents.group);
    this.explore = new ExploreProps(this.glow);
    this.scene.add(this.explore.group);
    this.scene.add(this.beams.group);
    this.dust = debrisDust(900, 2400, 15);
    this.scene.add(this.dust);

    this.player = buildPlayer(flame);
    this.playerRoot.add(this.player.root);
    this.playerFlames = flamesIn(this.player.root);
    this.shield = new Mesh(
      new SphereGeometry(1, 32, 20),
      new ShaderMaterial({
        uniforms: { uHit: { value: 0 }, uColor: { value: C(0x4fc3f7) } },
        vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform float uHit; uniform vec3 uColor; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(vN,vV)), 2.2); float a = (0.04 + uHit * 0.55) * f; gl_FragColor = vec4(uColor*(0.5+uHit*1.1), a); }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    );
    this.shield.scale.set(34, 14, 30);
    this.shield.position.y = 4;
    this.playerRoot.add(this.shield);
    this.scene.add(this.playerRoot);

    this.templates = buildFoeTemplates(flame);
    this.lootMat = {
      xp: new MeshBasicMaterial({ color: C(0x6fe0ff, 3), toneMapped: false }),
      scrap: new MeshStandardMaterial({
        color: 0xe9b65a,
        metalness: 0.9,
        roughness: 0.3,
        emissive: new Color(0x7a4a10),
        emissiveIntensity: 0.8,
      }),
      part: new MeshStandardMaterial({
        color: 0x9adfb4,
        metalness: 0.85,
        roughness: 0.3,
        emissive: new Color(0x1e6a3a),
        emissiveIntensity: 1.2,
      }),
    };

    this.rocks = new RockField([]);
    this.particles = new Particles(5000, this.glow);
    this.bolts = new BoltField(400, boltTexture());
    this.bursts = new Bursts(this.glow, ringTexture());
    this.speed = new SpeedLines(160);
    this.scene.add(this.particles.points, this.bolts.mesh, this.bursts.group, this.speed.mesh);

    const ring = new RingGeometry(9, 11.5, 40);
    ring.rotateX(-Math.PI / 2);
    this.destRing = new Mesh(
      ring,
      new MeshBasicMaterial({
        color: C(0x4fc3f7, 2.5),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: AdditiveBlending,
      }),
    );
    this.scene.add(this.destRing);
    const dr = new RingGeometry(STATION_RULES.dockRadius - 3, STATION_RULES.dockRadius, 96);
    dr.rotateX(-Math.PI / 2);
    this.dockRing = new Mesh(
      dr,
      new MeshBasicMaterial({
        color: C(0x4fc3f7, 1.2),
        transparent: true,
        opacity: 0.25,
        depthWrite: false,
        toneMapped: false,
        blending: AdditiveBlending,
        side: DoubleSide,
      }),
    );
    this.scene.add(this.dockRing);
    const pts: number[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      pts.push(Math.cos(a), 0, Math.sin(a));
    }
    const og = new BufferGeometry();
    og.setAttribute("position", new Float32BufferAttribute(pts, 3));
    this.orbit = new Line(
      og,
      new LineDashedMaterial({
        color: C(0x4fc3f7, 1.4),
        dashSize: 0.05,
        gapSize: 0.05,
        transparent: true,
        opacity: 0.5,
        toneMapped: false,
      }),
    );
    this.orbit.computeLineDistances();
    this.scene.add(this.orbit);
    const cr = new RingGeometry(0.9, 1, 64);
    cr.rotateX(-Math.PI / 2);
    this.charge = new Mesh(
      cr,
      new MeshBasicMaterial({
        color: C(0x7fd8ff, 3),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: AdditiveBlending,
      }),
    );
    this.scene.add(this.charge);
    this.chargeGlow = new Sprite(
      new SpriteMaterial({
        map: this.glow,
        color: C(0x7fd8ff, 3),
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.scene.add(this.chargeGlow);
    const bg = new PlaneGeometry(1, 1);
    bg.rotateX(-Math.PI / 2);
    bg.translate(0.5, 0, 0);
    this.beam = new Mesh(
      bg,
      new ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uColor: { value: C(0x6dffb0, 2.6) } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
          void main(){ float edge = 1.0 - abs(vUv.y - 0.5) * 2.0; float core = pow(edge, 3.0);
          float bands = 0.55 + 0.45 * sin(vUv.x * 40.0 + uTime * 14.0);
          gl_FragColor = vec4(uColor * (0.4 + bands * 0.6), core * (0.35 + 0.65 * bands)); }`,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
        side: DoubleSide,
      }),
    );
    this.beam.visible = false;
    this.scene.add(this.beam);
    const brg = new RingGeometry(0.94, 1, 72);
    brg.rotateX(-Math.PI / 2);
    this.beamRing = new Mesh(
      brg,
      new MeshBasicMaterial({
        color: C(0x6dffb0, 2.2),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        blending: AdditiveBlending,
      }),
    );
    this.beamRing.visible = false;
    this.scene.add(this.beamRing);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = bloomPass();
    this.bloom.enabled = quality.bloom;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
  }

  setRocks(state: GameState): void {
    this.scene.remove(this.rocks.group);
    this.rocks = new RockField(state.rocks);
    this.scene.add(this.rocks.group);
    if (this.veins) this.scene.remove(this.veins.mesh);
    this.veins = new Veins(state.rocks);
    this.scene.add(this.veins.mesh);
    if (this.ash) this.scene.remove(this.ash.group);
    this.ash = new AshClouds(state.clouds);
    this.scene.add(this.ash.group);
  }

  /** Swaps the player's model when the pilot changes ship or earns the gold livery. */
  private setShip(id: ShipId, gold: boolean): void {
    this.playerRoot.remove(this.player.root);
    this.player = buildPlayer(this.flameTex, id, gold);
    this.playerRoot.add(this.player.root);
    this.playerFlames = flamesIn(this.player.root);
    const [l, h, w] = this.player.shield ?? [34, 14, 30];
    this.shield.scale.set(l, h, w);
    this.playerShip = id;
    this.playerGold = gold;
    for (const e of this.escorts) this.scene.remove(e.model.root);
    this.escorts = [];
  }

  /** Escort drones around the ship: one model per drone of the state, eye toward its heading, halo spinning. */
  private syncEscorts(s: GameState, visible: boolean): void {
    while (this.escorts.length < s.escorts.length) {
      const model = buildEscort(this.flameTex, this.playerGold);
      this.scene.add(model.root);
      this.escorts.push({ model, flames: flamesIn(model.root), spin: model.root.getObjectByName("spin") });
    }
    while (this.escorts.length > s.escorts.length) {
      const e = this.escorts.pop();
      if (e) this.scene.remove(e.model.root);
    }
    this.escorts.forEach((e, i) => {
      const d = s.escorts[i];
      e.model.root.visible = visible;
      if (!visible) return;
      e.model.root.position.set(d.x, 8 + Math.sin(this.time * 2.4 + i * 2) * 1.2, d.y);
      e.model.root.rotation.y = -d.a;
      if (e.spin) e.spin.rotation.y = this.time * 2.6 + i * 1.3;
    });
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.bloom.enabled = q.bloom;
    this.resize(this.W, this.H);
  }

  resize(w: number, h: number): void {
    this.W = w;
    this.H = h;
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dpr);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const scale = (h * dpr) / (2 * Math.tan((FOV * Math.PI) / 360));
    for (const s of this.stars) (s.material as ShaderMaterial).uniforms.uScale.value = scale;
    this.particles.scale = scale;
  }

  shake(amount: number): void {
    this.shakeT = Math.min(14, this.shakeT + amount);
  }

  private baseDistance(): number {
    const aspect = this.W / this.H;
    const hVis = Math.sqrt(VIEW_AREA / aspect);
    return hVis / (2 * Math.tan((FOV * Math.PI) / 360)) / this.zoom;
  }

  /** World point (game x, y) to CSS pixels. */
  project(x: number, y: number, h = 0): { x: number; y: number; on: boolean } {
    this.tmp.set(x, h, y).project(this.camera);
    return { x: ((this.tmp.x + 1) / 2) * this.W, y: ((1 - this.tmp.y) / 2) * this.H, on: this.tmp.z < 1 };
  }

  /**
   * Screen angle from the screen's center toward a point of the play plane. Projecting the point itself fails once it
   * lies behind the camera (south of the view, far off): the projection flips. A short step toward it from the
   * point under the screen's center stays in front.
   */
  screenAngle(x: number, y: number): number {
    const o = this.pick(this.W / 2, this.H / 2) ?? { x: this.cam.x, y: this.cam.z };
    const d = Math.hypot(x - o.x, y - o.y) || 1;
    const a = this.project(o.x, o.y);
    const b = this.project(o.x + ((x - o.x) / d) * 50, o.y + ((y - o.y) / d) * 50);
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  /** CSS pixels to a point on the play plane. */
  pick(sx: number, sy: number): Vec | null {
    this.raycaster.setFromCamera(new Vector2((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1), this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.plane, this.tmp);
    return hit ? { x: hit.x, y: hit.z } : null;
  }

  /** Pixels per world unit around the camera target: HUD sizes follow it. */
  get scale(): number {
    const a = this.project(this.cam.x, this.cam.z);
    const b = this.project(this.cam.x + 100, this.cam.z);
    return Math.hypot(b.x - a.x, b.y - a.y) / 100;
  }

  events(evs: GameEvent[], s: GameState): void {
    const P = s.player;
    for (const e of evs) {
      switch (e.type) {
        case "fire":
          this.bursts.flash(e.x, 6, e.y, e.escort ? 9 : 16, this.playerGold ? 0xffd27a : 0x7fd8ff, 0.08);
          break;
        case "foeFire":
          this.bursts.flash(e.x + Math.cos(e.a) * 20, 6, e.y + Math.sin(e.a) * 20, 18, 0xff6a2a, 0.1);
          break;
        case "hit":
          if (e.onPlayer) {
            if (e.shield) this.shieldHit = 1;
            else this.sparks(e.x, e.y, 10, 0xff6a3a, 160);
            this.shake(e.shield ? 2 : 5);
          } else {
            this.sparks(e.x, e.y, e.crit ? 12 : 6, e.crit ? 0xffd27a : 0x9fe6ff, 140);
            this.bursts.flash(e.x, 5, e.y, e.crit ? 26 : 14, e.crit ? 0xffd27a : 0x9fe6ff, 0.1);
          }
          break;
        case "rockHit":
          this.sparks(e.x, e.y, 4, 0x8a8f98, 60);
          break;
        case "explode":
          this.explode(e.x, e.y, e.size, e.kind === "player" ? 0xffc46a : 0xff7a3a);
          this.shake((e.size * 6 * 300) / Math.max(300, Math.hypot(e.x - P.x, e.y - P.y)));
          break;
        case "levelUp":
          this.bursts.wave(P.x, P.y, 140, 0x4fc3f7, 0.9);
          this.sparks(P.x, P.y, 40, 0x6fe0ff, 200);
          break;
        case "promotion":
          this.bursts.wave(P.x, P.y, 220, 0xe9b65a, 1.3);
          this.bursts.flash(P.x, 10, P.y, 160, 0xffd27a, 0.6);
          this.sparks(P.x, P.y, 70, 0xffd27a, 260);
          break;
        case "jumpStart":
          this.bursts.flash(P.x, 8, P.y, 220, 0x9fe6ff, 0.4, 5);
          this.bursts.wave(P.x, P.y, 160, 0x7fd8ff, 0.6);
          this.bursts.light(P.x, P.y, 0x7fd8ff, 6000, 0.5);
          this.shake(6);
          break;
        case "jumpEnd":
          this.bursts.flash(P.x, 8, P.y, 260, 0x9fe6ff, 0.5, 5);
          this.bursts.wave(P.x, P.y, 200, 0x7fd8ff, 0.7);
          this.bursts.light(P.x, P.y, 0x7fd8ff, 6000, 0.6);
          this.shake(5);
          break;
        case "stationFire": {
          const a = Math.atan2(e.y2 - e.y1, e.x2 - e.x1);
          this.bursts.beam(e.x1 + Math.cos(a) * 64, e.y1 + Math.sin(a) * 64, e.x2, e.y2);
          this.sparks(e.x2, e.y2, 5, 0x9fe6ff, 120);
          break;
        }
        case "brood":
          this.sparks(e.x, e.y, 14, 0xb8ff3a, 110);
          this.bursts.flash(e.x, 10, e.y, 60, 0xb8ff3a, 0.25);
          break;
        case "bossPhase": {
          const q = s.foes.find((f) => f.id === e.id);
          if (!q) break;
          // The queen pulses venom green, Varek forge orange, the Hurlant crimson, the Watcher cyan.
          const hue =
            q.type === "varek"
              ? 0xff8a2a
              : q.type === "hurlant"
                ? 0xff2d6f
                : q.type === "watcher"
                  ? 0x7af7ff
                  : q.type === "other"
                    ? 0xc9b0ff
                    : 0xb8ff3a;
          if (e.phase === 3) {
            const pop = q.type === "varek" ? 0xffb35a : 0xff5ad8;
            this.bursts.wave(q.x, q.y, q.type === "varek" ? 200 : 120, pop, 0.5);
            this.bursts.flash(q.x, 14, q.y, 90, pop, 0.2);
          } else {
            this.bursts.wave(q.x, q.y, 260, hue, 1.1);
            this.bursts.flash(q.x, 14, q.y, 220, q.type === "varek" ? 0xffb35a : 0xd8ff6a, 0.45, 5);
            this.bursts.light(q.x, q.y, hue, 5000, 0.6);
            this.sparks(q.x, q.y, 50, hue, 240);
            this.shake(8);
          }
          break;
        }
        case "mineDone": {
          const hue = new Color(oreDef(e.ore).color).getHex();
          this.bursts.wave(e.x, e.y, 100, hue, 0.6);
          this.sparks(e.x, e.y, 22, hue, 150);
          break;
        }
        case "itemUse":
          if (e.id === "nanites") {
            this.bursts.wave(e.x, e.y, 90, 0x6dffb0, 0.8);
            this.sparks(e.x, e.y, 24, 0x9dffc8, 90);
          } else if (e.id === "cell") {
            this.bursts.flash(e.x, 8, e.y, 120, 0x4fc3f7, 0.45);
            this.bursts.wave(e.x, e.y, 110, 0x4fc3f7, 0.6);
          } else if (e.id === "overcharge") {
            this.bursts.flash(e.x, 8, e.y, 90, 0xffab40, 0.4);
            this.sparks(e.x, e.y, 20, 0xffc070, 140);
          } else {
            this.bursts.wave(e.x, e.y, EFFECTS.emp.radius, 0xc39bff, 0.6);
            this.bursts.flash(e.x, 10, e.y, 130, 0xc39bff, 0.3, 1.6);
            this.bursts.light(e.x, e.y, 0xc39bff, 3000, 0.5);
            this.shake(6);
          }
          break;
        case "salvageDone":
          this.bursts.wave(e.x, e.y, 120, 0x6dffb0, 0.7);
          this.sparks(e.x, e.y, 26, 0x9adfb4, 160);
          if (e.blackbox) this.bursts.flash(e.x, 14, e.y, 160, 0xe9b65a, 0.5);
          break;
        case "unlock":
          this.bursts.wave(P.x, P.y, 160, 0x6dffb0, 1);
          break;
        case "blink":
          this.sparks(e.x0, e.y0, 16, 0x9ff6ff, 120);
          this.bursts.flash(e.x0, 8, e.y0, 70, 0x7af7ff, 0.25);
          this.bursts.wave(e.x1, e.y1, 90, 0x7af7ff, 0.4);
          this.bursts.flash(e.x1, 8, e.y1, 90, 0xe0ffff, 0.3);
          break;
        case "relayOn":
          this.bursts.wave(e.x, e.y, 460, 0x4fc3f7, 1.4);
          this.bursts.flash(e.x, 40, e.y, 300, 0xbfe8ff, 0.5, 3);
          this.bursts.light(e.x, e.y, 0x4fc3f7, 5000, 0.8);
          break;
        case "raid":
          this.bursts.wave(e.x, e.y, 520, 0xff6a3a, 1.2);
          break;
        case "fiefTaken":
          this.bursts.wave(e.x, e.y, 520, 0x4fc3f7, 1.6);
          this.bursts.flash(e.x, 60, e.y, 320, 0xbfe8ff, 0.5, 3);
          this.bursts.light(e.x, e.y, 0x4fc3f7, 5000, 0.8);
          break;
        case "fiefSaved":
          this.bursts.wave(e.x, e.y, 520, 0xffd27a, 1.6);
          this.sparks(e.x, e.y, 50, 0xffd27a, 240);
          break;
        case "lightning":
          this.storm.bolt(e.x, e.y, e.rod);
          this.bursts.flash(e.x, e.rod ? 76 : 8, e.y, e.rod ? 110 : 170, 0xd8c0ff, 0.25, 3);
          if (e.rod) break;
          this.bursts.wave(e.x, e.y, STORM.radius * 1.3, 0xb07aff, 0.4);
          this.bursts.light(e.x, e.y, 0xc8a8ff, 4000, 0.3);
          this.sparks(e.x, e.y, 16, 0xe0d0ff, 200);
          if (Math.hypot(e.x - P.x, e.y - P.y) < 400) this.shake(4);
          break;
        case "stormRelic":
          this.bursts.wave(e.x, e.y, 340, 0xb07aff, 1.4);
          this.bursts.flash(e.x, 30, e.y, 220, 0xe8d8ff, 0.5, 3);
          this.sparks(e.x, e.y, 50, 0xd0b0ff, 220);
          break;
        case "weeklyWreck":
          this.bursts.wave(e.x, e.y, 380, 0xffd27a, 1.4);
          this.bursts.flash(e.x, 40, e.y, 260, 0xfff0c0, 0.5, 3);
          this.sparks(e.x, e.y, 50, 0xffd27a, 220);
          break;
        case "riftProbe":
          this.bursts.wave(e.x, e.y, 520, 0xffd27a, 1.6);
          this.bursts.flash(e.x, 40, e.y, 360, 0xfff0c0, 0.6, 4);
          this.bursts.light(e.x, e.y, 0xffd27a, 5000, 0.8);
          break;
        case "fragment":
          this.bursts.wave(e.x, e.y, 300, 0x7af7ff, 1.2);
          this.bursts.flash(e.x, 30, e.y, 150, 0xbff8ff, 0.4, 2);
          this.bursts.light(e.x, e.y, 0x7af7ff, 2500, 0.6);
          this.sparks(e.x, e.y, 40, 0xe8ffff, 220);
          this.shake(5);
          break;
        case "mirror":
          this.bursts.wave(e.x, e.y, e.step === "wave" ? 700 : 420, 0xc9b0ff, 1.5);
          this.bursts.flash(e.x, 40, e.y, 300, 0xefe6ff, 0.6, 3);
          this.bursts.light(e.x, e.y, 0xc9b0ff, 5000, 0.8);
          break;
        case "reflect":
          this.sparks(e.x, e.y, 4, 0xe6dcff, 140);
          break;
        case "lineRelay":
          this.bursts.wave(e.x, e.y, 480, 0xffb74d, 1.6);
          this.bursts.flash(e.x, 40, e.y, 380, 0xffe0b0, 0.7, 4);
          this.bursts.light(e.x, e.y, 0xffb74d, 5000, 0.8);
          this.sparks(e.x, e.y, 60, 0xffe0b0, 260);
          break;
        case "pulse":
          this.bursts.wave(e.x, e.y, e.r, 0xff2d6f, 0.8);
          this.bursts.flash(e.x, 10, e.y, 80, 0xff7aa0, 0.25);
          break;
        case "torpedo":
          this.bursts.flash(e.x, 8, e.y, 60, 0xff2d6f, 0.2);
          break;
        case "mineArm": {
          const m = s.foes.find((f) => f.id === e.id);
          if (m) this.bursts.flash(m.x, 8, m.y, 120, 0xff3b2a, 0.7, 3);
          break;
        }
        case "beacon":
          this.bursts.wave(e.x, e.y, 420, 0x5ff2d6, 1.6);
          this.bursts.flash(e.x, 40, e.y, 360, 0x9ffff0, 0.7, 4);
          this.bursts.light(e.x, e.y, 0x5ff2d6, 5000, 0.8);
          this.sparks(e.x, e.y, 60, 0x9ffff0, 260);
          break;
        case "cloak": {
          const f = s.foes.find((o) => o.id === e.id);
          if (f) {
            this.sparks(f.x, f.y, 14, 0xb07aff, 90);
            this.bursts.flash(f.x, 6, f.y, 50, 0xb07aff, 0.25);
          }
          break;
        }
        case "pickup":
          this.sparks(P.x, P.y, 4, e.kind === "xp" ? 0x6fe0ff : e.kind === "part" ? 0x9adfb4 : 0xffd27a, 60);
          break;
        case "discover":
          this.bursts.wave(P.x, P.y, 180, 0xe9b65a, 1);
          break;
        default:
          break;
      }
    }
  }

  private sparks(x: number, y: number, n: number, color: number, speed: number): void {
    const c = C(color, 2.2);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      this.particles.emit(
        x,
        4,
        y,
        Math.cos(a) * s,
        (Math.random() - 0.3) * s * 0.4,
        Math.sin(a) * s,
        0.25 + Math.random() * 0.45,
        2 + Math.random() * 2.5,
        c,
        -2,
        2.6,
      );
    }
  }

  private explode(x: number, y: number, size: number, color: number): void {
    this.bursts.flash(x, 10, y, 60 * size, 0xffe2b0, 0.22, 3.5);
    this.bursts.flash(x, 8, y, 110 * size, color, 0.5, 1.6);
    this.bursts.wave(x, y, 60 * size, color, 0.6 + size * 0.15);
    this.bursts.light(x, y, color, 1400 * size, 0.45);
    const hot = C(color, 2.6);
    const ember = C(0xff4a1a, 1.6);
    const smoke = C(0x2a2a30, 0.8);
    for (let i = 0; i < 40 * size; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 240 * (0.2 + Math.random()) * (0.7 + size * 0.3);
      this.particles.emit(
        x,
        6,
        y,
        Math.cos(a) * s,
        (Math.random() - 0.2) * 80,
        Math.sin(a) * s,
        0.4 + Math.random() * 0.8,
        2.5 + Math.random() * 3,
        Math.random() < 0.5 ? hot : ember,
        -1,
        2.2,
      );
    }
    for (let i = 0; i < 14 * size; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 60 * Math.random() * size;
      this.particles.emit(
        x,
        6,
        y,
        Math.cos(a) * s,
        10,
        Math.sin(a) * s,
        0.9 + Math.random() * 0.9,
        10 + Math.random() * 10 * size,
        smoke,
        18,
        1.2,
      );
    }
  }

  private foeKey(f: Foe): FoeModelKey {
    if (
      f.type === "queen" ||
      f.type === "varek" ||
      f.type === "pylon" ||
      f.type === "hurlant" ||
      f.type === "mine" ||
      f.type === "sentinel" ||
      f.type === "watcher" ||
      f.type === "double" ||
      f.type === "prism" ||
      f.type === "other"
    )
      return f.type;
    if (f.type === "shard") return f.mode === 1 ? "splinter" : f.elite ? "shardElite" : "shard";
    if (f.type === "wraith") return f.elite ? "wraithElite" : "wraith";
    if (f.type === "lancer") return f.elite ? "lancerElite" : "lancer";
    if (f.type === "bomber") return f.elite ? "bomberElite" : "bomber";
    if (f.type === "jammer") return f.elite ? "jammerElite" : "jammer";
    if (f.boss) return "boss";
    if (f.type === "drone") return f.elite ? "droneElite" : "drone";
    if (f.type === "swarm") return f.elite ? "swarmElite" : "swarm";
    if (f.type === "stalker") return f.elite ? "stalkerElite" : "stalker";
    if (f.type === "frigate") return f.elite ? "frigateElite" : "frigate";
    if (f.type === "turret" || f.type === "nest") return f.type;
    return f.elite ? "raiderElite" : "raider";
  }

  private copyOf(ship: ShipId): Object3D {
    let m = this.copies.get(ship);
    if (!m) {
      m = buildPlayer(this.flameTex, ship);
      this.copies.set(ship, m);
    }
    return m.root;
  }

  private syncFoes(s: GameState, dt: number): void {
    const seen = new Set<number>();
    for (const f of s.foes) {
      seen.add(f.id);
      let v = this.foes.get(f.id);
      if (!v) {
        const key = this.foeKey(f);
        const obj = new Group();
        const model = f.ship
          ? reflectModel(this.copyOf(f.ship), f.type === "other" || !!f.decoy)
          : this.templates[key].root.clone();
        const fadeMats: Material[] = [];
        if (f.type === "stalker" || f.type === "varek" || f.type === "mine" || f.type === "wraith")
          model.traverse((c) => {
            if (!(c instanceof Mesh) || c.name === "flame") return;
            const m = (c.material as Material).clone();
            m.transparent = true;
            c.material = m;
            fadeMats.push(m);
          });
        if (f.rover) model.scale.multiplyScalar(ROVERS.scale);
        obj.add(model);
        const hit = new Sprite(
          new SpriteMaterial({
            map: this.glow,
            color: C(0xffffff, 0.9),
            blending: AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
            opacity: 0,
          }),
        );
        // Capped: on the biggest bosses a full-size flash would veil the whole fight.
        hit.scale.setScalar(Math.min(110, foeRadius(f) * 2.2));
        hit.position.y = 8;
        obj.add(hit);
        this.scene.add(obj);
        v = {
          obj,
          flames: flamesIn(obj),
          key,
          roll: 0,
          prevA: f.a,
          hit,
          head: obj.getObjectByName("head") ?? null,
          base: obj.children[0].scale.x,
          fadeMats,
          fade: f.cloaked ? 0.06 : 1,
        };
        this.foes.set(f.id, v);
      }
      const av = (f.a - v.prevA) / Math.max(dt, 1e-4);
      v.prevA = f.a;
      const banks = f.type === "raider" || f.type === "swarm" || !!f.ship;
      v.roll += (clamp(banks ? av * 0.4 : 0, -0.5, 0.5) - v.roll) * Math.min(1, 6 * dt);
      const model = v.obj.children[0];
      if (f.type === "turret") {
        v.obj.position.set(f.x, -4, f.y);
        v.obj.rotation.set(0, f.id * 1.7, 0);
        if (v.head) v.head.rotation.y = -f.a - f.id * 1.7;
      } else if (f.type === "pylon" || f.type === "sentinel" || f.type === "prism") {
        v.obj.position.set(f.x, -6, f.y);
        v.obj.rotation.set(0, f.type === "sentinel" ? -f.wander : -f.a, 0);
      } else if (f.type === "nest") {
        v.obj.position.set(f.x, -6, f.y);
        v.obj.rotation.set(0, -f.a, 0);
        const pulse = 1 + Math.sin(this.time * 2.2 + f.id) * 0.05;
        model.scale.set(v.base, v.base * pulse, v.base);
      } else {
        const big = f.type === "queen" || f.type === "varek" || f.type === "watcher";
        const hover = big ? Math.sin(this.time * 1.1) * 4 + 6 : Math.sin(this.time * 2 + f.id) * 1.5;
        v.obj.position.set(f.x, hover, f.y);
        v.obj.rotation.set(0, -f.a, 0);
        model.rotation.x = v.roll;
      }
      (v.hit.material as SpriteMaterial).opacity = f.hitT / 0.12;
      if (v.fadeMats.length) {
        // A cloaked foe is a faint ripple; it shimmers back in when it shows itself.
        // A wraith is always half there, flickering.
        const full = f.type === "wraith" ? 0.62 + 0.12 * Math.sin(this.time * 7 + f.id) : 1;
        v.fade += ((f.cloaked ? 0.06 : full) - v.fade) * Math.min(1, 7 * dt);
        const o = v.fade + (f.cloaked ? Math.sin(this.time * 9 + f.id) * 0.03 : 0);
        for (const m of v.fadeMats) m.opacity = o;
      }
      const shown = v.fade > 0.5;
      this.flames(v.flames, f.type === "drone" || !shown ? 0 : Math.min(1, Math.hypot(f.vx, f.vy) / 120));
      // The false one of the pair burns no fuel: the only way to tell it apart.
      for (const fl of v.flames) fl.visible = shown && fl.visible && !f.decoy;
    }
    for (const [id, v] of this.foes) {
      if (seen.has(id)) continue;
      this.scene.remove(v.obj);
      (v.hit.material as SpriteMaterial).dispose();
      this.foes.delete(id);
    }
  }

  private flames(list: Mesh[], thr: number): void {
    for (const m of list) {
      const r = m.userData.r as number;
      const fl = 0.85 + Math.random() * 0.3;
      m.scale.set(r * (1.2 + thr * 6) * fl, 1, r * (1.5 + thr * 0.5));
      m.visible = thr > 0.02 || r > 0;
    }
  }

  private syncLoot(s: GameState): void {
    const seen = new Set<number>();
    for (const o of s.loot) {
      seen.add(o.id);
      let m = this.loot.get(o.id);
      if (!m) {
        const g = new Group();
        g.add(new Mesh(this.lootGeo[o.kind], this.lootMat[o.kind]));
        const glow = new Sprite(
          new SpriteMaterial({
            map: this.glow,
            color: o.kind === "xp" ? C(0x4fc3f7, 2) : o.kind === "part" ? C(0x6dffb0, 1.4) : C(0xe9b65a, 1.4),
            blending: AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        glow.scale.setScalar(o.kind === "xp" ? 22 : 18);
        g.add(glow);
        this.scene.add(g);
        m = g;
        this.loot.set(o.id, g);
      }
      m.position.set(o.x, 4 + Math.sin(this.time * 4 + o.id) * 1.5, o.y);
      m.children[0].rotation.set(this.time * 2 + o.id, this.time * 3, 0);
    }
    for (const [id, m] of this.loot) {
      if (seen.has(id)) continue;
      this.scene.remove(m);
      this.loot.delete(id);
    }
  }

  private syncPlayer(s: GameState, dt: number): void {
    const P = s.player;
    const gold = gradeAt(s.progress.level) >= LIVERY_GRADE;
    if (s.progress.ship !== this.playerShip || gold !== this.playerGold) this.setShip(s.progress.ship, gold);
    const visible = P.dead <= 0 && !P.docked;
    this.syncEscorts(s, visible);
    this.playerRoot.visible = visible;
    if (!visible) return;
    const av = (P.a - this.playerPrevA) / Math.max(dt, 1e-4);
    this.playerPrevA = P.a;
    const wrapped = Math.abs(av) > 20 ? 0 : av;
    this.playerRoll += (clamp(wrapped * 0.45, -0.55, 0.55) - this.playerRoll) * Math.min(1, 5 * dt);
    this.playerRoot.position.set(P.x, Math.sin(this.time * 1.6) * 0.8, P.y);
    this.playerRoot.rotation.y = -P.a;
    this.player.root.rotation.x = this.playerRoll;
    for (const t of this.player.turrets ?? []) t.rotation.y = -(P.turretA - P.a);
    this.boostGlow += ((P.boosting ? 1 : 0) - this.boostGlow) * Math.min(1, 6 * dt);
    this.flames(this.playerFlames, P.thr * (1 + this.boostGlow * 1.6));
    this.shieldHit = Math.max(0, this.shieldHit - dt * 2.5);
    (this.shield.material as ShaderMaterial).uniforms.uHit.value = this.shieldHit * 0.7;
    this.shield.visible = P.shield > 0;
    const puffs = this.boostGlow > 0.5 ? 2 : 1;
    for (let n = 0; n < puffs; n++)
      if (P.thr > 0.05 && Math.random() < P.thr + this.boostGlow) {
        for (const fl of this.playerFlames) {
          this.tmp.copy(fl.position);
          this.player.root.localToWorld(this.tmp);
          const back = -P.a;
          this.particles.emit(
            this.tmp.x,
            this.tmp.y,
            this.tmp.z,
            -Math.cos(-back) * 40 + P.vx * 0.3,
            0,
            -Math.sin(-back) * 40 + P.vy * 0.3,
            0.35,
            2.2 + this.boostGlow * 2,
            this.boostGlow > 0.5 ? C(0xffd27a, 2.2) : C(0x6fd0ff, 1.4),
            3 + this.boostGlow * 3,
            2,
          );
        }
      }
    const hullRatio = P.hull / maxHull(s.progress);
    if (hullRatio < 0.35 && Math.random() < (0.35 - hullRatio) * 3) {
      this.particles.emit(
        P.x,
        8,
        P.y,
        (Math.random() - 0.5) * 20,
        12,
        (Math.random() - 0.5) * 20,
        1.1,
        5,
        C(0x3a3a40, 0.9),
        10,
        1,
      );
      if (Math.random() < 0.3) this.sparks(P.x, P.y, 2, 0xff8a3a, 80);
    }
  }

  private syncMarkers(s: GameState): void {
    const P = s.player;
    const showDest = !!s.dest && !s.order && !s.jump && !s.steering && P.dead <= 0 && !P.docked;
    this.destRing.visible = showDest;
    if (showDest && s.dest) {
      this.destRing.position.set(s.dest.x, 1, s.dest.y);
      this.destRing.scale.setScalar(1 + Math.sin(this.time * 5) * 0.12);
    }
    const target = s.order ? s.foes.find((f) => f.id === s.order?.target) : undefined;
    this.orbit.visible = !!target && s.order?.type !== "approach";
    if (target && s.order) {
      const r = s.order.type === "orbit" ? PLAYER.orbitRange : PLAYER.keepRange;
      this.orbit.position.set(target.x, 1, target.y);
      this.orbit.scale.set(r, 1, r);
      const m = this.orbit.material as LineDashedMaterial;
      m.dashSize = 12 / r;
      m.gapSize = 10 / r;
    }
    const near = nearestStation(s);
    this.dockRing.position.set(near.st.at.x, 1, near.st.at.y);
    this.dockRing.visible = !P.docked && P.dead <= 0 && near.d < near.st.dock + 440;
    this.dockRing.scale.setScalar(near.st.dock / STATION_RULES.dockRadius);
    (this.dockRing.material as MeshBasicMaterial).opacity =
      0.18 + 0.12 * Math.sin(this.time * 3) + (s.dockOnArrival ? 0.25 : 0);
    const j = s.jump;
    const charging = !!j && j.phase === "charge";
    this.charge.visible = charging;
    this.chargeGlow.visible = !!j && j.phase !== "exit";
    if (j) {
      const k = Math.min(1, j.t / 3);
      this.charge.position.set(P.x, 2, P.y);
      this.charge.scale.setScalar(70 - 40 * k + Math.sin(this.time * 30) * 1.5);
      (this.charge.material as MeshBasicMaterial).opacity = 0.3 + 0.7 * k;
      this.chargeGlow.position.set(P.x, 8, P.y);
      this.chargeGlow.scale.setScalar(charging ? 30 + 60 * k : 90);
      (this.chargeGlow.material as SpriteMaterial).opacity = charging ? k : 0.8;
    }
    const sv = s.salvage;
    const wreck = sv ? s.rocks[sv.rock] : undefined;
    this.beamRing.visible = !!wreck && P.dead <= 0 && !P.docked;
    this.beam.visible = !!wreck && !!sv?.active && P.dead <= 0 && !P.docked;
    if (wreck && sv) {
      const rr = rockRadius(wreck) + 8;
      const k = sv.active ? sv.t / salvageTime(wreck) : 0;
      this.beamRing.position.set(wreck.x, 2, wreck.y);
      this.beamRing.scale.setScalar(rr * (1 + Math.sin(this.time * 4) * 0.03));
      (this.beamRing.material as MeshBasicMaterial).opacity = sv.active ? 0.35 + 0.5 * k : 0.25;
      // The mining laser takes the color of the ore; the salvage beam stays green.
      const hue = sv.mine ? new Color(oreDef(rockOre(wreck)).color).getHex() : 0x6dffb0;
      (this.beamRing.material as MeshBasicMaterial).color.copy(C(hue, 2.2));
      (this.beam.material as ShaderMaterial).uniforms.uColor.value.copy(C(hue, 2.6));
      if (sv.active) {
        const dx = wreck.x - P.x;
        const dy = wreck.y - P.y;
        const len = Math.hypot(dx, dy);
        const a = Math.atan2(dy, dx);
        this.beam.position.set(P.x, 5, P.y);
        this.beam.rotation.set(0, -a, 0);
        this.beam.scale.set(Math.max(1, len - rockRadius(wreck) * 0.6), 1, 9 + Math.sin(this.time * 9) * 1.5);
        (this.beam.material as ShaderMaterial).uniforms.uTime.value = this.time;
        if (Math.random() < 0.8) {
          const ex = wreck.x - (dx / len) * rockRadius(wreck) * 0.7 + (Math.random() - 0.5) * 20;
          const ey = wreck.y - (dy / len) * rockRadius(wreck) * 0.7 + (Math.random() - 0.5) * 20;
          const sp = 90 + Math.random() * 60;
          this.particles.emit(
            ex,
            5,
            ey,
            (-dx / len) * sp,
            0,
            (-dy / len) * sp,
            Math.min(1.2, len / sp),
            2 + Math.random() * 1.5,
            sv.mine
              ? C(new Color(oreDef(rockOre(wreck)).color).getHex(), 2)
              : Math.random() < 0.6
                ? C(0x6dffb0, 2)
                : C(0xffd27a, 1.8),
            0,
            1,
          );
        }
      }
    }
  }

  private syncScenery(s: GameState, dt: number): void {
    this.station.ring.rotation.y += dt * 0.05;
    this.station.beacons.forEach((b, i) => {
      b.visible = Math.sin(this.time * 2.4 + i * 1.7) > 0.2;
    });
    const online = s.progress.questIndex > 2;
    const st = this.relay.status.material as SpriteMaterial;
    st.color.copy(online ? C(0x4fc3f7, 3) : C(0xff3b2a, 3));
    this.relay.status.visible = online || Math.sin(this.time * 5) > 0;
    this.relay.dish.rotation.y += dt * (online ? 0.4 : 0.05);
    this.outpost.dish.rotation.y += dt * 0.5;
    this.outpost.beacons.forEach((b, i) => {
      b.visible = Math.sin(this.time * 2 + i * 2.1) > 0;
    });
    this.vigilant.lights.forEach((l, i) => {
      l.visible = Math.sin(this.time * (1.3 + i * 0.4) + i) > 0.5;
    });
    this.hive.rotation.y += dt * 0.02;
    this.city.rings[0].rotation.y += dt * 0.12;
    this.city.rings[1].rotation.y -= dt * 0.35;
    this.city.lights.forEach((l, i) => {
      if (i < 8) l.visible = Math.sin(this.time * 1.8 + i * 0.8) > -0.3;
    });
    this.traffic.update(this.time, this.cam.x, this.cam.z);
    this.billboards.update(this.time, this.cam.x, this.cam.z);
    this.showroom.update(this.time, this.camera.position, s.player.x, s.player.y);
    this.fadeSpire(s);
    this.ash?.update(dt, this.cam.x, this.cam.z);
    const lit = beaconsLit(s.progress);
    this.beacons.forEach((b, i) => {
      const on = i < lit;
      b.lamp.visible = on;
      b.beam.visible = on;
      (b.beam.material as SpriteMaterial).opacity = 0.7 + 0.3 * Math.sin(this.time * 1.5 + i);
      b.dim.visible = !on && Math.sin(this.time * 2 + i) > 0.3;
      b.ring.rotation.y += dt * (on ? 0.9 : 0.04);
    });
    this.forge.dome.visible = !missionDone(s.progress, "3.5");
    (this.forge.dome.material as ShaderMaterial).uniforms.uTime.value = this.time;
    this.forge.vents.forEach((v, i) => {
      (v.material as SpriteMaterial).opacity = 0.55 + 0.45 * Math.sin(this.time * 2.6 + i * 1.3);
    });
    const far = clamp((Math.hypot(this.cam.x, this.cam.z) - 7200) / 2400, 0, 1);
    const frontier = clamp((Math.hypot(this.cam.x, this.cam.z) - 15000) / 2500, 0, 1);
    const abyss = clamp((Math.hypot(this.cam.x, this.cam.z) - 25000) / 2500, 0, 1);
    (this.nebula.material as MeshBasicMaterial).color
      .copy(this.nebulaBase)
      .lerp(this.nebulaAsh, far)
      .lerp(this.nebulaFrontier, frontier)
      .lerp(this.nebulaAbyss, abyss);
    // The backdrop is far below and only 56 000 u wide: it drifts with the camera, slower (parallax), so that its
    // edge never shows, out to the rim of the system (38 000 u).
    this.nebula.position.x = this.cam.x * 0.6;
    this.nebula.position.z = this.cam.z * 0.6;
    this.phare.beam.rotation.y += dt * 0.7;
    this.phare.lamp.visible = Math.sin(this.time * 1.4) > -0.6;
    const probed = riftsProbed(s.progress);
    this.rifts.forEach((r, i) => {
      const near = Math.hypot(r.group.position.x - this.cam.x, r.group.position.z - this.cam.z) < 3000;
      r.group.visible = near;
      if (near) animateRift(r, dt, i < probed);
    });
    const taken = fragmentsTaken(s.progress);
    this.fragments.forEach((f, i) => {
      f.group.visible = i >= taken;
      f.core.rotation.y += dt * 0.8;
      f.group.position.y = 6 + Math.sin(this.time * 1.6 + i) * 4;
    });
    this.mirror.update(s, this.time, this.cam.x, this.cam.z);
    this.well.veil.visible = !missionDone(s.progress, "5.5");
    (this.well.veil.material as ShaderMaterial).uniforms.uTime.value = this.time;
    const beams: { x: number; y: number; a: number; len: number; width: number }[] = [];
    for (const f of s.foes) for (const b of beamsOf(f)) beams.push({ x: f.x, y: f.y, ...b });
    this.beams.set(beams, this.time);
    this.citadel.ring.rotation.y += dt * 0.06;
    this.citadel.lights.forEach((l, i) => {
      if (i < 6) l.visible = Math.sin(this.time * 2.2 + i * 1.1) > -0.2;
    });
    const held = relaysHeld(s.progress);
    const holding = activeMission(s.progress)?.kind === "hold" ? held : -1;
    this.relays.forEach((r, i) => {
      const on = i < held;
      const current = i === holding;
      r.lamp.visible = on || (current && Math.sin(this.time * 4) > 0);
      r.field.visible = on || current;
      r.field.scale.setScalar(current ? 1 + 0.015 * Math.sin(this.time * 3) : 1);
      r.pylons.rotation.y += dt * (on ? 0.6 : current ? 0.25 : 0.03);
    });
    for (const d of this.post.drills) d.rotation.x += dt * 3;
    this.post.lights.forEach((l, i) => {
      l.visible = Math.sin(this.time * 2 + i * 1.3) > -0.4;
    });
    this.westRelays.forEach((r, i) => {
      const { dest } = REGIONS[i];
      const on = s.progress.known[dest];
      const waking = s.relay?.dest === dest;
      for (const o of r.lit) o.visible = on || (waking && Math.sin(this.time * 14) > 0);
      r.dim.visible = !on && !waking && Math.sin(this.time * 2) > 0.2;
      r.ring.rotation.y += dt * (on ? 0.35 : waking ? 0.2 : 0);
    });
    updateGraveyard(this.graveyard, this.time, this.cam.x, this.cam.z, weeklyWreck(s));
    updateFiefs(this.fiefs, s, this.time, this.cam.x, this.cam.z);
    this.storm.update(s, dt, this.time, this.cam.x, this.cam.z);
    for (const p of this.planets) p.body.rotateY(dt * 0.006);
    const emptied = (i: number) => (s.salvaged.get(i) ?? 0) > s.time;
    this.rocks.update(this.time, this.cam.x, this.cam.z, emptied);
    this.veins?.update(emptied);
    const u = (this.dust.material as ShaderMaterial).uniforms;
    const r = Math.hypot(this.cam.x, this.cam.z);
    u.uFade.value = clamp((r - 2700) / 900, 0, 1);
    u.uCam.value.set(this.cam.x, 0, this.cam.z);
    u.uTime.value = this.time;
  }

  private syncCamera(s: GameState, dt: number): void {
    const P = s.player;
    const jumping = !!s.jump && s.jump.phase === "jump";
    const docked = P.docked;
    const port = stationDef(s.port).at;
    // In a boss fight the frame widens and leans toward the boss, so both ships stay in view.
    const boss = docked || jumping ? undefined : s.foes.find((f) => f.boss && f.aggro && !f.cloaked);
    const bd = boss ? Math.hypot(boss.x - P.x, boss.y - P.y) : Infinity;
    const lean = bd < 900 ? 0.5 : 0;
    this.bossFrame += ((lean > 0 ? 1 : 0) - this.bossFrame) * Math.min(1, 1.5 * dt);
    const bx = boss && lean ? (boss.x - P.x) * lean * this.bossFrame : 0;
    const bz = boss && lean ? (boss.y - P.y) * lean * this.bossFrame : 0;
    const tx = docked ? port.x : P.x + (jumping ? 0 : P.vx * 0.4) + bx;
    const tz = docked ? port.y : P.y + (jumping ? 0 : P.vy * 0.4) + bz;
    const k = jumping ? 1 : Math.min(1, 3 * dt);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.z += (tz - this.cam.z) * k;
    const want = this.baseDistance() * (docked ? (stationDef(s.port).city ? 2.4 : 1.5) : 1 + 0.3 * this.bossFrame);
    this.D += (want - this.D) * Math.min(1, 4 * dt);
    if (docked) this.az += dt * 0.08;
    else this.az += (Math.round(this.az / (Math.PI * 2)) * Math.PI * 2 - this.az) * Math.min(1, 2 * dt);
    const fovWant = jumping ? 52 : FOV;
    this.fov += (fovWant - this.fov) * Math.min(1, 3 * dt);
    this.camera.fov = this.fov;
    this.camera.updateProjectionMatrix();
    this.shakeT = Math.max(0, this.shakeT - dt * 30);
    const sh = this.shakeT * 0.6;
    const ox = (Math.random() - 0.5) * sh;
    const oz = (Math.random() - 0.5) * sh;
    const tilt = docked ? TILT + 0.25 : TILT;
    this.camera.position.set(
      this.cam.x + Math.sin(this.az) * this.D * Math.sin(tilt) + ox,
      this.D * Math.cos(tilt),
      this.cam.z + Math.cos(this.az) * this.D * Math.sin(tilt) + oz,
    );
    this.camera.lookAt(this.cam.x + ox, 0, this.cam.z + oz);
    this.sun.position.set(this.cam.x * 0.4 - 9000, -8200, this.cam.z * 0.4 - 7600);
    // Planets follow the camera most of the way: a far backdrop that drifts slowly, never under the ship.
    for (const p of this.planets)
      p.group.position.set(p.base.x + this.cam.x * 0.92, p.base.y, p.base.z + this.cam.z * 0.92);
    this.bloom.strength = BLOOM + (jumping ? 0.4 : 0);
  }

  /** The Lumen spire rises toward the camera: it turns see-through while the ship flies under it. */
  private fadeSpire(s: GameState): void {
    const sp = this.city.spire;
    const cam = this.camera.position;
    const o = Math.min(
      coverFade(cam, sp.at.x, sp.at.y, 60, 150, s.player.x, s.player.y, 0.03),
      coverFade(cam, sp.at.x, sp.at.y, 150, 90, s.player.x, s.player.y, 0.03),
      coverFade(cam, sp.at.x, sp.at.y, 200, 30, s.player.x, s.player.y, 0.03),
    );
    const see = o < 0.99;
    sp.crown.opacity = o * o;
    for (const m of sp.mats) {
      if (m.transparent !== see) {
        m.transparent = see;
        m.needsUpdate = true;
      }
      m.opacity = o;
    }
  }

  /** Draw calls and triangles of the last frame, all passes together. */
  drawStats(): { calls: number; triangles: number } {
    const r = this.renderer.info.render;
    return { calls: r.calls, triangles: r.triangles };
  }

  render(s: GameState, dt: number): void {
    this.renderer.info.reset();
    this.time += dt;
    this.syncCamera(s, dt);
    this.syncPlayer(s, dt);
    this.syncFoes(s, dt);
    this.syncLoot(s);
    this.syncMarkers(s);
    this.syncScenery(s, dt);
    this.incidents.sync(s, this.time);
    this.explore.sync(s, this.time);
    this.bolts.set(s.bolts);
    this.particles.update(dt);
    this.bursts.update(dt);
    const P = s.player;
    this.speed.update(!!s.jump && s.jump.phase === "jump", P.x, P.y, P.a, Math.hypot(P.vx, P.vy), this.time);
    for (const st of this.stars) {
      const u = (st.material as ShaderMaterial).uniforms;
      u.uCam.value.set(this.cam.x, 0, this.cam.z);
      u.uTime.value = this.time;
    }
    this.composer.render(dt);
  }
}
