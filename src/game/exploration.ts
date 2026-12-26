import { dropPlan } from "./industry.ts";
import { TAU } from "../core/math.ts";
import { mulberry32 } from "../core/rng.ts";
import { ROSTER } from "../data/contracts.ts";
import { ARCHIVES, EXPLORE, SITES_KINDS } from "../data/exploration.ts";
import { xpNeeded } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";
import { makeFoe } from "./combat.ts";
import { dailyEvent } from "./dailies.ts";
import { inSafeZone } from "./foes.ts";
import { flightLimit } from "./player.ts";
import { gainXp } from "./progress.ts";
import type { FoeType, GameState, HiddenSite, Progress } from "./state.ts";

/**
 * Exploration: each day, every zone within reach hides EXPLORE.perZone sites. A faint signal warns the pilot within
 * EXPLORE.faint; probes narrow a site down (one probe: a wide circle, two: a small one, three: the spot); flying close
 * shows it too. Staying on a site decodes it, which may draw an ambush. Only the sites done today are saved.
 */

const cache = new Map<string, HiddenSite[]>();

/** The day's sites of every zone within the pilot's reach. */
export function sitesOf(day: number, p: Progress): HiddenSite[] {
  const reach = flightLimit(p).radius;
  const key = `${day}:${reach}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const list: HiddenSite[] = [];
  ZONES.forEach((z, zone) => {
    const rng = mulberry32(Math.imul(day, 40503) + zone * 7919 + 17);
    const hi = Math.min(z.outer, reach) - 250;
    const lo = Math.max(z.inner + 250, zone === 0 ? 900 : 0);
    if (hi <= lo) return;
    for (let i = 0; i < EXPLORE.perZone; i++) {
      let x = 0;
      let y = 0;
      for (let t = 0; t < 20; t++) {
        const a = rng() * TAU;
        const d = Math.sqrt(lo * lo + rng() * (hi * hi - lo * lo));
        x = Math.cos(a) * d;
        y = Math.sin(a) * d;
        if (!inSafeZone(x, y, 1.4)) break;
      }
      let r = rng();
      const spec = SITES_KINDS.find((k) => (r -= k.share) < 0) ?? SITES_KINDS[0];
      list.push({ index: zone * EXPLORE.perZone + i, kind: spec.kind, zone, x, y });
    }
  });
  if (cache.size > 16) cache.clear();
  cache.set(key, list);
  return list;
}

/** Today's sites not decoded yet. */
export function openSites(s: GameState): HiddenSite[] {
  if (s.today <= 0 || s.progress.level < EXPLORE.level) return [];
  const done = s.progress.explored.day === s.today ? s.progress.explored.done : [];
  return sitesOf(s.today, s.progress).filter((x) => !done.includes(x.index));
}

/**
 * How well a site is known: null when no probe covers it and the ship is not close, else the radius of the circle
 * it lies in (0: the exact spot).
 */
export function siteFuzz(s: GameState, site: HiddenSite): number | null {
  if (Math.hypot(site.x - s.player.x, site.y - s.player.y) < EXPLORE.see) return 0;
  const n = s.probes.filter((q) => Math.hypot(site.x - q.x, site.y - q.y) < EXPLORE.reach).length;
  return n ? EXPLORE.fuzz[Math.min(n, EXPLORE.fuzz.length) - 1] : null;
}

/** Center of the circle a site is known to lie in: off the true spot, by a fixed offset of the site. */
export function siteGuess(site: HiddenSite, fuzz: number): { x: number; y: number } {
  const a = site.index * 2.399 + site.x * 0.001;
  return { x: site.x + Math.cos(a) * fuzz * 0.55, y: site.y + Math.sin(a) * fuzz * 0.55 };
}

export const siteSpec = (site: HiddenSite) => SITES_KINDS.find((k) => k.kind === site.kind) ?? SITES_KINDS[0];

/** Launches a probe where the ship is. */
export function launchProbe(s: GameState): boolean {
  const pl = s.player;
  if (s.progress.level < EXPLORE.level || pl.docked || pl.dead > 0 || s.jump) return false;
  if (s.probeStock <= 0) {
    s.events.push({ type: "toast", text: "Plus de sonde : la suivante est prête dans quelques secondes" });
    return false;
  }
  s.probeStock--;
  s.probes.push({ x: pl.x, y: pl.y, life: EXPLORE.life });
  if (s.probes.length > EXPLORE.probes) s.probes.shift();
  s.events.push({ type: "probe", x: pl.x, y: pl.y });
  const found = openSites(s).filter((x) => Math.hypot(x.x - pl.x, x.y - pl.y) < EXPLORE.reach);
  s.events.push({
    type: "toast",
    text: found.length
      ? `Sonde : ${found.length} signal${found.length > 1 ? "s" : ""} dans le rayon`
      : "Sonde : aucun signal dans le rayon",
  });
  return true;
}

function spawnGuards(s: GameState, site: HiddenSite): void {
  const types = ROSTER[site.zone].filter((t) => t !== "swarm" && t !== "frigate" && t !== "bomber") as FoeType[];
  const lv = Math.max(1, s.progress.level - 1, ZONES[site.zone].lvLo + 1);
  for (let i = 0; i < EXPLORE.guards; i++) {
    const a = (i / EXPLORE.guards) * TAU + s.rng();
    const f = makeFoe(s, types[i % types.length], site.x + Math.cos(a) * 380, site.y + Math.sin(a) * 380, lv, i === 0);
    f.aggro = true;
    s.foes.push(f);
  }
}

function complete(s: GameState, site: HiddenSite): void {
  const p = s.progress;
  const spec = siteSpec(site);
  p.explored.done.push(site.index);
  p.sites++;
  const credits = spec.credits * p.level;
  p.credits += credits;
  p.parts += spec.parts + Math.floor(p.level / 10);
  p.insignes += spec.insignes;
  const ambush = s.decode?.ambush ?? false;
  s.decode = null;
  s.events.push({
    type: "siteDone",
    index: site.index,
    kind: site.kind,
    zone: site.zone,
    x: site.x,
    y: site.y,
    ambush,
  });
  // An archive tells the next line of the story; the HUD banner shows it (lastArchive).
  if (site.kind === "archive") p.archives++;
  if (site.kind === "relic") dropPlan(s, "relic");
  gainXp(s, Math.round(xpNeeded(p.level) * spec.xp));
  dailyEvent(s, "explore");
}

/** The text of the last archive read. */
export const lastArchive = (p: Progress): string => ARCHIVES[(p.archives + ARCHIVES.length - 1) % ARCHIVES.length];

export function stepExplore(s: GameState, dt: number): void {
  const p = s.progress;
  if (s.today > 0 && p.explored.day !== s.today) {
    p.explored = { day: s.today, done: [] };
    s.heard = [];
  }
  for (const q of s.probes) q.life -= dt;
  s.probes = s.probes.filter((q) => q.life > 0);
  if (s.probeStock < EXPLORE.probes) {
    s.probeT += dt;
    if (s.probeT >= EXPLORE.restock) {
      s.probeT = 0;
      s.probeStock++;
    }
  } else s.probeT = 0;
  const pl = s.player;
  if (pl.docked || pl.dead > 0 || s.jump) {
    s.decode = null;
    return;
  }
  const sites = openSites(s);
  let near: HiddenSite | null = null;
  let nd = Infinity;
  for (const site of sites) {
    const d = Math.hypot(site.x - pl.x, site.y - pl.y);
    if (d < EXPLORE.faint && !s.heard.includes(site.index)) {
      s.heard.push(site.index);
      s.events.push({ type: "siteSignal", index: site.index });
      s.events.push({ type: "toast", text: "Signal faible : un site caché dans les parages · lancez une sonde" });
    }
    if (d < nd) {
      nd = d;
      near = site;
    }
  }
  if (!near || nd > EXPLORE.radius * 2) {
    s.decode = null;
    return;
  }
  if (nd > EXPLORE.radius) return;
  if (s.decode?.index !== near.index) {
    const ambush = s.rng() < EXPLORE.ambush;
    s.decode = { index: near.index, t: 0, ambush };
    s.events.push({ type: "siteDecode", index: near.index, ambush });
    if (ambush) {
      spawnGuards(s, near);
      s.events.push({ type: "toast", text: "Le décodage attire l'attention : des ennemis approchent !" });
    }
  }
  s.decode.t += dt;
  if (s.decode.t >= EXPLORE.decode) complete(s, near);
}
