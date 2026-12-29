import { INCIDENT_NAMES } from "../data/contracts.ts";
import { FOE_NAMES } from "../data/foes.ts";
import { ITEMS, MINING, ORES, type ItemId, type OreKind } from "../data/industry.ts";
import { nearAction } from "../game/actions.ts";
import { holdMax, holdUsed, rockOre } from "../game/industry.ts";
import { gradeAt, GRADES, ZONE_GRADES } from "../data/grades.ts";
import { gradeUnlocks } from "../data/unlocks.ts";
import {
  CHAPTERS,
  DESTINATIONS,
  FORGE,
  CITADEL,
  ENVERS,
  PHARE,
  KAPPA,
  LUMEN,
  QUEST,
  RELAY,
  stationDef,
  VIGILANT,
  type DestId,
} from "../data/quest.ts";
import { ASSAULT_WAVES, FIEF, FIEFS, REGIONS, STORM, STORM_SPOTS, WEST_RELAY } from "../data/regions.ts";
import { fiefName, holds } from "../game/fiefs.ts";
import { openRelics } from "../game/storm.ts";
import { HOLD, PLAYER, RIFT, xpNeeded, MIRROR } from "../data/tuning.ts";
import { foeLevelAt, inMirror, sentinelContested } from "../game/mirror.ts";
import { levelAt, zoneAt, ZONES } from "../data/zones.ts";
import { affixNames, foeRadius } from "../game/combat.ts";
import { combatLeft, destination, inCombat, lockRange } from "../game/player.ts";
import { activeMission, currentChapter, missionDone, questOver, stationHidden } from "../game/progress.ts";
import { salvageTime } from "../game/salvage.ts";
import { maxHull, maxShield, type Foe, type GameEvent, type GameState, type OrderType } from "../game/state.ts";
import { nearestStation } from "../game/station.ts";
import { contractTarget, contractText, contractTitle } from "../game/contracts.ts";
import { lastArchive, openSites, siteFuzz, siteGuess, siteSpec } from "../game/exploration.ts";
import { questTarget } from "../game/targets.ts";
import { EXPLORE, SITES_KINDS } from "../data/exploration.ts";
import { rockRadius } from "../game/world.ts";
import { SHOWCASE } from "../data/showcase.ts";
import { shipClass } from "../data/ships.ts";
import { canBuyShip } from "../game/ship.ts";
import type { View } from "../render/view.ts";
import { bar, COL, fitText, fmtDist, font, frame, insignia, tacticIcon, TAU } from "./draw.ts";

export type UiAction =
  | { type: "jump"; dest: DestId }
  | { type: "dock" }
  | { type: "act" }
  | { type: "item"; id: ItemId }
  | { type: "probe" }
  | { type: "map" }
  | { type: "pause" }
  | { type: "boost" }
  | { type: "fold"; panel: Fold }
  | { type: "order"; order: OrderType; target: number };

/** HUD panels the pilot can fold: navigation to a strip, quest and contract to one line each. */
export type Fold = "nav" | "quest";
export const FOLDS: readonly Fold[] = ["nav", "quest"];

export interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  action: UiAction;
  round?: boolean;
}

/** A screen rectangle. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Distance from the screen centre, along angle a, at which an edge pointer (arrow, diamond, distance under it) clears
 * every rectangle: r, its place on the edge, when free; else closer in, but not into the middle of the screen, where
 * the ship flies. With no free place it keeps the edge.
 */
export function clearRadius(r: number, a: number, W: number, H: number, blocked: readonly Rect[]): number {
  const hit = (d: number) => {
    const x = W / 2 + Math.cos(a) * d;
    const y = H / 2 + Math.sin(a) * d;
    return blocked.some((b) => x + 26 > b.x && x - 26 < b.x + b.w && y + 34 > b.y && y - 26 < b.y + b.h);
  };
  const least = Math.max(90, r * 0.35);
  for (let d = r; d >= least; d -= 4) if (!hit(d)) return d;
  return r;
}

export interface UiState {
  menu: { target: number; t: number } | null;
  buttons: Button[];
  /** Folded panels, kept in the settings. */
  folded: Fold[];
}

/** Small chevron, pointing up (the panel unfolds upward) or down. */
function chevron(c: CanvasRenderingContext2D, x: number, y: number, up: boolean, col: string): void {
  c.strokeStyle = col;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - 5, y + (up ? 3 : -3));
  c.lineTo(x, y + (up ? -3 : 3));
  c.lineTo(x + 5, y + (up ? 3 : -3));
  c.stroke();
}

export const MENU: readonly [OrderType, string, number][] = [
  ["orbit", "Orbiter", -Math.PI / 2],
  ["approach", "Approcher", (Math.PI * 5) / 6],
  ["keep", "Distance", Math.PI / 6],
];

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

type Banner =
  | { kind: "promo"; grade: number; life: number; max: number }
  | { kind: "site"; title: string; line: string; life: number; max: number }
  | { kind: "quest"; index: number; life: number; max: number }
  | { kind: "chapter"; chapter: number; life: number; max: number };

const CONTRACT_COL = "#c39bff";
const INCIDENT_COL = "#ffab40";
const STORM_COL = "#d8b0ff";
const ROVER_COL = "#ff6e6e";
const EXPLORE_COL = "#5ff2d6";
const ITEM_COL: Record<ItemId, string> = {
  nanites: "#6dffb0",
  cell: "#4fc3f7",
  overcharge: "#ffab40",
  emp: "#c39bff",
};
const ORE_COL = Object.fromEntries(ORES.map((o) => [o.kind, o.color])) as Record<OreKind, string>;

/** Ore crystal: a faceted gem lit from the left, a smaller one leaning at its foot. */
export function oreIcon(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const gem = (cx: number, cy: number, g: number, tilt: number) => {
    c.save();
    c.translate(cx, cy);
    c.rotate(tilt);
    const top: [number, number] = [0, -g];
    const lt: [number, number] = [-0.5 * g, -0.35 * g];
    const lb: [number, number] = [-0.42 * g, 0.65 * g];
    const bot: [number, number] = [0, 0.9 * g];
    const rb: [number, number] = [0.42 * g, 0.65 * g];
    const rt: [number, number] = [0.5 * g, -0.35 * g];
    const poly = (pts: [number, number][], fill: string) => {
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (const p of pts.slice(1)) c.lineTo(p[0], p[1]);
      c.closePath();
      c.fillStyle = fill;
      c.fill();
    };
    poly([top, rt, rb, bot, lb, lt], color);
    poly([top, lt, lb, bot, [0, -0.1 * g]], "rgba(255,255,255,.28)");
    poly([top, rt, rb, bot, [0, -0.1 * g]], "rgba(0,0,0,.22)");
    c.strokeStyle = "rgba(4,8,14,.55)";
    c.lineWidth = Math.max(1, g * 0.12);
    c.beginPath();
    c.moveTo(top[0], top[1]);
    for (const p of [rt, rb, bot, lb, lt]) c.lineTo(p[0], p[1]);
    c.closePath();
    c.stroke();
    c.restore();
  };
  gem(x + r * 0.55, y + r * 0.3, r * 0.55, 0.5);
  gem(x - r * 0.12, y, r, -0.12);
}

/** Small vector icon of a consumable. */
function itemIcon(c: CanvasRenderingContext2D, id: ItemId, x: number, y: number, r: number, color: string): void {
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = Math.max(2, r * 0.22);
  c.lineCap = "round";
  c.beginPath();
  if (id === "nanites") {
    c.moveTo(x - r * 0.7, y);
    c.lineTo(x + r * 0.7, y);
    c.moveTo(x, y - r * 0.7);
    c.lineTo(x, y + r * 0.7);
  } else if (id === "cell") {
    c.moveTo(x, y - r);
    c.lineTo(x + r * 0.8, y - r * 0.5);
    c.lineTo(x + r * 0.7, y + r * 0.35);
    c.lineTo(x, y + r);
    c.lineTo(x - r * 0.7, y + r * 0.35);
    c.lineTo(x - r * 0.8, y - r * 0.5);
    c.closePath();
  } else if (id === "overcharge") {
    c.moveTo(x + r * 0.15, y - r);
    c.lineTo(x - r * 0.45, y + r * 0.1);
    c.lineTo(x + r * 0.1, y + r * 0.1);
    c.lineTo(x - r * 0.15, y + r);
    c.lineTo(x + r * 0.5, y - r * 0.15);
    c.lineTo(x - r * 0.05, y - r * 0.15);
    c.closePath();
  } else {
    c.arc(x, y, r * 0.35, 0, TAU);
    c.moveTo(x + r * 0.85, y);
    c.arc(x, y, r * 0.85, 0, TAU);
  }
  c.stroke();
  c.lineCap = "butt";
}

/** Label over a foe: boss name, named elite, elite affixes, or kind and level. */
export function foeLabel(f: Foe): string {
  // The decoy gives nothing away.
  if (f.decoy) return `« L'Autre » · niv. ${f.lv}`;
  if (f.boss) return `« ${f.name} » · niv. ${f.lv}`;
  if (f.rover) return `« ${f.name} » · boss errant · niv. ${f.lv}`;
  if (f.name) return `« ${f.name} » · ${FOE_NAMES[f.type]} élite · niv. ${f.lv}`;
  if (f.elite) return `Élite ${affixNames(f)} · niv. ${f.lv}`;
  return `${FOE_NAMES[f.type]} · niv. ${f.lv}`;
}

/** Text after the last mission of the quest written so far. */
const QUEST_END = [
  "L'avant-poste Kappa vous attend dans le Champ de débris.",
  "La cité Lumen vous attend à la lisière de la Nébuleuse Cendre.",
  "La Rouille est brisée. La Citadelle vous attend sur la Frontière.",
  "L'Escadre noire recule. Le Phare vous attend au bord de l'Abysse.",
  "Le Veilleur s'éteint. Dans le silence, le Phare capte un appel : le sien, venu de l'ouest.",
  "L'Autre se brise. Ce que gardait le Veilleur n'est pas ici : l'écho vient du centre, d'Origine.",
];

/** Size of the HUD panels: 1 up to a 1280 × 760 screen, then with the screen, up to twice as large. */
export const hudScale = (W: number, H: number): number => Math.min(2, Math.max(1, Math.min(W / 1280, H / 760)));

export class Hud {
  private floaters: Floater[] = [];
  private banners: Banner[] = [];
  private toast = { text: "", life: 0 };
  /** Bottom of the quest, contract and incident panels: toasts stay under them on a phone. */
  private sideBottom = 0;
  /** Left edge of the navigation panel, for the shortcut button. */
  private navX = 0;
  private time = 0;
  /** Panels drawn this frame, in HUD units. */
  private panels: Rect[] = [];
  /** Panels and buttons of the last frame, in screen pixels: the edge pointers slide off them. */
  private blocked: Rect[] = [];
  /** Touch screen: draws the held boost button. */
  touch = false;

  /** A HUD panel: its frame, remembered so that the edge pointers stay clear of it. */
  private panel(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent?: string): void {
    frame(c, x, y, w, h, accent);
    this.panels.push({ x, y, w, h });
  }

  say(text: string): void {
    this.toast = { text, life: 3 };
  }

  events(evs: GameEvent[], s: GameState): void {
    const promoted = evs.some((e) => e.type === "promotion");
    for (const e of evs) {
      switch (e.type) {
        case "hit":
          this.floaters.push({
            x: e.x + (Math.random() - 0.5) * 10,
            y: e.y,
            text: `${e.crit ? "!" : e.onPlayer ? "-" : ""}${Math.max(1, Math.round(e.amount))}`,
            color: e.onPlayer ? COL.foe : e.crit ? COL.gold : COL.ink,
            life: 0.8,
            max: 0.8,
            size: e.crit ? 20 : 15,
          });
          break;
        case "aggro": {
          const f = s.foes.find((x) => x.id === e.id);
          if (f) this.floaters.push({ x: f.x, y: f.y, text: "!", color: COL.foe, life: 0.9, max: 0.9, size: 22 });
          break;
        }
        case "toast":
          this.say(e.text);
          break;
        case "levelUp":
          if (!promoted) this.say(`Niveau ${e.level} · coque et bouclier renforcés`);
          break;
        case "promotion":
          this.banners.push({ kind: "promo", grade: e.grade, life: 4.5, max: 4.5 });
          break;
        case "questDone":
          this.banners.push({ kind: "quest", index: e.index, life: 4, max: 4 });
          break;
        case "chapterDone":
          this.banners.push({ kind: "chapter", chapter: e.chapter, life: 5, max: 5 });
          break;
        case "siteDone": {
          const spec = SITES_KINDS.find((k) => k.kind === e.kind);
          const line =
            e.kind === "archive"
              ? `« ${lastArchive(s.progress)} »`
              : `+${(spec?.credits ?? 0) * s.progress.level} crédits · +${(spec?.parts ?? 0) + Math.floor(s.progress.level / 10)} pièces${spec?.insignes ? ` · +${spec.insignes} insigne` : ""}`;
          this.banners.push({
            kind: "site",
            title: spec?.name ?? "Site",
            line,
            life: e.kind === "archive" ? 8 : 4,
            max: e.kind === "archive" ? 8 : 4,
          });
          break;
        }
        case "unlock":
          this.say(
            e.what === "forge"
              ? "Le réseau Lumen localise la Forge : destination de saut ajoutée"
              : "Rayon de récupération installé · touchez une épave pour la vider",
          );
          break;
        case "beacon":
          this.say(`Balise ${e.index + 1} rallumée`);
          break;
        case "mineDone":
          this.floaters.push({
            x: e.x,
            y: e.y,
            text: `+${e.n} ${ORES.find((o) => o.kind === e.ore)?.name ?? ""}`,
            color: ORE_COL[e.ore],
            life: 1.4,
            max: 1.4,
            size: 15,
          });
          break;
        case "itemUse":
          this.floaters.push({
            x: e.x,
            y: e.y - 20,
            text: ITEMS.find((it) => it.id === e.id)?.short ?? "",
            color: ITEM_COL[e.id],
            life: 1.2,
            max: 1.2,
            size: 15,
          });
          break;
        case "salvageDone":
          this.floaters.push({
            x: e.x,
            y: e.y,
            text: e.parts ? `+${e.parts} pièce${e.parts > 1 ? "s" : ""}` : "Épave vidée",
            color: "#6dffb0",
            life: 1.4,
            max: 1.4,
            size: 15,
          });
          break;
        case "jumpCancel":
          this.say(e.reason);
          break;
        case "jumpEnd":
          this.say(`Arrivée : ${destination(e.dest).name}`);
          break;
        case "discover":
          this.say(`${destination(e.dest).name} ajouté aux destinations de saut`);
          break;
        case "respawn":
          this.say(`Remorqué à ${stationDef(s.progress.home).name} : soute intacte, coque à réparer`);
          break;
        case "bossSpawn": {
          const boss = s.foes.find((f) => f.id === e.id);
          this.say(
            boss?.type === "queen"
              ? "La Reine de l'essaim sort de son nid !"
              : boss?.type === "varek"
                ? "Varek sort de la Forge sur le « Brasier » !"
                : boss?.type === "hurlant"
                  ? "Le croiseur « Hurlant » lève l'ancre !"
                  : boss?.type === "watcher"
                    ? "Au fond du Puits, le Veilleur ouvre l'œil."
                    : boss?.type === "other"
                      ? "Quelqu'un pilote votre vaisseau, de l'autre côté."
                      : `« ${boss?.name ?? "Croc"} » sort de l'ombre du relais !`,
          );
          break;
        }
        case "pickup":
          if (e.kind === "scrap")
            this.floaters.push({
              x: s.player.x,
              y: s.player.y - 20,
              text: `+${e.value} ferraille`,
              color: COL.gold,
              life: 1,
              max: 1,
              size: 13,
            });
          break;
        default:
          break;
      }
    }
  }

  draw(c: CanvasRenderingContext2D, s: GameState, view: View, ui: UiState, dt: number, W: number, H: number): void {
    this.time += dt;
    ui.buttons = [];
    this.panels = [];
    c.clearRect(0, 0, W, H);
    const P = s.player;
    const compact = W < 600 || H < 460;
    if (P.docked) return;
    const alive = P.dead <= 0;
    // Marks tied to the world stay in screen pixels; the panels grow with large screens, so that they do not shrink
    // into the corners of a 1080p or 1440p display.
    if (alive) this.drawWorldMarks(c, s, view, ui, W, H);
    this.drawFloaters(c, view, dt);
    if (alive) this.drawMenu(c, s, view, ui, dt);
    const k = compact ? 1 : hudScale(W, H);
    const w = W / k;
    const h = H / k;
    const first = ui.buttons.length;
    c.save();
    c.scale(k, k);
    this.drawPanels(c, s, w, h, compact, ui);
    this.drawBoss(c, s, w, compact);
    if (alive) {
      this.drawNav(c, s, ui, w, h, compact);
      const end = this.drawItems(c, s, ui, h, compact);
      this.drawAction(c, s, ui, w, h, end);
    }
    this.drawBanners(c, w, h, dt);
    c.restore();
    for (const b of ui.buttons.slice(first)) {
      b.x *= k;
      b.y *= k;
      b.w *= k;
      b.h *= k;
    }
    this.blocked = [...this.panels.map((p) => ({ x: p.x * k, y: p.y * k, w: p.w * k, h: p.h * k })), ...ui.buttons];
    if (!alive) {
      c.textAlign = "center";
      c.fillStyle = COL.foe;
      font(c, 26);
      c.fillText("Vaisseau détruit", W / 2, H / 2 - 10);
      c.fillStyle = COL.ink;
      font(c, 16, 600);
      c.fillText(`Remorquage vers ${stationDef(s.progress.home).name}…`, W / 2, H / 2 + 16);
    }
  }

  /**
   * Labels under the ships on show in the cities, within 1 100 u: the class, and what it takes to fly one (on board,
   * in the hangar, for sale now, or the grade and insignia it asks).
   */
  private drawShowcase(c: CanvasRenderingContext2D, s: GameState, view: View, W: number, H: number): void {
    const P = s.player;
    const p = s.progress;
    for (const sc of SHOWCASE) {
      if (stationHidden(p, sc.station)) continue;
      const at = stationDef(sc.station).at;
      const x = at.x + sc.at.x;
      const y = at.y + sc.at.y;
      const d = Math.hypot(x - P.x, y - P.y);
      if (d > 1100) continue;
      const cls = shipClass(sc.ship);
      const q = view.project(x, y, sc.h);
      if (!q.on || q.x < 0 || q.x > W || q.y < 0 || q.y > H) continue;
      const ly = q.y + cls.length * 0.42 * view.scale + 14;
      let status: string;
      let col: string;
      if (p.ship === sc.ship) [status, col] = ["À bord", COL.cy];
      else if (p.ships.includes(sc.ship)) [status, col] = ["Au hangar", COL.cy];
      else if (canBuyShip(p, sc.ship).ok)
        [status, col] = [`En vente · ${cls.insignes} insignes · ${cls.credits.toLocaleString("fr-FR")} cr`, COL.gold];
      else [status, col] = [`${GRADES[cls.grade].name} · ${cls.insignes} insignes`, COL.mute];
      c.save();
      c.globalAlpha = Math.min(1, (1100 - d) / 300);
      c.textAlign = "center";
      c.fillStyle = sc.gold ? COL.gold : COL.ink;
      fitText(c, sc.gold ? `${cls.name} · livrée dorée` : `${cls.name} · ${cls.role}`, q.x, ly, 220, 12, 700);
      c.fillStyle = col;
      fitText(c, status, q.x, ly + 15, 240, 11, 600);
      c.restore();
    }
  }

  private drawWorldMarks(
    c: CanvasRenderingContext2D,
    s: GameState,
    view: View,
    ui: UiState,
    W: number,
    H: number,
  ): void {
    const P = s.player;
    const k = view.scale;
    this.drawShowcase(c, s, view, W, H);
    for (const f of s.foes) {
      if (f.cloaked) continue;
      const p = view.project(f.x, f.y);
      const on = p.on && p.x > 0 && p.x < W && p.y > 0 && p.y < H;
      if (!on) {
        if (!f.aggro && !f.boss && Math.hypot(f.x - P.x, f.y - P.y) > 650) continue;
        const a = view.screenAngle(f.x, f.y);
        const m = 30;
        const r = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
        c.save();
        c.translate(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
        c.rotate(a);
        c.globalAlpha = f.aggro ? 0.95 : 0.5;
        c.fillStyle = f.boss || f.elite || f.decoy ? COL.gold : COL.foe;
        c.beginPath();
        c.moveTo(11, 0);
        c.lineTo(-5, -7);
        c.lineTo(-1, 0);
        c.lineTo(-5, 7);
        c.closePath();
        c.fill();
        c.restore();
        continue;
      }
      const R = foeRadius(f) * k;
      const locked = s.lock === f.id;
      const ordered = s.order?.target === f.id;
      if (locked || ordered) {
        const s2 = R + 9;
        c.strokeStyle = ordered ? COL.cy : COL.foe;
        c.lineWidth = 2;
        for (const [a1, b1] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          c.beginPath();
          c.moveTo(p.x + a1 * s2, p.y + b1 * (s2 - 7));
          c.lineTo(p.x + a1 * s2, p.y + b1 * s2);
          c.lineTo(p.x + a1 * (s2 - 7), p.y + b1 * s2);
          c.stroke();
        }
      }
      if (f.hp < f.max || locked || f.boss || f.decoy) {
        const w = Math.max(30, R * 2);
        c.fillStyle = "rgba(0,0,0,.6)";
        c.fillRect(p.x - w / 2, p.y - R - 14, w, 4);
        c.fillStyle = f.boss || f.elite || f.decoy ? COL.gold : COL.foe;
        // The decoy shows the health of the real one.
        const h = (f.decoy && s.foes.find((o) => o.id === f.pack)) || f;
        c.fillRect(p.x - w / 2, p.y - R - 14, (w * Math.max(0, h.hp)) / h.max, 4);
      }
      if (f.boss || f.elite || f.decoy || locked) {
        c.textAlign = "center";
        c.fillStyle = f.boss || f.elite || f.decoy ? COL.gold : COL.mute;
        font(c, 12);
        c.fillText(foeLabel(f), p.x, p.y - R - 19);
      }
      if (ordered && s.order) {
        c.textAlign = "center";
        c.fillStyle = COL.cy;
        font(c, 12);
        const t =
          s.order.type === "orbit"
            ? `Orbite ${PLAYER.orbitRange} u`
            : s.order.type === "approach"
              ? "Approche"
              : `Distance ${PLAYER.keepRange} u`;
        c.fillText(t, p.x, p.y + R + 22);
      }
    }
    const near = nearestStation(s);
    if (near.d < near.st.dock + 640) {
      const at = near.st.at;
      const p = view.project(at.x, at.y, -40);
      c.textAlign = "center";
      c.fillStyle = COL.ink;
      font(c, 14);
      const lift = (near.st.city ? 460 : 150) * k;
      c.fillText(near.st.name, p.x, p.y - lift);
      c.fillStyle = COL.mute;
      font(c, 12, 600);
      c.fillText(near.d < near.st.dock ? "Zone d'amarrage" : "Toucher la station pour amarrer", p.x, p.y - lift + 15);
    }
    this.drawSalvage(c, s, view);
    const qt = questTarget(s);
    if (qt) this.drawPointer(c, view, W, H, qt, Math.hypot(qt.x - P.x, qt.y - P.y), COL.gold);
    const ct = contractTarget(s);
    if (ct) this.drawPointer(c, view, W, H, ct, Math.hypot(ct.x - P.x, ct.y - P.y), CONTRACT_COL);
    const inc = s.incident;
    if (inc && inc.kind !== "ambush")
      this.drawPointer(c, view, W, H, inc, Math.hypot(inc.x - P.x, inc.y - P.y), INCIDENT_COL);
    if (s.assault) {
      const { at } = FIEFS[s.assault.post];
      this.drawPointer(c, view, W, H, at, Math.hypot(at.x - P.x, at.y - P.y), ROVER_COL, "!");
    }
    if (s.region === "orage")
      for (const i of openRelics(s)) {
        const q = STORM_SPOTS[i];
        this.drawPointer(c, view, W, H, q, Math.hypot(q.x - P.x, q.y - P.y), STORM_COL);
      }
    const rv = s.foes.find((f) => f.rover);
    if (rv) this.drawPointer(c, view, W, H, rv, Math.hypot(rv.x - P.x, rv.y - P.y), ROVER_COL);
    // Hidden sites: the spot once known, else the circle the probes narrowed it down to.
    for (const site of openSites(s)) {
      const fz = siteFuzz(s, site);
      if (fz === null) continue;
      const g = siteGuess(site, fz);
      if (fz === 0) {
        this.drawPointer(c, view, W, H, site, Math.hypot(site.x - P.x, site.y - P.y), EXPLORE_COL);
        continue;
      }
      // Behind the camera, a projection flips: the circle only shows in front of it.
      const p = view.project(g.x, g.y);
      if (p.on) {
        c.strokeStyle = "rgba(95,242,214,.55)";
        c.lineWidth = 1.5;
        c.setLineDash([8, 7]);
        c.lineDashOffset = -this.time * 10;
        c.beginPath();
        c.arc(p.x, p.y, fz * k, 0, TAU);
        c.stroke();
        c.setLineDash([]);
      }
      this.drawPointer(c, view, W, H, g, Math.hypot(g.x - P.x, g.y - P.y), EXPLORE_COL, "?");
    }
    void ui;
  }

  /** A diamond over a target, or an arrow at the screen edge toward it, with its distance. */
  private drawPointer(
    c: CanvasRenderingContext2D,
    view: View,
    W: number,
    H: number,
    qt: { x: number; y: number },
    dist: number,
    color: string,
    mark = "",
  ): void {
    {
      const p = view.project(qt.x, qt.y);
      const m = 50;
      const on = p.on && p.x > m && p.x < W - m && p.y > m + 20 && p.y < H - m;
      let px = p.x;
      let py = p.y - 40 - Math.sin(this.time * 3) * 3;
      if (!on) {
        const a = view.screenAngle(qt.x, qt.y);
        let r = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
        // Slid toward the centre, along its own direction, until it clears the panels and buttons (BOOST in
        // landscape): the arrow keeps pointing the right way.
        r = clearRadius(r, a, W, H, this.blocked);
        px = W / 2 + Math.cos(a) * r;
        py = H / 2 + Math.sin(a) * r;
        c.save();
        c.translate(px, py);
        c.rotate(a);
        c.fillStyle = color;
        c.beginPath();
        c.moveTo(24, 0);
        c.lineTo(15, -6);
        c.lineTo(15, 6);
        c.closePath();
        c.fill();
        c.restore();
      }
      c.save();
      c.translate(px, py);
      c.rotate(Math.PI / 4);
      c.fillStyle = "rgba(6,11,19,.85)";
      c.fillRect(-8, -8, 16, 16);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.strokeRect(-8, -8, 16, 16);
      c.restore();
      c.fillStyle = color;
      font(c, 12);
      c.textAlign = "center";
      c.fillText(fmtDist(dist), px, py + 25);
      if (mark) {
        font(c, 12, 800);
        c.fillText(mark, px, py + 4);
      }
    }
  }

  /** Beam progress over the wreck being emptied; a hint on the nearest full wreck. */
  private drawSalvage(c: CanvasRenderingContext2D, s: GameState, view: View): void {
    const P = s.player;
    const k = view.scale;
    const sv = s.salvage;
    if (sv) {
      const r = s.rocks[sv.rock];
      if (!r) return;
      const p = view.project(r.x, r.y);
      const R = rockRadius(r) * k;
      const w = Math.max(60, R * 1.6);
      const y = p.y - R - 22;
      c.fillStyle = "rgba(0,0,0,.65)";
      c.fillRect(p.x - w / 2, y, w, 6);
      const col = sv.mine ? ORE_COL[rockOre(r)] : "#6dffb0";
      c.fillStyle = col;
      c.fillRect(p.x - w / 2, y, (w * (sv.active ? sv.t : 0)) / salvageTime(r), 6);
      c.textAlign = "center";
      font(c, 12);
      c.fillText(
        sv.mine
          ? sv.active
            ? "Minage…"
            : "Approche du rocher…"
          : sv.active
            ? "Récupération…"
            : "Approche de l'épave…",
        p.x,
        y - 6,
      );
      return;
    }
    // The target of the shortcut button: a dashed ring and its key.
    const a = s.order || P.dead > 0 ? null : nearAction(s);
    if (!a || a.kind === "dock") return;
    const r = s.rocks[a.rock];
    const col = a.kind === "mine" ? ORE_COL[rockOre(r)] : "#6dffb0";
    const p = view.project(r.x, r.y);
    const R = (rockRadius(r) + 10) * k;
    c.strokeStyle = col;
    c.globalAlpha = 0.6;
    c.lineWidth = 1.5;
    c.setLineDash([6, 6]);
    c.lineDashOffset = -this.time * 12;
    c.beginPath();
    c.arc(p.x, p.y, R, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
    c.textAlign = "center";
    c.fillStyle = col;
    font(c, 12);
    c.fillText(`${a.label} · ${this.touch ? "toucher" : "R"}`, p.x, p.y - R - 6);
  }

  /** Large health bar of the boss at the top of the screen, once it is close or awake. */
  private drawBoss(c: CanvasRenderingContext2D, s: GameState, W: number, compact: boolean): void {
    const P = s.player;
    const b = s.foes.find((f) => (f.boss || f.rover) && (f.aggro || Math.hypot(f.x - P.x, f.y - P.y) < 1400));
    if (!b) return;
    const bw = Math.min(W - 40, compact ? 300 : 440);
    const bx = (W - bw) / 2;
    // Portrait phones: below the quest panel, which fills the top right corner.
    const by = W < 600 ? 216 : compact ? 108 : 70;
    c.fillStyle = "rgba(6,11,19,.82)";
    c.fillRect(bx - 8, by - 18, bw + 16, 34);
    c.textAlign = "center";
    c.fillStyle = COL.gold;
    font(c, 13);
    const phased =
      b.type === "queen" || b.type === "varek" || b.type === "hurlant" || b.type === "watcher" || b.type === "other";
    const mid = b.type === "hurlant" || b.type === "other" ? 0.65 : 0.6;
    const low = b.type === "watcher" ? 0.25 : 0.3;
    const phase = phased ? (b.hp / b.max <= low ? " · phase 3" : b.hp / b.max <= mid ? " · phase 2" : "") : "";
    const shielded = !!b.ward || (b.type === "hurlant" && s.foes.some((o) => o.pack === b.id && o.type === "jammer"));
    const title = b.rover ? `« ${b.name} » · boss errant` : b.name;
    c.fillText(`${title} · niv. ${b.lv}${phase}${shielded ? " · boucliers" : ""}`, W / 2, by - 4);
    c.fillStyle = "#1a0f08";
    c.fillRect(bx, by + 2, bw, 8);
    c.fillStyle = COL.gold;
    c.fillRect(bx, by + 2, (bw * Math.max(0, b.hp)) / b.max, 8);
    if (phased) {
      c.fillStyle = "rgba(6,11,19,.9)";
      for (const t of [low, mid]) c.fillRect(bx + bw * t - 1, by + 2, 2, 8);
    }
  }

  private drawFloaters(c: CanvasRenderingContext2D, view: View, dt: number): void {
    c.textAlign = "center";
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      if (f.life <= 0) {
        this.floaters.splice(i, 1);
        continue;
      }
      const p = view.project(f.x, f.y);
      const t = 1 - f.life / f.max;
      c.globalAlpha = Math.min(1, f.life * 2.5);
      font(c, f.size);
      c.fillStyle = "rgba(0,0,0,.6)";
      c.fillText(f.text, p.x + 1, p.y - 24 - t * 26 + 1);
      c.fillStyle = f.color;
      c.fillText(f.text, p.x, p.y - 24 - t * 26);
    }
    c.globalAlpha = 1;
  }

  private drawPanels(
    c: CanvasRenderingContext2D,
    s: GameState,
    W: number,
    H: number,
    compact: boolean,
    ui: UiState,
  ): void {
    const P = s.player;
    const pr = s.progress;
    const d = Math.hypot(P.x, P.y);
    const z = zoneAt(d);
    const gi = gradeAt(pr.level);
    this.panel(c, 12, 12, compact ? 190 : 250, compact ? 84 : 52);
    c.textAlign = "left";
    c.fillStyle = COL.ink;
    fitText(c, inMirror(pr, P.x, P.y) ? "Le Miroir" : z.name, 24, 34, compact ? 130 : 220, 18, 700);
    c.fillStyle = COL.mute;
    font(c, 13, 600);
    if (s.inRift) {
      c.fillStyle = "#7af7ff";
      fitText(c, "Faille · attraction gravitationnelle", 24, 52, compact ? 150 : 220, 13, 600);
    } else if (s.jammed) {
      c.fillStyle = "#ff7aa0";
      fitText(c, `Brouillage · radar ${Math.round(lockRange(s))} u`, 24, 52, compact ? 150 : 220, 13, 600);
    } else if (s.inAsh) {
      c.fillStyle = "#e9a46a";
      fitText(c, `Nuage de cendre · radar ${Math.round(lockRange(s))} u`, 24, 52, compact ? 150 : 220, 13, 600);
    } else c.fillText(`Ennemis niv. ${d < 650 ? levelAt(650) : foeLevelAt(pr, P.x, P.y)} · ${Math.round(d)} u`, 24, 52);
    if (compact) {
      c.fillStyle = COL.gold;
      fitText(c, `${GRADES[gi].name} · niv. ${pr.level}`, 24, 72, 120, 13, 700);
      c.fillStyle = "#0a111b";
      c.fillRect(24, 80, 130, 4);
      c.fillStyle = COL.cy;
      c.fillRect(24, 80, (130 * pr.xp) / xpNeeded(pr.level), 4);
      insignia(c, gi, 176, 54, 30);
    }
    const bw = compact ? 130 : 170;
    const by = H - 58;
    this.panel(c, 12, by - 24, bw + 24, 70);
    const mh = maxHull(pr);
    const low = P.hull / mh < 0.3;
    bar(c, 24, by, bw, P.hull, mh, low ? "#8f1f17" : "#8e9aa8", low ? COL.foe : "#eef3f8", "Coque");
    bar(c, 24, by + 24, bw, P.shield, maxShield(pr), "#1f7fb0", COL.cy, s.ionized ? "Bouclier coupé" : "Bouclier");
    // Afterburner gauge: amber, red while it refills after running dry.
    const ew = bw - 46;
    c.fillStyle = "#0a111b";
    c.fillRect(24, by + 38, ew, 4);
    c.fillStyle = P.drained ? COL.foe : P.boosting ? "#ffe08a" : COL.gold;
    c.fillRect(24, by + 38, ew * P.energy, 4);
    c.fillStyle = P.boosting ? "#ffe08a" : COL.mute;
    font(c, 10);
    c.textAlign = "right";
    c.fillText(this.touch ? "BOOST" : "BOOST ⇧", 24 + bw, by + 43);
    if (this.touch && P.dead <= 0) {
      // Held on-screen button, above the hull panel: the input layer tracks the finger that holds it.
      const r = 30;
      const cx = 12 + r + 4;
      const cy = this.boostY(s, H);
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.fillStyle = P.boosting ? "rgba(255,224,138,.28)" : "rgba(10,17,27,.6)";
      c.fill();
      c.lineWidth = 2;
      c.strokeStyle = P.drained ? COL.foe : COL.gold;
      c.stroke();
      c.beginPath();
      c.arc(cx, cy, r - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * P.energy);
      c.strokeStyle = P.boosting ? "#ffe08a" : "rgba(233,182,90,.7)";
      c.lineWidth = 3;
      c.stroke();
      c.fillStyle = P.drained ? COL.mute : "#ffe08a";
      c.textAlign = "center";
      font(c, 11, 700);
      c.fillText("BOOST", cx, cy + 4);
      ui.buttons.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, round: true, action: { type: "boost" } });
    }
    if (!compact) {
      const xw = Math.min(380, W - 640);
      const xx = (W - xw) / 2;
      if (xw > 140) {
        this.panel(c, xx - 12, 12, xw + 24, 46);
        insignia(c, gi, xx + 12, 35, 34);
        const bx = xx + 36;
        const bw2 = xw - 36;
        c.fillStyle = "#0a111b";
        c.fillRect(bx, 22, bw2, 6);
        const g = c.createLinearGradient(bx, 0, bx + bw2, 0);
        g.addColorStop(0, "#1f7fb0");
        g.addColorStop(1, COL.cy);
        c.fillStyle = g;
        c.fillRect(bx, 22, (bw2 * pr.xp) / xpNeeded(pr.level), 6);
        c.textAlign = "left";
        c.fillStyle = COL.gold;
        font(c, 15);
        c.fillText(GRADES[gi].name, bx, 48);
        c.textAlign = "right";
        c.fillStyle = COL.ink;
        font(c, 13);
        c.fillText(`niv. ${pr.level} · ${Math.floor(pr.xp)} / ${xpNeeded(pr.level)} XP`, bx + bw2, 48);
      }
    }
    const ms = compact ? 84 : 124;
    const mx = W - ms - 18;
    const my = 18;
    const frontier = missionDone(pr, "3.6");
    const abyss = missionDone(pr, "4.7");
    const reach = abyss ? 38500 : frontier ? 26500 : pr.level >= GRADES[ZONE_GRADES[2]].level ? 16500 : 9000;
    const sc = ms / 2 / reach;
    const ox = mx + ms / 2;
    const oy = my + ms / 2;
    c.fillStyle = "rgba(6,11,19,.8)";
    c.beginPath();
    c.arc(ox, oy, ms / 2 + 6, 0, TAU);
    c.fill();
    c.strokeStyle = "rgba(79,195,247,.4)";
    c.lineWidth = 1.5;
    c.stroke();
    ZONES.slice(0, abyss ? 5 : frontier ? 4 : reach > 10000 ? 3 : 2).forEach((zz, i) => {
      const open = i >= ZONE_GRADES.length || pr.level >= GRADES[ZONE_GRADES[i]].level;
      c.strokeStyle = open ? "rgba(79,195,247,.5)" : "rgba(229,72,59,.5)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(ox, oy, zz.outer * sc, 0, TAU);
      c.stroke();
    });
    c.fillStyle = COL.cy;
    c.fillRect(ox - 2, oy - 2, 4, 4);
    c.fillStyle = COL.foe;
    for (const f of s.foes) if (!f.cloaked) c.fillRect(ox + f.x * sc - 1, oy + f.y * sc - 1, 2, 2);
    // Jammers stand out on the minimap: the radar cannot lock them from inside their field.
    c.fillStyle = "#ff7aa0";
    for (const f of s.foes) if (f.type === "jammer") c.fillRect(ox + f.x * sc - 2, oy + f.y * sc - 2, 4, 4);
    c.fillStyle = pr.questIndex > 2 ? COL.cy : COL.gold;
    c.fillRect(ox + RELAY.x * sc - 1.5, oy + RELAY.y * sc - 1.5, 3, 3);
    if (pr.known.kappa) {
      c.fillStyle = "#5fd38d";
      c.fillRect(ox + KAPPA.x * sc - 2, oy + KAPPA.y * sc - 2, 4, 4);
    }
    if (pr.known.vigilant) {
      c.fillStyle = COL.mute;
      c.fillRect(ox + VIGILANT.x * sc - 1.5, oy + VIGILANT.y * sc - 1.5, 3, 3);
    }
    if (pr.known.lumen) {
      c.fillStyle = "#5ff2d6";
      c.fillRect(ox + LUMEN.x * sc - 2.5, oy + LUMEN.y * sc - 2.5, 5, 5);
    }
    if (pr.known.forge) {
      c.fillStyle = "#ff8a2a";
      c.fillRect(ox + FORGE.x * sc - 2, oy + FORGE.y * sc - 2, 4, 4);
    }
    if (pr.known.citadel) {
      c.fillStyle = "#ffb74d";
      c.fillRect(ox + CITADEL.x * sc - 2.5, oy + CITADEL.y * sc - 2.5, 5, 5);
    }
    if (pr.known.phare) {
      c.fillStyle = "#9ff6ff";
      c.fillRect(ox + PHARE.x * sc - 2, oy + PHARE.y * sc - 2, 4, 4);
    }
    if (pr.known.envers) {
      c.fillStyle = "#c9b0ff";
      c.fillRect(ox + ENVERS.x * sc - 2, oy + ENVERS.y * sc - 2, 4, 4);
    }
    for (const rg of REGIONS) {
      if (Math.hypot(rg.relay.x, rg.relay.y) > reach) continue;
      const on = pr.known[rg.dest];
      if (on && rg.id === "fiefs") {
        FIEFS.forEach((f, i) => {
          c.fillStyle = holds(pr, i) ? COL.cy : "#ff5a1e";
          c.fillRect(ox + f.at.x * sc - 1.5, oy + f.at.y * sc - 1.5, 3, 3);
        });
        continue;
      }
      const at = on ? rg.at : rg.relay;
      c.fillStyle = on ? rg.color : "#ff8a5a";
      c.fillRect(ox + at.x * sc - (on ? 2 : 1.5), oy + at.y * sc - (on ? 2 : 1.5), on ? 4 : 3, on ? 4 : 3);
    }
    const qt = questTarget(s);
    const ct = contractTarget(s);
    const inc = s.incident;
    for (const [t, col] of [
      [qt, COL.gold],
      [ct, CONTRACT_COL],
      [inc, INCIDENT_COL],
      [s.assault ? FIEFS[s.assault.post].at : undefined, ROVER_COL],
      [s.foes.find((f) => f.rover), ROVER_COL],
      ...openSites(s)
        .map((x) => ({ x, fz: siteFuzz(s, x) }))
        .filter((o) => o.fz !== null)
        .map((o) => [siteGuess(o.x, o.fz ?? 0), EXPLORE_COL] as const),
    ] as const) {
      if (!t) continue;
      c.save();
      c.translate(ox + t.x * sc, oy + t.y * sc);
      c.rotate(Math.PI / 4);
      c.fillStyle = col;
      c.fillRect(-3, -3, 6, 6);
      c.restore();
    }
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(ox + P.x * sc, oy + P.y * sc, 3, 0, TAU);
    c.fill();
    const pb = { x: mx - 50, y: 14, w: 36, h: 36 };
    this.panel(c, pb.x, pb.y, pb.w, pb.h);
    c.fillStyle = COL.ink;
    c.fillRect(pb.x + 12, pb.y + 11, 4, 14);
    c.fillRect(pb.x + 20, pb.y + 11, 4, 14);
    ui.buttons.push({ ...pb, action: { type: "pause" } });
    // The minimap opens the system map.
    ui.buttons.push({ x: mx - 6, y: my - 6, w: ms + 12, h: ms + 12, round: true, action: { type: "map" } });
    const mb = { x: mx - 50, y: 56, w: 36, h: 36 };
    this.panel(c, mb.x, mb.y, mb.w, mb.h);
    c.strokeStyle = COL.ink;
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(mb.x + 9, mb.y + 12);
    c.lineTo(mb.x + 15, mb.y + 9);
    c.lineTo(mb.x + 21, mb.y + 12);
    c.lineTo(mb.x + 27, mb.y + 9);
    c.lineTo(mb.x + 27, mb.y + 24);
    c.lineTo(mb.x + 21, mb.y + 27);
    c.lineTo(mb.x + 15, mb.y + 24);
    c.lineTo(mb.x + 9, mb.y + 27);
    c.closePath();
    c.moveTo(mb.x + 15, mb.y + 9);
    c.lineTo(mb.x + 15, mb.y + 24);
    c.moveTo(mb.x + 21, mb.y + 12);
    c.lineTo(mb.x + 21, mb.y + 27);
    c.stroke();
    ui.buttons.push({ ...mb, action: { type: "map" } });
    const q = QUEST[pr.questIndex];
    const fw = compact ? 182 : 250;
    const fy = my + ms + 16;
    const lx = W - fw;
    const mw = fw - 24;
    const folded = ui.folded.includes("quest");
    // Contract, then in-flight incident, under the quest.
    let y = fy;
    if (folded) {
      // One line: the step and its progress; credits wait for the station.
      this.panel(c, W - fw - 12, fy, fw, 34);
      let tail = "";
      let tailCol = COL.cy;
      if (q && pr.level < q.level) {
        tail = `niv. ${q.level}`;
        tailCol = COL.foe;
      } else if (q && q.goal > 1) tail = `${pr.questProgress} / ${q.goal}`;
      else if (q && qt) tail = fmtDist(Math.hypot(qt.x - P.x, qt.y - P.y));
      c.textAlign = "right";
      c.fillStyle = tailCol;
      font(c, 13);
      c.fillText(tail, W - 34, fy + 22);
      const tw = tail ? c.measureText(tail).width + 10 : 0;
      c.textAlign = "left";
      c.fillStyle = COL.ink;
      fitText(
        c,
        q ? `${q.id} · ${q.name}` : `Chapitre ${currentChapter(pr)} terminé`,
        lx,
        fy + 22,
        mw - 22 - tw,
        14,
        700,
      );
      chevron(c, W - 23, fy + 17, false, COL.mute);
      ui.buttons.push({ x: W - fw - 12, y: fy, w: fw, h: 34, action: { type: "fold", panel: "quest" } });
      y += 42;
    } else {
      this.panel(c, W - fw - 12, fy, fw, 76);
      c.textAlign = "right";
      font(c, 13);
      c.fillStyle = COL.gold;
      fitText(
        c,
        `${pr.credits} cr · ${pr.scrap} ferr.${pr.parts ? ` · ${pr.parts} p.` : ""}`,
        W - 24,
        fy + 19,
        mw - 50,
        13,
      );
      c.textAlign = "left";
      c.fillStyle = COL.mute;
      font(c, 11);
      c.fillText("QUÊTE", lx, fy + 19);
      chevron(c, lx + c.measureText("QUÊTE").width + 12, fy + 15, true, COL.mute);
      ui.buttons.push({ x: W - fw - 12, y: fy, w: fw, h: 76, action: { type: "fold", panel: "quest" } });
      if (q) {
        c.fillStyle = COL.ink;
        fitText(c, `${q.id} · ${q.name}`, lx, fy + 42, mw, compact ? 14 : 16, 700);
        if (pr.level >= q.level) {
          c.fillStyle = COL.cy;
          const t =
            q.goal > 1
              ? `${q.text} · ${pr.questProgress} / ${q.goal}`
              : qt
                ? `${q.text} · ${fmtDist(Math.hypot(qt.x - P.x, qt.y - P.y))}`
                : q.text;
          fitText(c, t, lx, fy + 63, mw, compact ? 12 : 14);
        } else {
          c.fillStyle = COL.foe;
          fitText(c, `Verrouillée · niveau ${q.level} requis`, lx, fy + 63, mw, compact ? 12 : 14);
        }
      } else {
        c.fillStyle = COL.ink;
        fitText(c, `Chapitre ${currentChapter(pr)} terminé`, lx, fy + 42, mw, 16, 700);
        c.fillStyle = COL.mute;
        fitText(c, questOver(pr) ? "Quête terminée · contrats en station" : "", lx, fy + 63, mw, 13);
      }
      y += 84;
    }
    // On a phone, a single panel: the incident, which runs against the clock, before the contract.
    const ctr = compact && s.incident ? null : pr.contract;
    if (ctr && folded) {
      const ct = contractTarget(s);
      const tail =
        ctr.goal > 1 ? `${ctr.progress} / ${ctr.goal}` : ct ? fmtDist(Math.hypot(ct.x - P.x, ct.y - P.y)) : "";
      this.panel(c, W - fw - 12, y, fw, 34);
      c.textAlign = "right";
      c.fillStyle = CONTRACT_COL;
      font(c, 13);
      c.fillText(tail, W - 24, y + 22);
      const tw = tail ? c.measureText(tail).width + 10 : 0;
      c.textAlign = "left";
      fitText(c, contractTitle(ctr), lx, y + 22, mw - tw, 13, 700);
      y += 42;
    } else if (ctr) {
      this.panel(c, W - fw - 12, y, fw, 50);
      c.textAlign = "left";
      c.fillStyle = COL.mute;
      font(c, 11);
      c.fillText(`CONTRAT · ${contractTitle(ctr).toUpperCase()}`, lx, y + 18);
      c.fillStyle = CONTRACT_COL;
      const ct = contractTarget(s);
      const tail =
        ctr.goal > 1
          ? ` · ${ctr.progress} / ${ctr.goal}`
          : ct
            ? ` · ${fmtDist(Math.hypot(ct.x - P.x, ct.y - P.y))}`
            : "";
      fitText(c, contractText(ctr) + tail, lx, y + 39, mw, compact ? 12 : 13);
      y += 58;
    }
    const ev = s.incident;
    if (ev) {
      this.panel(c, W - fw - 12, y, fw, 50);
      c.textAlign = "left";
      c.fillStyle = INCIDENT_COL;
      font(c, 11);
      c.fillText(INCIDENT_NAMES[ev.kind].toUpperCase(), lx, y + 18);
      c.textAlign = "right";
      c.fillText(`${Math.ceil(ev.time)} s`, W - 24, y + 18);
      c.textAlign = "left";
      c.fillStyle = COL.ink;
      const left = s.foes.filter((f) => f.incident).length;
      const d = fmtDist(Math.hypot(ev.x - P.x, ev.y - P.y));
      const text =
        ev.kind === "distress"
          ? `Abattre les assaillants · ${left} restant${left > 1 ? "s" : ""} · ${d}`
          : ev.kind === "cache"
            ? `Passer sur la cache · ${d}`
            : `Repousser les assaillants · ${left} restant${left > 1 ? "s" : ""}`;
      fitText(c, text, lx, y + 39, mw, compact ? 12 : 13);
      y += 58;
    }
    const g = s.assault;
    const siege = s.siege;
    if (g || siege) {
      this.panel(c, W - fw - 12, y, fw, 50);
      c.textAlign = "left";
      c.fillStyle = ROVER_COL;
      font(c, 11);
      const post = g?.post ?? siege?.post ?? 0;
      c.fillText(`${g ? "FIEF ATTAQUÉ" : "FIEF ENNEMI"} · ${fiefName(post).toUpperCase()}`, lx, y + 18);
      c.textAlign = "right";
      if (g && !g.wave)
        c.fillText(`${Math.floor(g.t / 60)}:${String(Math.floor(g.t % 60)).padStart(2, "0")}`, W - 24, y + 18);
      c.textAlign = "left";
      c.fillStyle = COL.ink;
      const n = (g ?? siege)?.left.length ?? 0;
      const { at } = FIEFS[post];
      const left = `${n} restant${n > 1 ? "s" : ""}`;
      const text = g
        ? g.wave
          ? `Vague ${g.wave} / ${ASSAULT_WAVES.length} · ${left}`
          : `Le rejoindre · ${fmtDist(Math.hypot(at.x - P.x, at.y - P.y))}`
        : n
          ? `Abattre la garnison · ${left}`
          : "Rester près du poste pour le prendre";
      fitText(c, text, lx, y + 39, mw, compact ? 12 : 13);
      y += 58;
    }
    this.sideBottom = y;
  }

  private drawMenu(c: CanvasRenderingContext2D, s: GameState, view: View, ui: UiState, dt: number): void {
    if (!ui.menu) return;
    const menu = ui.menu;
    menu.t += dt;
    const f = s.foes.find((x) => x.id === menu.target);
    if (!f || menu.t > 4) {
      ui.menu = null;
      return;
    }
    const p = view.project(f.x, f.y);
    const a0 = Math.min(1, menu.t * 6);
    const rr = 62;
    c.globalAlpha = a0;
    for (const [id, label, a] of MENU) {
      const bx = p.x + Math.cos(a) * rr * a0;
      const by = p.y + Math.sin(a) * rr * a0;
      const on = s.order?.target === f.id && s.order.type === id;
      c.fillStyle = on ? "rgba(79,195,247,.32)" : "rgba(6,11,19,.9)";
      c.beginPath();
      c.arc(bx, by, 21, 0, TAU);
      c.fill();
      c.strokeStyle = COL.cy;
      c.lineWidth = 1.5;
      c.stroke();
      tacticIcon(c, id, bx, by);
      c.fillStyle = COL.ink;
      font(c, 12);
      c.textAlign = "center";
      c.fillText(label, bx, by + 35);
      ui.buttons.push({
        x: bx - 26,
        y: by - 26,
        w: 52,
        h: 52,
        round: true,
        action: { type: "order", order: id, target: f.id },
      });
    }
    c.globalAlpha = 1;
  }

  private drawNav(
    c: CanvasRenderingContext2D,
    s: GameState,
    ui: UiState,
    W: number,
    H: number,
    compact: boolean,
  ): void {
    const P = s.player;
    const j = s.jump;
    if (j) {
      if (j.phase !== "charge") return;
      const k = Math.min(1, j.t / 3);
      const bw = Math.min(W - 24, 300);
      const bx = (W - bw) / 2;
      const by = H * 0.68;
      this.panel(c, bx, by, bw, 48);
      c.textAlign = "left";
      c.fillStyle = COL.cy;
      fitText(c, `Charge quantique · ${destination(j.dest).name}`, bx + 12, by + 20, bw - 24, 15, 700);
      c.fillStyle = "#0a111b";
      c.fillRect(bx + 12, by + 30, bw - 24, 7);
      c.fillStyle = COL.cy;
      c.fillRect(bx + 12, by + 30, (bw - 24) * k, 7);
      return;
    }
    if (s.relay) {
      const bw = Math.min(W - 24, 300);
      const bx = (W - bw) / 2;
      const by = H * 0.68;
      this.panel(c, bx, by, bw, 48, COL.cy);
      c.textAlign = "left";
      c.fillStyle = COL.cy;
      fitText(c, `Relais · ${destination(s.relay.dest).name} · réactivation…`, bx + 12, by + 20, bw - 24, 15, 700);
      c.fillStyle = "#0a111b";
      c.fillRect(bx + 12, by + 30, bw - 24, 7);
      c.fillStyle = COL.cy;
      c.fillRect(bx + 12, by + 30, (bw - 24) * Math.min(1, s.relay.t / WEST_RELAY.time), 7);
      return;
    }
    const holding = activeMission(s.progress)?.kind;
    const n = s.progress.questProgress + 1;
    const timer =
      holding === "hold"
        ? { text: `Relais ${n} de la ligne`, total: HOLD.time }
        : holding === "probe"
          ? { text: `Sonde de la faille ${n}`, total: RIFT.time }
          : holding === "log"
            ? { text: "Journal du Vigilant", total: MIRROR.log.time }
            : holding === "relight"
              ? { text: sentinelContested(s) ? "Sentinelle bloquée" : `Sentinelle ${n}`, total: MIRROR.relight.time }
              : null;
    if (timer && (s.hold > 0 || (holding === "relight" && s.holdWave > 0))) {
      const { total } = timer;
      const bw = Math.min(W - 24, 300);
      const bx = (W - bw) / 2;
      // Low on the screen: toasts sit up high.
      const by = H * 0.68;
      this.panel(c, bx, by, bw, 48, COL.gold);
      c.textAlign = "left";
      c.fillStyle = COL.gold;
      fitText(c, `${timer.text} · ${Math.floor(s.hold)} / ${total} s`, bx + 12, by + 20, bw - 24, 15, 700);
      c.fillStyle = "#0a111b";
      c.fillRect(bx + 12, by + 30, bw - 24, 7);
      c.fillStyle = COL.gold;
      c.fillRect(bx + 12, by + 30, ((bw - 24) * s.hold) / total, 7);
    }
    // The post being taken, or the Storm's relic: same place as the decoding of a hidden site.
    const work =
      s.siege && !s.siege.left.length && s.siege.hold > 0
        ? { text: `Prise de ${fiefName(s.siege.post)}…`, k: s.siege.hold / FIEF.time, col: COL.cy }
        : s.relic
          ? { text: "Relique de l'Orage · décodage…", k: s.relic.t / STORM.time, col: STORM_COL }
          : null;
    if (work) {
      const bw = Math.min(W - 24, 300);
      const bx = (W - bw) / 2;
      const by = H * 0.68;
      this.panel(c, bx, by, bw, 48, work.col);
      c.textAlign = "left";
      c.fillStyle = work.col;
      fitText(c, work.text, bx + 12, by + 20, bw - 24, 15, 700);
      c.fillStyle = "#0a111b";
      c.fillRect(bx + 12, by + 30, bw - 24, 7);
      c.fillStyle = work.col;
      c.fillRect(bx + 12, by + 30, (bw - 24) * Math.min(1, work.k), 7);
    }
    const dec = work ? null : s.decode;
    const site = dec ? openSites(s).find((x) => x.index === dec.index) : undefined;
    if (dec && site) {
      const bw = Math.min(W - 24, 300);
      const bx = (W - bw) / 2;
      // Low on the screen, where the jump charge shows (a jump ends decoding): toasts sit up high.
      const by = H * 0.68;
      this.panel(c, bx, by, bw, 48, EXPLORE_COL);
      c.textAlign = "left";
      c.fillStyle = EXPLORE_COL;
      fitText(
        c,
        `Décodage · ${siteSpec(site).name} · ${Math.floor(dec.t)} / ${EXPLORE.decode} s`,
        bx + 12,
        by + 20,
        bw - 24,
        15,
        700,
      );
      c.fillStyle = "#0a111b";
      c.fillRect(bx + 12, by + 30, bw - 24, 7);
      c.fillStyle = EXPLORE_COL;
      c.fillRect(bx + 12, by + 30, ((bw - 24) * dec.t) / EXPLORE.decode, 7);
    }
    // Docking and the beam are on the shortcut button (drawAction): the panel keeps the probe and the jumps.
    const rows: { label: string; detail: string; action: UiAction; off?: boolean }[] = [];
    if (s.dockOnArrival)
      rows.push({ label: "Approche de la station…", detail: fmtDist(nearestStation(s).d), action: { type: "dock" } });
    if (s.progress.level >= EXPLORE.level)
      rows.push({
        label: "Lancer une sonde",
        detail: s.probeStock ? `${s.probeStock} / ${EXPLORE.probes}` : "recharge",
        action: { type: "probe" },
        off: !s.probeStock,
      });
    // In combat the quantum drive is locked: the jump rows fold into one greyed line with the countdown.
    const fight = inCombat(s);
    if (fight) {
      const left = Math.ceil(combatLeft(s));
      rows.push({
        label: "Saut verrouillé · combat",
        detail: left > 0 ? `${left} s` : "ennemi",
        action: { type: "pause" },
        off: true,
      });
    }
    // Late in the game every destination is known: only the nearest are listed, the map has them all.
    const jumps = (fight ? [] : DESTINATIONS)
      .map((D) => ({ D, dd: Math.hypot(D.at.x - P.x, D.at.y - P.y) }))
      .filter(({ D, dd }) => s.progress.known[D.id] && dd > 500)
      .sort((a, b) => a.dd - b.dd);
    const bw = compact ? 190 : 230;
    const bh = compact ? 32 : 32;
    // Bottom right, under the quest and contract panels: the list of jumps shrinks to fit.
    const room = Math.floor((H - 12 - (this.sideBottom + 14) - 24) / (bh + 6)) - rows.length;
    const cap = Math.max(1, Math.min(compact ? 3 : 4, room));
    const shown = jumps.length > cap ? Math.max(0, cap - 1) : jumps.length;
    for (const { D, dd } of jumps.slice(0, shown))
      rows.push({ label: `Saut · ${D.name}`, detail: fmtDist(dd), action: { type: "jump", dest: D.id } });
    if (jumps.length > shown)
      rows.push({
        label: shown ? "Autres sauts · carte" : "Sauts · carte",
        detail: `+${jumps.length - shown}`,
        action: { type: "map" },
      });
    this.navX = W;
    if (!rows.length) return;
    if (ui.folded.includes("nav")) {
      // Folded: a strip in the corner, the count of choices (or the combat lock), a tap unfolds it.
      const fw = compact ? 150 : 180;
      const fh = 34;
      const fx = W - fw - 12;
      const fy = H - 12 - fh;
      this.navX = fx;
      this.panel(c, fx, fy, fw, fh);
      c.textAlign = "left";
      c.fillStyle = COL.ink;
      font(c, 13);
      c.fillText("NAVIGATION", fx + 12, fy + 22);
      const lock = rows.find((r) => r.off && r.action.type === "pause");
      c.textAlign = "right";
      c.fillStyle = lock ? COL.foe : s.dockOnArrival ? COL.gold : COL.cy;
      font(c, 12);
      // Every choice the unfolded panel offers, the map's jumps included: the count does not change with the room.
      const count = rows.filter((r) => !r.off && r.action.type !== "map").length + jumps.length - shown;
      c.fillText(lock ? lock.detail : String(count), fx + fw - 28, fy + 22);
      chevron(c, fx + fw - 15, fy + 17, true, COL.mute);
      ui.buttons.push({ x: fx, y: fy, w: fw, h: fh, action: { type: "fold", panel: "nav" } });
      return;
    }
    const ph = 24 + rows.length * (bh + 6);
    const bx = W - bw - 12;
    const by = H - 12 - ph;
    this.navX = bx;
    this.panel(c, bx, by, bw, ph);
    c.textAlign = "left";
    c.fillStyle = COL.mute;
    font(c, 11);
    c.fillText("NAVIGATION", bx + 12, by + 17);
    chevron(c, bx + bw - 18, by + 13, false, COL.mute);
    ui.buttons.push({ x: bx, y: by, w: bw, h: 22, action: { type: "fold", panel: "nav" } });
    rows.forEach((r, i) => {
      const y = by + 24 + i * (bh + 6);
      const dock = r.action.type === "dock";
      c.fillStyle = r.off ? "rgba(239,83,80,.08)" : dock ? "rgba(233,182,90,.12)" : "rgba(79,195,247,.1)";
      c.fillRect(bx + 8, y, bw - 16, bh);
      c.strokeStyle = r.off ? "rgba(239,83,80,.4)" : dock ? "rgba(233,182,90,.55)" : "rgba(79,195,247,.45)";
      c.lineWidth = 1;
      c.strokeRect(bx + 8.5, y + 0.5, bw - 17, bh - 1);
      c.fillStyle = r.off ? COL.mute : COL.ink;
      c.textAlign = "left";
      fitText(c, r.off ? r.label : `» ${r.label}`, bx + 16, y + bh / 2 + 5, bw - 92, compact ? 13 : 14, 700);
      c.textAlign = "right";
      c.fillStyle = r.off ? COL.foe : dock ? COL.gold : COL.cy;
      font(c, 12);
      c.fillText(r.detail, bx + bw - 16, y + bh / 2 + 5);
      if (!r.off) ui.buttons.push({ x: bx + 8, y, w: bw - 16, h: bh, action: r.action });
    });
  }

  /** Consumables the pilot can make or holds: the HUD shows their buttons. */
  private itemsOn(s: GameState) {
    return ITEMS.filter((it) => s.progress.level >= it.level || s.progress.items[it.id] > 0);
  }

  /** Touch layout, left column from the bottom: hull panel, consumables row, BOOST, shortcut. */
  private boostY(s: GameState, H: number): number {
    return (this.itemsOn(s).length ? H - 82 - 8 - 34 - 10 : H - 82) - 14 - 30;
  }

  /** Ore hold, over the consumables: fill, then a crystal and a count per ore aboard. */
  private drawHold(c: CanvasRenderingContext2D, s: GameState, x: number, base: number): void {
    const p = s.progress;
    const used = holdUsed(p);
    const max = holdMax(p);
    c.textAlign = "left";
    c.fillStyle = used >= max ? COL.gold : COL.mute;
    font(c, 11, 700);
    const label = `Soute ${used} / ${max}`;
    c.fillText(label, x, base);
    let cx = x + c.measureText(label).width + 12;
    if (!used) {
      c.fillStyle = COL.mute;
      font(c, 11);
      c.fillText("vide", cx, base);
      return;
    }
    for (const o of ORES) {
      const n = p.ore[o.kind];
      if (!n) continue;
      oreIcon(c, cx + 6, base - 4, 7, o.color);
      c.fillStyle = COL.ink;
      font(c, 12, 700);
      c.fillText(String(n), cx + 16, base);
      cx += 16 + c.measureText(String(n)).width + 10;
    }
  }

  /** Consumable buttons: keys 5 to 8 (d-pad on a gamepad). Returns the right edge of the row. */
  private drawItems(c: CanvasRenderingContext2D, s: GameState, ui: UiState, H: number, compact: boolean): number {
    const list = this.itemsOn(s);
    const hullRight = 12 + (compact ? 130 : 170) + 24;
    if (!list.length) return hullRight;
    const touch = this.touch;
    const size = touch ? 34 : 46;
    const gap = touch ? 6 : 8;
    const x0 = touch ? 12 : hullRight + 12;
    const y = touch ? H - 82 - 8 - size : H - 12 - size;
    list.forEach((it, i) => {
      const x = x0 + i * (size + gap);
      const n = s.progress.items[it.id];
      const col = ITEM_COL[it.id];
      const cd = s.itemCd[it.id] / it.cooldown;
      const live = (it.id === "nanites" && s.buffs.nanites > 0) || (it.id === "overcharge" && s.buffs.overcharge > 0);
      c.fillStyle = live ? "rgba(255,255,255,.12)" : "rgba(10,17,27,.72)";
      c.fillRect(x, y, size, size);
      c.strokeStyle = n ? col : "rgba(140,155,170,.35)";
      c.lineWidth = live ? 2.5 : 1.5;
      c.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
      itemIcon(c, it.id, x + size / 2, y + size / 2 - (touch ? 2 : 4), size * 0.36, n ? col : "rgba(140,155,170,.5)");
      if (cd > 0) {
        c.fillStyle = "rgba(0,0,0,.55)";
        c.fillRect(x + 1, y + 1 + (size - 2) * (1 - cd), size - 2, (size - 2) * cd);
      }
      c.textAlign = "right";
      c.fillStyle = n ? COL.ink : COL.mute;
      font(c, touch ? 11 : 13, 700);
      c.fillText(String(n), x + size - 4, y + size - 4);
      if (!touch) {
        c.textAlign = "left";
        c.fillStyle = COL.mute;
        font(c, 10, 700);
        c.fillText(String(ITEMS.indexOf(it) + 5), x + 4, y + 12);
      }
      if (n) ui.buttons.push({ x, y, w: size, h: size, action: { type: "item", id: it.id } });
    });
    if (!touch && s.progress.level >= MINING.level) this.drawHold(c, s, x0, y - 8);
    return x0 + list.length * (size + gap);
  }

  /** The shortcut: one button for what is at hand (dock, wreck, rock), key R, gamepad A away from foes. */
  private drawAction(c: CanvasRenderingContext2D, s: GameState, ui: UiState, W: number, H: number, left: number): void {
    const a = nearAction(s);
    if (!a) return;
    const col = a.kind === "dock" ? COL.gold : a.kind === "mine" ? ORE_COL[rockOre(s.rocks[a.rock])] : "#6dffb0";
    if (this.touch) {
      const r = 30;
      const cx = 12 + r + 4;
      const cy = this.boostY(s, H) - r - 12 - r;
      c.beginPath();
      c.arc(cx, cy, r, 0, TAU);
      c.fillStyle = "rgba(10,17,27,.7)";
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = col;
      c.stroke();
      c.fillStyle = col;
      c.textAlign = "center";
      fitText(c, a.short.toUpperCase(), cx, cy + 4, r * 1.7, 11, 800);
      ui.buttons.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, round: true, action: { type: "act" } });
      return;
    }
    const bw = 270;
    const bh = 42;
    let bx = Math.max((W - bw) / 2, left + 12);
    let by = H - 12 - bh;
    if (bx + bw > this.navX - 12) {
      bx = 12;
      by = H - 82 - 12 - bh;
    }
    c.fillStyle = "rgba(10,17,27,.78)";
    c.fillRect(bx, by, bw, bh);
    c.strokeStyle = col;
    c.lineWidth = 2;
    c.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    // Key badge.
    c.fillStyle = col;
    c.fillRect(bx + 8, by + 9, 24, 24);
    c.fillStyle = "#0a111b";
    c.textAlign = "center";
    font(c, 15, 800);
    c.fillText("R", bx + 20, by + 27);
    c.textAlign = "left";
    c.fillStyle = COL.ink;
    fitText(c, a.label, bx + 42, by + 27, bw - 110, 16, 700);
    c.textAlign = "right";
    c.fillStyle = col;
    font(c, 13);
    c.fillText(fmtDist(a.d), bx + bw - 12, by + 27);
    ui.buttons.push({ x: bx, y: by, w: bw, h: bh, action: { type: "act" } });
  }

  private drawBanners(c: CanvasRenderingContext2D, W: number, H: number, dt: number): void {
    const bn = this.banners[0];
    if (bn) {
      bn.life -= dt;
      if (bn.life <= 0) this.banners.shift();
      const a = Math.max(0, Math.min(1, bn.life, (bn.max - bn.life) * 3));
      const bw = Math.min(W - 24, 480);
      const bx = (W - bw) / 2;
      const by = H * 0.18;
      const gold = bn.kind !== "quest";
      c.globalAlpha = a;
      frame(c, bx, by, bw, 96, gold ? COL.gold : COL.cy);
      c.fillStyle = gold ? "rgba(233,182,90,.08)" : "rgba(79,195,247,.08)";
      c.fillRect(bx, by, bw, 96);
      let label: string;
      let title: string;
      let line: string;
      if (bn.kind === "promo") {
        insignia(c, bn.grade, bx + 46, by + 48, 68);
        label = "PROMOTION";
        title = GRADES[bn.grade].name;
        line = `Débloque : ${gradeUnlocks(bn.grade).join(", ")}`;
      } else {
        c.save();
        c.translate(bx + 46, by + 48);
        c.rotate(Math.PI / 4);
        c.strokeStyle = gold ? COL.gold : COL.cy;
        c.lineWidth = 2.5;
        c.strokeRect(-21, -21, 42, 42);
        c.restore();
        c.strokeStyle = gold ? COL.gold : COL.cy;
        c.lineWidth = 5;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(bx + 34, by + 49);
        c.lineTo(bx + 43, by + 58);
        c.lineTo(bx + 59, by + 39);
        c.stroke();
        c.lineCap = "butt";
        if (bn.kind === "site") {
          label = "SITE CACHÉ DÉCODÉ";
          title = bn.title;
          line = bn.line;
        } else if (bn.kind === "quest") {
          const q = QUEST[bn.index];
          label = `MISSION ACCOMPLIE · ${q.id}`;
          title = q.name;
          line = `+${q.xp} XP · +${q.credits} crédits${q.insignes ? ` · +${q.insignes} insigne${q.insignes > 1 ? "s" : ""}` : ""}`;
        } else {
          label = `CHAPITRE ${bn.chapter} TERMINÉ`;
          title = CHAPTERS[bn.chapter - 1]?.name ?? "";
          line = QUEST_END[bn.chapter - 1] ?? "Suite au prochain jalon.";
        }
      }
      c.textAlign = "left";
      c.fillStyle = COL.mute;
      font(c, 13);
      c.fillText(label, bx + 92, by + 28);
      c.fillStyle = gold ? COL.gold : COL.cy;
      fitText(c, title, bx + 92, by + 56, bw - 104, 27, 700);
      c.fillStyle = COL.ink;
      // Long lines (archives) wrap on two lines rather than shrink.
      font(c, 13);
      if (c.measureText(line).width > bw - 104) {
        const words = line.split(" ");
        let cut = Math.ceil(words.length / 2);
        while (cut > 1 && c.measureText(words.slice(0, cut).join(" ")).width > bw - 104) cut--;
        fitText(c, words.slice(0, cut).join(" "), bx + 92, by + 74, bw - 104, 13);
        fitText(c, words.slice(cut).join(" "), bx + 92, by + 90, bw - 104, 13);
      } else fitText(c, line, bx + 92, by + 80, bw - 104, 14);
      c.globalAlpha = 1;
    }
    if (this.toast.life > 0) {
      this.toast.life -= dt;
      c.globalAlpha = Math.min(1, this.toast.life);
      c.textAlign = "center";
      font(c, 18);
      const tw = Math.min(W - 24, c.measureText(this.toast.text).width + 36);
      const ty = this.banners.length
        ? H * 0.18 + 136
        : W < 600
          ? Math.max(H * 0.26, 268, this.sideBottom + 30)
          : H * 0.26;
      frame(c, W / 2 - tw / 2, ty - 26, tw, 38);
      c.fillStyle = COL.gold;
      fitText(c, this.toast.text, W / 2, ty, tw - 20, 18, 700);
      c.globalAlpha = 1;
    }
  }
}
