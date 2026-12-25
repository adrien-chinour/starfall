import { DESTINATIONS, HIVE, QUEST, RELAY, STATIONS } from "../data/quest.ts";
import { ZONES } from "../data/zones.ts";
import { isWreck } from "../game/salvage.ts";
import type { GameState } from "../game/state.ts";
import { questTarget } from "../game/targets.ts";
import { COL, font, TAU } from "./draw.ts";

/** Radius of the system shown by the map, in world units. */
export const MAP_RADIUS = 8600;

const HIVE_MISSION = QUEST.findIndex((q) => q.boss?.kind === "queen");

/** The system seen from above: zones, wreck clouds, stations, known jump points, the quest target and the ship. */
export function drawSystemMap(c: CanvasRenderingContext2D, s: GameState, W: number, H: number, time: number): void {
  const P = s.player;
  const pr = s.progress;
  const sc = (Math.min(W, H) / 2 - 18) / MAP_RADIUS;
  const ox = W / 2;
  const oy = H / 2;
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
  for (let i = 2; i >= 0; i--) {
    const z = ZONES[i];
    c.globalAlpha = i === 2 ? 0.06 : 0.1;
    c.fillStyle = z.color;
    c.beginPath();
    c.arc(ox, oy, Math.min(z.outer, MAP_RADIUS) * sc, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;
  ZONES.slice(0, 2).forEach((z) => {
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
  for (const r of s.rocks) {
    if (r.kind === "vigilant") continue;
    c.fillStyle = isWreck(r) ? "rgba(233,182,90,.32)" : "rgba(138,155,176,.22)";
    const sz = Math.max(1, r.r * sc * 1.6);
    c.fillRect(X(r.x) - sz / 2, Y(r.y) - sz / 2, sz, sz);
  }
  c.textAlign = "center";
  font(c, 13);
  ZONES.forEach((z, i) => {
    const r = i === 0 ? z.outer * 0.55 : i === 1 ? (z.inner + z.outer) / 2 : MAP_RADIUS - 220;
    c.fillStyle = z.color;
    c.globalAlpha = 0.85;
    c.fillText(`${z.name} · niv. ${z.lvLo}–${z.lvHi}`.toUpperCase(), ox, Y(r) + 4);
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
  for (const st of STATIONS) {
    const known = st.id === "origin" || pr.known.kappa;
    if (!known) continue;
    square(st.at.x, st.at.y, 9, st.id === "origin" ? COL.cy : COL.ok);
    label(st.at.x, st.at.y, st.name, st.id === "origin" ? COL.cy : COL.ok);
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
  const qt = questTarget(s);
  if (qt) {
    const pulse = 1 + Math.sin(time * 4) * 0.15;
    c.save();
    c.translate(X(qt.x), Y(qt.y));
    c.rotate(Math.PI / 4);
    c.strokeStyle = COL.gold;
    c.lineWidth = 2;
    c.strokeRect(-6 * pulse, -6 * pulse, 12 * pulse, 12 * pulse);
    c.restore();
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
