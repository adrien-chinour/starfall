import {
  AdditiveBlending,
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  Sprite,
  SpriteMaterial,
  type Texture,
  TorusGeometry,
} from "three";
import { EXPLORE, type SiteKind } from "../data/exploration.ts";
import { openSites, siteFuzz } from "../game/exploration.ts";
import type { GameState } from "../game/state.ts";

const hdr = (hex: number, k: number) => new Color(hex).multiplyScalar(k);
const TEAL = 0x5ff2d6;

function glowSprite(glow: Texture, color: Color, size: number): Sprite {
  const s = new Sprite(
    new SpriteMaterial({ map: glow, color, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  s.scale.setScalar(size);
  return s;
}

function flatRing(inner: number, outer: number, color: Color, opacity: number): Mesh {
  const m = new Mesh(
    new RingGeometry(inner, outer, 64),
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

/** A relic: a slab of dark stone around a floating crystal. */
function relic(glow: Texture): Group {
  const g = new Group();
  const stone = new MeshStandardMaterial({ color: 0x2a2f3a, roughness: 0.9, metalness: 0.1 });
  for (const [x, z, h, r] of [
    [-16, 0, 26, 0.2],
    [16, 0, 22, -0.25],
    [0, -14, 18, 0.1],
  ] as const) {
    const m = new Mesh(new BoxGeometry(8, h, 8), stone);
    m.position.set(x, h / 2, z);
    m.rotation.z = r;
    g.add(m);
  }
  const crystal = new Mesh(
    new OctahedronGeometry(9, 0),
    new MeshStandardMaterial({ color: 0x0e3a36, emissive: TEAL, emissiveIntensity: 0.9, roughness: 0.4 }),
  );
  crystal.name = "spin";
  crystal.position.y = 30;
  crystal.scale.y = 1.6;
  g.add(crystal, glowSprite(glow, hdr(TEAL, 1.1), 50));
  g.children[g.children.length - 1].position.y = 30;
  return g;
}

/** A smugglers' stash: crates strapped together, a red lamp. */
function stash(glow: Texture): Group {
  const g = new Group();
  const crate = new MeshStandardMaterial({ color: 0x5a4632, roughness: 0.85, metalness: 0.2 });
  const strap = new MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
  for (const [x, z, s] of [
    [-12, -6, 16],
    [10, -8, 14],
    [0, 10, 18],
    [-2, -2, 12],
  ] as const) {
    const b = new Mesh(new BoxGeometry(s, s * 0.7, s), crate);
    b.position.set(x, (s * 0.7) / 2 + (s === 12 ? 12 : 0), z);
    b.rotation.y = x * 0.05;
    const band = new Mesh(new BoxGeometry(s + 0.5, 1.6, s + 0.5), strap);
    band.position.copy(b.position);
    band.rotation.copy(b.rotation);
    g.add(b, band);
  }
  const lamp = glowSprite(glow, hdr(0xff4a3a, 1.6), 26);
  lamp.name = "blink";
  lamp.position.set(0, 26, 10);
  g.add(lamp);
  return g;
}

/** An archive of the Fall: a broken ring standing on its edge, a light at its heart. */
function archive(glow: Texture): Group {
  const g = new Group();
  const metal = new MeshStandardMaterial({ color: 0x8a90a0, roughness: 0.5, metalness: 0.7 });
  const ring = new Mesh(new TorusGeometry(20, 2.6, 8, 40, Math.PI * 1.7), metal);
  ring.name = "spin";
  ring.position.y = 24;
  g.add(ring);
  const base = new Mesh(new CylinderGeometry(10, 14, 5, 8), metal);
  base.position.y = 2.5;
  g.add(base);
  const heart = glowSprite(glow, hdr(0xbfe9ff, 1.4), 30);
  heart.position.y = 24;
  g.add(heart);
  return g;
}

/**
 * Probes in space and the hidden sites once found. Sites show only when their spot is known (three probes, or the
 * ship close by); probes blink where they were dropped.
 */
export class ExploreProps {
  readonly group = new Group();
  private probes: Group[] = [];
  private sites = new Map<number, { obj: Group; spin: Mesh | null; blink: Sprite | null; ring: Mesh }>();
  private makers: Record<SiteKind, () => Group>;

  constructor(glow: Texture) {
    this.makers = { relic: () => relic(glow), stash: () => stash(glow), archive: () => archive(glow) };
    const body = new MeshStandardMaterial({ color: 0xb8c0cc, roughness: 0.45, metalness: 0.6 });
    for (let i = 0; i < EXPLORE.probes; i++) {
      const p = new Group();
      const cone = new Mesh(new ConeGeometry(4, 10, 6), body);
      cone.position.y = 6;
      const light = glowSprite(glow, hdr(TEAL, 1.6), 22);
      light.name = "blink";
      light.position.y = 13;
      p.add(cone, light, flatRing(30, 33, hdr(TEAL, 1), 0.35));
      p.visible = false;
      this.probes.push(p);
      this.group.add(p);
    }
  }

  sync(s: GameState, time: number): void {
    const live = s.player.dead <= 0 && !s.player.docked;
    this.probes.forEach((p, i) => {
      const q = s.probes[i];
      p.visible = live && !!q;
      if (!q) return;
      p.position.set(q.x, 2, q.y);
      const blink = p.getObjectByName("blink");
      if (blink) blink.visible = Math.sin(time * 6 + i) > -0.2;
      const ring = p.children[2];
      ring.scale.setScalar(1 + ((time * 0.8 + i * 0.25) % 1) * 1.5);
      ((ring as Mesh).material as MeshBasicMaterial).opacity = 0.35 * (1 - ((time * 0.8 + i * 0.25) % 1));
    });
    const shown = new Set<number>();
    if (live)
      for (const site of openSites(s)) {
        if (Math.hypot(site.x - s.player.x, site.y - s.player.y) > 1600 || siteFuzz(s, site) !== 0) continue;
        shown.add(site.index);
        let v = this.sites.get(site.index);
        if (!v) {
          const obj = this.makers[site.kind]();
          const ring = flatRing(EXPLORE.radius - 3, EXPLORE.radius, hdr(TEAL, 1.1), 0.35);
          ring.position.y = 1;
          obj.add(ring);
          obj.position.set(site.x, 0, site.y);
          this.group.add(obj);
          v = {
            obj,
            spin: (obj.getObjectByName("spin") as Mesh | undefined) ?? null,
            blink: (obj.getObjectByName("blink") as Sprite | undefined) ?? null,
            ring,
          };
          this.sites.set(site.index, v);
        }
        if (v.spin) v.spin.rotation.y = time * 0.8;
        if (v.blink) v.blink.visible = Math.sin(time * 5) > 0;
        const decoding = s.decode?.index === site.index;
        (v.ring.material as MeshBasicMaterial).opacity = decoding ? 0.5 + 0.3 * Math.sin(time * 8) : 0.3;
      }
    for (const [i, v] of this.sites)
      if (!shown.has(i)) {
        this.group.remove(v.obj);
        this.sites.delete(i);
      }
  }
}
