import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
} from "three";
import { CONTRACTS, INCIDENTS } from "../data/contracts.ts";
import type { GameState } from "../game/state.ts";
import { buildFreighter } from "./lumen.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);

function glowSprite(glow: Texture, color: Color, size: number): Sprite {
  const s = new Sprite(
    new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  s.scale.setScalar(size);
  return s;
}

function flatRing(inner: number, outer: number, color: Color, opacity: number): Mesh {
  const m = new Mesh(
    new RingGeometry(inner, outer, 72),
    new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

/**
 * Props of the repeatable content: the freighter in distress and its beacon, the derelict cache, and the survey
 * point of a contract. Drawn from the state each frame; nothing here is simulated.
 */
export class IncidentProps {
  readonly group = new Group();
  private freighter: Group;
  private beacon: Sprite;
  private cache = new Group();
  private cacheLight: Sprite;
  private cacheRing: Mesh;
  private survey = new Group();
  private surveyRing: Mesh;
  private surveyPillar: Mesh;

  constructor(glow: Texture, flameTex: Texture) {
    this.freighter = buildFreighter(flameTex);
    this.beacon = glowSprite(glow, hdr(0xff5a3a, 2.2), 46);
    this.beacon.position.set(0, 18, 0);
    const holder = new Group();
    holder.add(this.freighter, this.beacon);
    this.freighter = holder;
    const crate = new MeshStandardMaterial({ color: 0x4a5260, roughness: 0.75, metalness: 0.35 });
    const stripe = new MeshStandardMaterial({
      color: 0x2a1a08,
      emissive: 0xffab40,
      emissiveIntensity: 0.6,
      roughness: 0.6,
    });
    const box = new Mesh(new BoxGeometry(26, 14, 18), crate);
    box.position.y = 7;
    const band = new Mesh(new BoxGeometry(27, 3, 19), stripe);
    band.position.y = 9;
    const lid = new Mesh(new BoxGeometry(18, 3, 12), crate);
    lid.position.y = 15.5;
    this.cache.add(box, band, lid);
    this.cacheLight = glowSprite(glow, hdr(0xffab40, 1.8), 34);
    this.cacheLight.position.y = 22;
    this.cacheRing = flatRing(INCIDENTS.cache.open - 3, INCIDENTS.cache.open, hdr(0xffab40, 1.2), 0.4);
    this.cacheRing.position.y = 1;
    this.cache.add(this.cacheLight, this.cacheRing);
    const R = CONTRACTS.survey.radius;
    this.surveyRing = flatRing(R - 4, R, hdr(0xc39bff, 1.3), 0.45);
    this.surveyPillar = new Mesh(
      new CylinderGeometry(5, 9, 120, 12, 1, true),
      new MeshBasicMaterial({
        color: hdr(0xc39bff, 1.1),
        transparent: true,
        opacity: 0.25,
        side: DoubleSide,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    );
    this.surveyPillar.position.y = 60;
    this.survey.add(this.surveyRing, this.surveyPillar, glowSprite(glow, hdr(0xc39bff, 1.4), 40));
    this.group.add(this.freighter, this.cache, this.survey);
  }

  sync(s: GameState, time: number): void {
    const inc = s.incident;
    const live = s.player.dead <= 0 && !s.player.docked;
    this.freighter.visible = live && inc?.kind === "distress";
    this.cache.visible = live && inc?.kind === "cache";
    if (inc && this.freighter.visible) {
      // The freighter drifts, nose down, its distress beacon blinking.
      this.freighter.position.set(inc.x, 4, inc.y);
      this.freighter.rotation.y = 0.6 + time * 0.05;
      this.beacon.visible = Math.sin(time * 7) > 0;
    }
    if (inc && this.cache.visible) {
      this.cache.position.set(inc.x, 0, inc.y);
      this.cache.rotation.y = time * 0.4;
      (this.cacheLight.material as SpriteMaterial).opacity = 0.55 + 0.45 * Math.sin(time * 4);
      (this.cacheRing.material as MeshBasicMaterial).opacity = 0.3 + 0.15 * Math.sin(time * 3);
    }
    const c = s.progress.contract;
    const q = c?.kind === "survey" ? c.points?.[c.progress] : undefined;
    this.survey.visible = live && !!q;
    if (q) {
      this.survey.position.set(q.x, 0, q.y);
      this.surveyRing.scale.setScalar(1 + Math.sin(time * 2.5) * 0.04);
      this.surveyPillar.rotation.y = time;
    }
  }
}
