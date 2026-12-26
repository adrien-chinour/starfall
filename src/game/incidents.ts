import { TAU } from "../core/math.ts";
import { INCIDENTS, NAMED, ROSTER, type IncidentKind } from "../data/contracts.ts";
import { levelAt, zoneIndexAt } from "../data/zones.ts";
import { makeFoe } from "./combat.ts";
import { nameFoe } from "./contracts.ts";
import { dailyEvent } from "./dailies.ts";
import { inSafeZone } from "./foes.ts";
import { flightLimit } from "./player.ts";
import type { FoeType, GameState } from "./state.ts";

/**
 * In-flight incidents: every INCIDENTS.every seconds of flight out of safe zones, a roll may start a ship in
 * distress (clear its attackers in time), a derelict cache (fly over it; sometimes guarded) or an ambush.
 * One at a time, not saved: a death, a dock or a jump away ends it.
 */

/** Light foes of the zone: incidents never send swarms, frigates or bombers. */
const rosterAt = (x: number, y: number): FoeType[] =>
  ROSTER[zoneIndexAt(Math.hypot(x, y))].filter((t) => t !== "swarm" && t !== "frigate" && t !== "bomber");

function spawnAround(s: GameState, x: number, y: number, n: number, r: number, lv: number, aggro: boolean): void {
  const types = rosterAt(x, y);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + s.rng() * 0.4;
    const f = makeFoe(
      s,
      types[Math.floor(s.rng() * types.length)],
      x + Math.cos(a) * r,
      y + Math.sin(a) * r,
      lv,
      false,
    );
    f.incident = true;
    f.aggro = aggro;
    s.foes.push(f);
  }
}

/** A spot at the right distance from the ship, inside the flight limit and out of safe zones. */
function spot(s: GameState): { x: number; y: number } | null {
  const pl = s.player;
  const lim = flightLimit(s.progress).radius - 200;
  for (let i = 0; i < 10; i++) {
    const a = s.rng() * TAU;
    const r = INCIDENTS.near + s.rng() * (INCIDENTS.far - INCIDENTS.near);
    const x = pl.x + Math.cos(a) * r;
    const y = pl.y + Math.sin(a) * r;
    if (Math.hypot(x, y) < lim && !inSafeZone(x, y, 1.2)) return { x, y };
  }
  return null;
}

export function startIncident(s: GameState, kind: IncidentKind): boolean {
  const pl = s.player;
  const at = kind === "ambush" ? { x: pl.x, y: pl.y } : spot(s);
  if (!at) return false;
  const lv = levelAt(Math.hypot(at.x, at.y));
  const zone = zoneIndexAt(Math.hypot(at.x, at.y));
  s.incident = {
    kind,
    x: at.x,
    y: at.y,
    time: INCIDENTS[kind].time,
    level: lv,
    armed: kind === "ambush",
    trapped: kind === "cache" && s.rng() < INCIDENTS.cache.trap,
  };
  if (kind === "distress") {
    spawnAround(s, at.x, at.y, 3 + Math.min(2, zone), 130, lv, false);
    s.events.push({ type: "toast", text: "Signal de détresse : un cargo est attaqué, portez-lui secours !" });
  } else if (kind === "cache") {
    s.events.push({ type: "toast", text: "Signal faible : une cache d'épave dérive non loin" });
  } else {
    const a = s.rng() * TAU;
    const x = pl.x + Math.cos(a) * INCIDENTS.ambush.range;
    const y = pl.y + Math.sin(a) * INCIDENTS.ambush.range;
    const types = rosterAt(x, y);
    for (let i = 0; i < 4; i++) {
      const b = a + (i - 1.5) * 0.35;
      const f = makeFoe(
        s,
        types[i % types.length],
        pl.x + Math.cos(b) * INCIDENTS.ambush.range,
        pl.y + Math.sin(b) * INCIDENTS.ambush.range,
        lv,
        i < 2,
      );
      f.incident = true;
      f.aggro = true;
      if (i === 0 && s.rng() < INCIDENTS.ambush.named) {
        const names = NAMED.names[zone];
        nameFoe(s, f, names[Math.floor(s.rng() * names.length)]);
      }
      s.foes.push(f);
    }
    s.events.push({ type: "toast", text: "Embuscade ! Des élites surgissent" });
  }
  s.events.push({ type: "incident", kind, x: at.x, y: at.y });
  return true;
}

function endIncident(s: GameState, ok: boolean, credits: number, text: string): void {
  const inc = s.incident;
  if (!inc) return;
  s.incident = null;
  s.progress.credits += credits;
  for (const f of s.foes) f.incident = false;
  s.events.push({ type: "incidentEnd", kind: inc.kind, ok, credits });
  if (ok) dailyEvent(s, "incident");
  s.events.push({ type: "toast", text });
}

export function stepIncidents(s: GameState, dt: number): void {
  const pl = s.player;
  if (pl.dead > 0 || pl.docked) {
    if (s.incident) {
      s.incident = null;
      for (const f of s.foes) f.incident = false;
    }
    return;
  }
  const inc = s.incident;
  if (!inc) {
    if (s.jump || inSafeZone(pl.x, pl.y) || s.foes.some((f) => f.boss)) return;
    s.incidentT += dt;
    if (s.incidentT < INCIDENTS.every) return;
    s.incidentT = 0;
    if (s.rng() > INCIDENTS.chance) return;
    const r = s.rng();
    startIncident(
      s,
      r < INCIDENTS.distress.share
        ? "distress"
        : r < INCIDENTS.distress.share + INCIDENTS.cache.share
          ? "cache"
          : "ambush",
    );
    return;
  }
  inc.time -= dt;
  const d = Math.hypot(pl.x - inc.x, pl.y - inc.y);
  if (inc.kind !== "ambush" && d > INCIDENTS.leave) {
    endIncident(
      s,
      false,
      0,
      inc.kind === "distress" ? "Le signal de détresse s'est perdu" : "Le signal de la cache s'est perdu",
    );
    return;
  }
  const left = s.foes.some((f) => f.incident);
  if (inc.kind === "distress") {
    if (d < INCIDENTS.distress.arm) {
      if (!inc.armed) for (const f of s.foes) if (f.incident) f.aggro = true;
      inc.armed = true;
    }
    if (inc.armed && !left) {
      const parts = INCIDENTS.distress.parts + Math.floor(inc.level / 6);
      s.progress.parts += parts;
      endIncident(
        s,
        true,
        Math.round(INCIDENTS.distress.credits * inc.level),
        `Le cargo est sauf : +${Math.round(INCIDENTS.distress.credits * inc.level)} crédits, +${parts} pièces`,
      );
    } else if (inc.time <= 0) endIncident(s, false, 0, "Le cargo a été détruit");
    return;
  }
  if (inc.kind === "cache") {
    if (d < INCIDENTS.cache.open) {
      const C = INCIDENTS.cache;
      s.loot.push(
        { id: s.nextId++, kind: "scrap", x: inc.x, y: inc.y, vx: 40, vy: -30, value: C.scrap * inc.level },
        {
          id: s.nextId++,
          kind: "part",
          x: inc.x,
          y: inc.y,
          vx: -40,
          vy: 30,
          value: C.parts + Math.floor(inc.level / 8),
        },
      );
      const trapped = inc.trapped;
      const { x, y, level } = inc;
      endIncident(
        s,
        true,
        Math.round(C.credits * level),
        trapped ? "Cache ouverte… et piégée !" : `Cache ouverte : +${Math.round(C.credits * level)} crédits`,
      );
      if (trapped) {
        // The cache was bait: its guards close in, and repelling them pays like an ambush.
        s.incident = { kind: "ambush", x, y, time: INCIDENTS.ambush.time, level, armed: true, trapped: false };
        spawnAround(s, x, y, 3, 320, level, true);
      }
    } else if (inc.time <= 0) endIncident(s, false, 0, "Le signal de la cache s'est éteint");
    return;
  }
  if (!left || d > INCIDENTS.leave * 1.5) {
    if (left) {
      endIncident(s, false, 0, "Vous avez semé les assaillants");
      return;
    }
    const credits = Math.round(INCIDENTS.ambush.credits * inc.level);
    endIncident(s, true, credits, `Embuscade repoussée : +${credits} crédits`);
  } else if (inc.time <= 0) endIncident(s, false, 0, "Les assaillants ont décroché");
}
