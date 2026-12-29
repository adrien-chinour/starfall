import { GRADES, ZONE_GRADES } from "../data/grades.ts";
import {
  BEACONS,
  DESTINATIONS,
  FORGE,
  FRAGMENTS,
  HIVE,
  HURLANT,
  LINE,
  MINEFIELDS,
  MIROIR,
  MIRROR_SENTINELS,
  QUEST,
  RELAY,
  RIFTS,
  SENTINEL_RING,
  STATIONS,
  type StationId,
  WELL,
} from "../data/quest.ts";
import { CRUISERS, FIEFS, REGIONS, RODS, STORM, STORM_SPOTS } from "../data/regions.ts";
import { RIFT } from "../data/tuning.ts";
import { ZONES } from "../data/zones.ts";
import {
  beaconsLit,
  currentChapter,
  fragmentsTaken,
  mirrorOpen,
  missionDone,
  relaysHeld,
  riftsProbed,
  sentinelsLit,
} from "../game/progress.ts";
import { isWreck } from "../game/salvage.ts";
import type { GameState, Progress } from "../game/state.ts";
import { contractTarget, contractTitle } from "../game/contracts.ts";
import { openSites, siteFuzz, siteGuess, siteSpec } from "../game/exploration.ts";
import { fiefLevel, fiefName, holds } from "../game/fiefs.ts";
import { openRelics } from "../game/storm.ts";
import { weeklyWreck } from "../game/regions.ts";
import { questTarget } from "../game/targets.ts";
import { COL, font, TAU } from "./draw.ts";

/** Radius of the system shown by the map, in world units: the nebula shows once a Commandant may enter it. */
export const mapRadius = (p: Progress): number =>
  missionDone(p, "4.7")
    ? 38400
    : missionDone(p, "3.6")
      ? 26400
      : p.level >= GRADES[ZONE_GRADES[2]].level
        ? 16400
        : 8600;

const HIVE_MISSION = QUEST.findIndex((q) => q.boss?.kind === "queen");

/** What the map shows: its centre, in world units, and its zoom (1: the whole system fits). */
export interface MapView {
  cx: number;
  cy: number;
  zoom: number;
}

/** Pixels per world unit at zoom 1: the whole system fits the canvas. */
const baseScale = (W: number, H: number, radius: number): number => Math.max(1, Math.min(W, H) / 2 - 18) / radius;

/** Pixels per world unit for a view. */
export const mapScale = (W: number, H: number, radius: number, v: MapView): number => baseScale(W, H, radius) * v.zoom;

/** Scale from which the labels of neighbouring stations and jump points stop overlapping. */
const LEGIBLE_SCALE = 0.022;
/** Half the canvas, in world units, at the closest zoom. */
const CLOSEST = 700;

/** Keeps a view inside the system: zoom between the whole system and CLOSEST, centre no further out than the edge. */
export function clampMapView(v: MapView, W: number, H: number, radius: number): MapView {
  const zoom = Math.min(Math.max(v.zoom, 1), Math.max(1, radius / CLOSEST));
  const seen = Math.max(1, Math.min(W, H) / 2 - 18) / (baseScale(W, H, radius) * zoom);
  const room = Math.max(0, radius - seen);
  const d = Math.hypot(v.cx, v.cy);
  const k = d > room ? room / d : 1;
  return { cx: v.cx * k, cy: v.cy * k, zoom };
}

/** The view the map opens on: centred on the ship, close enough for labels to read, the whole system if it fits. */
export function initialMapView(s: GameState, W: number, H: number): MapView {
  const radius = mapRadius(s.progress);
  const zoom = LEGIBLE_SCALE / baseScale(W, H, radius);
  return clampMapView({ cx: s.player.x, cy: s.player.y, zoom }, W, H, radius);
}

/** Zooms by a factor around a canvas point, which keeps the world point under it. */
export function zoomMapAt(v: MapView, factor: number, px: number, py: number, W: number, H: number, radius: number) {
  const s0 = mapScale(W, H, radius, v);
  const wx = v.cx + (px - W / 2) / s0;
  const wy = v.cy + (py - H / 2) / s0;
  const z = clampMapView({ ...v, zoom: v.zoom * factor }, W, H, radius).zoom;
  const s1 = mapScale(W, H, radius, { ...v, zoom: z });
  return clampMapView({ cx: wx - (px - W / 2) / s1, cy: wy - (py - H / 2) / s1, zoom: z }, W, H, radius);
}

/** Moves the view by a drag of (dx, dy) canvas pixels: the map follows the finger. */
export function panMap(v: MapView, dx: number, dy: number, W: number, H: number, radius: number): MapView {
  const sc = mapScale(W, H, radius, v);
  return clampMapView({ cx: v.cx - dx / sc, cy: v.cy - dy / sc, zoom: v.zoom }, W, H, radius);
}

/** The system seen from above: zones, wreck clouds, stations, known jump points, the quest target and the ship. */
export function drawSystemMap(
  c: CanvasRenderingContext2D,
  s: GameState,
  W: number,
  H: number,
  time: number,
  view: MapView = { cx: 0, cy: 0, zoom: 1 },
): void {
  const P = s.player;
  const pr = s.progress;
  const MAP_RADIUS = mapRadius(pr);
  const sc = mapScale(W, H, MAP_RADIUS, view);
  const ox = W / 2 - view.cx * sc;
  const oy = H / 2 - view.cy * sc;
  const X = (x: number) => ox + x * sc;
  const Y = (y: number) => oy + y * sc;
  c.clearRect(0, 0, W, H);
  const bg = c.createRadialGradient(ox, oy, 0, ox, oy, MAP_RADIUS * sc);
  bg.addColorStop(0, "rgba(16,32,52,.9)");
  bg.addColorStop(1, "rgba(6,11,19,.95)");
  c.fillStyle = bg;
  c.beginPath();
  c.arc(ox, oy, MAP_RADIUS * sc, 0, TAU);
  c.fill();
  // Zone rings, from the outside in: each fill hides the inner part of the previous one.
  for (let i = ZONES.length - 1; i >= 0; i--) {
    const z = ZONES[i];
    if (z.inner >= MAP_RADIUS) continue;
    c.globalAlpha = i >= 2 ? 0.06 : 0.1;
    c.fillStyle = z.color;
    c.beginPath();
    c.arc(ox, oy, Math.min(z.outer, MAP_RADIUS) * sc, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  ZONES.filter((z) => z.inner < MAP_RADIUS).forEach((z) => {
    c.strokeStyle = z.color;
    c.globalAlpha = 0.55;
    c.lineWidth = 1.2;
    c.setLineDash([4, 6]);
    c.beginPath();
    c.arc(ox, oy, z.outer * sc, 0, TAU);
    c.stroke();
  });
  c.setLineDash([]);
  c.globalAlpha = 1;
  // Rocks and wrecks as faint dust, so the debris clouds show.
  // Ash clouds as warm smudges.
  for (const cl of s.clouds) {
    if (Math.hypot(cl.x, cl.y) > MAP_RADIUS) continue;
    c.fillStyle = "rgba(154,116,98,.16)";
    c.beginPath();
    c.arc(X(cl.x), Y(cl.y), cl.r * sc, 0, TAU);
    c.fill();
  }
  for (const r of s.rocks) {
    if (r.kind === "vigilant" || r.kind === "forge" || Math.hypot(r.x, r.y) > MAP_RADIUS) continue;
    c.fillStyle =
      r.kind === "vein"
        ? "rgba(255,200,80,.8)"
        : isWreck(r) || r.kind === "hull"
          ? "rgba(233,182,90,.32)"
          : r.kind === "cinder"
            ? "rgba(190,140,110,.22)"
            : "rgba(138,155,176,.22)";
    const sz = Math.max(1, r.r * sc * 1.6);
    c.fillRect(X(r.x) - sz / 2, Y(r.y) - sz / 2, sz, sz);
  }
  c.textAlign = "center";
  font(c, 13);
  ZONES.forEach((z, i) => {
    if (z.inner >= MAP_RADIUS) return;
    const r =
      i === 0
        ? z.outer * 0.55
        : i === 1
          ? (z.inner + z.outer) / 2
          : Math.min(MAP_RADIUS - 220, (z.inner + z.outer) / 2);
    c.fillStyle = z.color;
    c.globalAlpha = 0.85;
    c.fillText(`${z.name} · niv. ${z.lvLo}–${z.lvHi}`.toUpperCase(), i === 1 ? X(2600) : ox, Y(r) + 4);
  });
  c.globalAlpha = 1;
  const label = (x: number, y: number, text: string, color: string, below = false) => {
    const ty = Y(y) + (below ? 20 : -12);
    c.textAlign = "center";
    c.fillStyle = "rgba(0,0,0,.65)";
    font(c, 12);
    c.fillText(text, X(x) + 1, ty + 1);
    c.fillStyle = color;
    c.fillText(text, X(x), ty);
  };
  const square = (x: number, y: number, size: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(X(x) - size / 2, Y(y) - size / 2, size, size);
    c.strokeStyle = "rgba(0,0,0,.7)";
    c.lineWidth = 1;
    c.strokeRect(X(x) - size / 2, Y(y) - size / 2, size, size);
  };
  const stationColor = {
    origin: COL.cy,
    kappa: COL.ok,
    lumen: "#5ff2d6",
    citadel: "#ffb74d",
    phare: "#9ff6ff",
    envers: "#c9b0ff",
    comptoir: "#ffb74d",
    ecluse: COL.cy,
    grandclou: COL.cy,
    scorie: COL.cy,
    briselame: COL.cy,
  } as const satisfies Record<StationId, string>;
  // Regions of the west: their outline once their relay is back on, the dead relay before that.
  for (const rg of REGIONS) {
    if (Math.hypot(rg.relay.x, rg.relay.y) > MAP_RADIUS) continue;
    const on = pr.known[rg.dest];
    if (on) {
      c.strokeStyle = rg.color;
      c.globalAlpha = 0.45;
      c.lineWidth = 1.2;
      c.setLineDash([3, 5]);
      c.beginPath();
      c.arc(X(rg.at.x), Y(rg.at.y), rg.radius * sc, 0, TAU);
      c.stroke();
      c.setLineDash([]);
      c.globalAlpha = 1;
      if (rg.id !== "carrieres") label(rg.at.x, rg.at.y + rg.radius, rg.name, rg.color, true);
    }
    c.fillStyle = on ? COL.cy : "rgba(255,138,90,.9)";
    c.beginPath();
    c.arc(X(rg.relay.x), Y(rg.relay.y), on ? 3 : 4, 0, TAU);
    c.fill();
    if (!on) label(rg.relay.x, rg.relay.y, "Relais éteint", "#ff8a5a", true);
  }
  const week = weeklyWreck(s);
  if (week !== null && pr.known.cimetiere) {
    const w = CRUISERS[week];
    square(w.at.x, w.at.y, 7, COL.gold);
    label(w.at.x, w.at.y, `Épave de la semaine · « ${w.name} »`, COL.gold);
  }
  if (pr.known.fiefs)
    FIEFS.forEach((f, i) => {
      if (holds(pr, i)) return;
      square(f.at.x, f.at.y, 8, "#ff5a1e");
      label(f.at.x, f.at.y, `${fiefName(i)} · niv. ${fiefLevel(i)}`, "#ff8a5c");
    });
  if (pr.known.orage) {
    c.strokeStyle = "rgba(127,232,255,.8)";
    c.lineWidth = 1.2;
    for (const r of RODS) {
      c.beginPath();
      c.arc(X(r.x), Y(r.y), Math.max(3, STORM.shelter * sc), 0, TAU);
      c.stroke();
    }
    for (const i of openRelics(s)) square(STORM_SPOTS[i].x, STORM_SPOTS[i].y, 6, "#d8b0ff");
  }
  for (const st of STATIONS) {
    const known = st.id === "origin" || pr.known[st.dest];
    if (!known) continue;
    square(st.at.x, st.at.y, st.city ? 12 : 9, stationColor[st.id]);
    label(st.at.x, st.at.y, st.name, stationColor[st.id]);
  }
  if (currentChapter(pr) >= 3 && MAP_RADIUS > ZONES[1].outer + 1000) {
    const lit = beaconsLit(pr);
    BEACONS.forEach((b, i) => {
      c.fillStyle = i < lit ? "#5ff2d6" : "rgba(138,155,176,.8)";
      c.beginPath();
      c.arc(X(b.x), Y(b.y), 4, 0, TAU);
      c.fill();
      label(b.x, b.y, `Balise ${i + 1}`, i < lit ? "#5ff2d6" : COL.mute, true);
    });
  }
  if (pr.known.forge) {
    square(FORGE.x, FORGE.y, 9, "#ff8a2a");
    label(FORGE.x, FORGE.y, "La Forge", "#ff8a2a");
  }
  if (currentChapter(pr) >= 4) {
    const held = relaysHeld(pr);
    LINE.forEach((r, i) => {
      c.fillStyle = i < held ? "#ffb74d" : "rgba(138,155,176,.8)";
      c.beginPath();
      c.arc(X(r.x), Y(r.y), 4, 0, TAU);
      c.fill();
      label(r.x, r.y, `Relais ${i + 1}`, i < held ? "#ffb74d" : COL.mute, true);
    });
    for (const m of MINEFIELDS) {
      c.strokeStyle = "rgba(255,45,111,.55)";
      c.setLineDash([3, 4]);
      c.beginPath();
      c.arc(X(m.x), Y(m.y), 520 * sc, 0, TAU);
      c.stroke();
      c.setLineDash([]);
    }
    if (missionDone(pr, "4.6") && !missionDone(pr, "4.7")) {
      square(HURLANT.x, HURLANT.y, 9, "#ff2d6f");
      label(HURLANT.x, HURLANT.y, "Mouillage du Hurlant", "#ff2d6f");
    }
  }
  if (currentChapter(pr) >= 5) {
    const probed = riftsProbed(pr);
    RIFTS.forEach((r, i) => {
      c.strokeStyle = i < probed ? "rgba(255,210,122,.8)" : "rgba(122,247,255,.6)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(X(r.x), Y(r.y), Math.max(4, RIFT.pull * sc), 0, TAU);
      c.stroke();
      c.fillStyle = "#000";
      c.beginPath();
      c.arc(X(r.x), Y(r.y), Math.max(2, RIFT.core * sc), 0, TAU);
      c.fill();
      label(r.x, r.y, `Faille ${i + 1}`, i < probed ? COL.gold : "#7af7ff", true);
    });
    const taken = fragmentsTaken(pr);
    FRAGMENTS.forEach((f, i) => {
      if (i < taken) return;
      c.fillStyle = "#e8ffff";
      c.fillRect(X(f.x) - 2, Y(f.y) - 2, 4, 4);
    });
    square(WELL.x, WELL.y, 9, "#7af7ff");
    label(WELL.x, WELL.y, missionDone(pr, "5.5") ? "Le Puits" : "Le Puits · voilé", "#7af7ff");
  }
  if (mirrorOpen(pr)) {
    c.strokeStyle = "rgba(201,176,255,.5)";
    c.lineWidth = 1.2;
    c.setLineDash([3, 5]);
    c.beginPath();
    c.arc(X(MIROIR.x), Y(MIROIR.y), SENTINEL_RING * 2 * sc, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    square(MIROIR.x, MIROIR.y, 9, "#c9b0ff");
    label(MIROIR.x, MIROIR.y, "Le Miroir", "#c9b0ff");
    const lit = sentinelsLit(pr);
    MIRROR_SENTINELS.forEach((p, i) => {
      c.fillStyle = i < lit ? COL.gold : "rgba(138,155,176,.8)";
      c.beginPath();
      c.arc(X(p.x), Y(p.y), 3, 0, TAU);
      c.fill();
    });
  }
  if (pr.known.sigma) {
    square(RELAY.x, RELAY.y, 6, COL.mute);
    label(RELAY.x, RELAY.y, "Relais Sigma", COL.mute, true);
  }
  const vig = DESTINATIONS.find((d) => d.id === "vigilant");
  if (vig && pr.known.vigilant) {
    square(vig.near.x, vig.near.y, 7, COL.gold);
    label(vig.near.x, vig.near.y, "Épave du Vigilant", COL.gold, true);
  }
  if (pr.questIndex >= HIVE_MISSION && HIVE_MISSION >= 0) {
    c.strokeStyle = "#b8ff3a";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(X(HIVE.x), Y(HIVE.y), 7, 0, TAU);
    c.stroke();
    label(HIVE.x, HIVE.y, "Nid de la Reine", "#b8ff3a");
  }
  // Contract: the survey's points still to log, or its target; then the incident, then the quest.
  const ctr = s.progress.contract;
  if (ctr?.kind === "survey" && ctr.points) {
    c.fillStyle = "#c39bff";
    ctr.points.forEach((q, i) => {
      if (i < ctr.progress) return;
      c.beginPath();
      c.arc(X(q.x), Y(q.y), 3, 0, TAU);
      c.fill();
    });
  }
  const pulse = 1 + Math.sin(time * 4) * 0.15;
  const marks: [ReturnType<typeof questTarget>, string, string][] = [
    [contractTarget(s), "#c39bff", ctr ? contractTitle(ctr) : ""],
    [s.incident, "#ffab40", s.incident ? "Incident" : ""],
    [questTarget(s), COL.gold, ""],
  ];
  if (s.assault) marks.push([FIEFS[s.assault.post].at, "#ff6e6e", "Fief attaqué"]);
  const rv = s.foes.find((f) => f.rover);
  if (rv) marks.push([rv, "#ff6e6e", `« ${rv.name} »`]);
  // Hidden sites the probes found: a circle as wide as the doubt, or the spot.
  for (const site of openSites(s)) {
    const fz = siteFuzz(s, site);
    if (fz === null) continue;
    const g = siteGuess(site, fz);
    c.strokeStyle = "#5ff2d6";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(X(g.x), Y(g.y), Math.max(4, fz * sc), 0, TAU);
    c.stroke();
    label(g.x, g.y, fz ? "Signal" : siteSpec(site).name, "#5ff2d6", true);
  }
  for (const q of s.probes) {
    c.fillStyle = "#5ff2d6";
    c.fillRect(X(q.x) - 2, Y(q.y) - 2, 4, 4);
  }
  for (const [t, col, name] of marks) {
    if (!t) continue;
    c.save();
    c.translate(X(t.x), Y(t.y));
    c.rotate(Math.PI / 4);
    c.strokeStyle = col;
    c.lineWidth = 2;
    c.strokeRect(-6 * pulse, -6 * pulse, 12 * pulse, 12 * pulse);
    c.restore();
    if (name) label(t.x, t.y, name, col);
  }
  c.save();
  c.translate(X(P.x), Y(P.y));
  c.rotate(P.a);
  c.fillStyle = "#fff";
  c.beginPath();
  c.moveTo(9, 0);
  c.lineTo(-6, -6);
  c.lineTo(-3, 0);
  c.lineTo(-6, 6);
  c.closePath();
  c.fill();
  c.restore();
  c.strokeStyle = "rgba(255,255,255,.35)";
  c.lineWidth = 1;
  c.beginPath();
  c.arc(X(P.x), Y(P.y), 14 + ((time * 10) % 10), 0, TAU);
  c.stroke();
}
