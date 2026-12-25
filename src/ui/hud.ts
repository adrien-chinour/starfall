import type { Vec } from "../core/math.ts";
import { gradeAt, GRADES } from "../data/grades.ts";
import { DESTINATIONS, QUEST, RELAY, STATION, type DestId } from "../data/quest.ts";
import { PLAYER, STATION_RULES, xpNeeded } from "../data/tuning.ts";
import { levelAt, zoneAt, ZONES } from "../data/zones.ts";
import { foeRadius } from "../game/combat.ts";
import { destination } from "../game/player.ts";
import { activeMission } from "../game/progress.ts";
import { maxHull, maxShield, type GameEvent, type GameState, type OrderType } from "../game/state.ts";
import type { View } from "../render/view.ts";
import { bar, COL, fitText, fmtDist, font, frame, insignia, tacticIcon, TAU } from "./draw.ts";

export type UiAction =
  | { type: "jump"; dest: DestId }
  | { type: "dock" }
  | { type: "pause" }
  | { type: "order"; order: OrderType; target: number };

export interface Button {
  x: number;
  y: number;
  w: number;
  h: number;
  action: UiAction;
  round?: boolean;
}

export interface UiState {
  menu: { target: number; t: number } | null;
  buttons: Button[];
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
  | { kind: "quest"; index: number; life: number; max: number }
  | { kind: "chapter"; life: number; max: number };

/** Mission target in the world, for the gold marker and the minimap. */
export function questTarget(s: GameState): Vec | null {
  const m = activeMission(s.progress);
  if (!m) return null;
  if (m.kind === "reach" && m.at) return m.at;
  if (m.kind === "boss") return s.foes.find((f) => f.boss) ?? RELAY;
  if (m.kind === "edge") {
    const P = s.player;
    const d = Math.hypot(P.x, P.y);
    const r = ZONES[0].outer + 60;
    return d < 1 ? { x: 0, y: -r } : { x: (P.x / d) * r, y: (P.y / d) * r };
  }
  return null;
}

export class Hud {
  private floaters: Floater[] = [];
  private banners: Banner[] = [];
  private toast = { text: "", life: 0 };
  private time = 0;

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
          this.banners.push({ kind: "chapter", life: 5, max: 5 });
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
          this.say("Remorqué à la station Origine : soute intacte, coque à réparer");
          break;
        case "bossSpawn":
          this.say("« Croc » sort de l'ombre du relais !");
          break;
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
    c.clearRect(0, 0, W, H);
    const P = s.player;
    const compact = W < 600 || H < 460;
    if (P.docked) return;
    const alive = P.dead <= 0;
    if (alive) this.drawWorldMarks(c, s, view, ui, W, H);
    this.drawFloaters(c, view, dt);
    this.drawPanels(c, s, W, H, compact, ui);
    if (alive) {
      this.drawMenu(c, s, view, ui, dt);
      this.drawNav(c, s, ui, W, H, compact);
    }
    this.drawBanners(c, W, H, dt);
    if (!alive) {
      c.textAlign = "center";
      c.fillStyle = COL.foe;
      font(c, 26);
      c.fillText("Vaisseau détruit", W / 2, H / 2 - 10);
      c.fillStyle = COL.ink;
      font(c, 16, 600);
      c.fillText("Remorquage vers la station Origine…", W / 2, H / 2 + 16);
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
    for (const f of s.foes) {
      const p = view.project(f.x, f.y);
      const on = p.on && p.x > 0 && p.x < W && p.y > 0 && p.y < H;
      if (!on) {
        if (!f.aggro && !f.boss && Math.hypot(f.x - P.x, f.y - P.y) > 650) continue;
        const a = Math.atan2(p.y - H / 2, p.x - W / 2);
        const m = 30;
        const r = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
        c.save();
        c.translate(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
        c.rotate(a);
        c.globalAlpha = f.aggro ? 0.95 : 0.5;
        c.fillStyle = f.boss || f.elite ? COL.gold : COL.foe;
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
      if (f.hp < f.max || locked || f.boss) {
        const w = Math.max(30, R * 2);
        c.fillStyle = "rgba(0,0,0,.6)";
        c.fillRect(p.x - w / 2, p.y - R - 14, w, 4);
        c.fillStyle = f.boss || f.elite ? COL.gold : COL.foe;
        c.fillRect(p.x - w / 2, p.y - R - 14, (w * Math.max(0, f.hp)) / f.max, 4);
      }
      if (f.boss || f.elite || locked) {
        c.textAlign = "center";
        c.fillStyle = f.boss || f.elite ? COL.gold : COL.mute;
        font(c, 12);
        c.fillText(
          f.boss ? `« ${f.name} » · niv. ${f.lv}` : `${f.elite ? "Élite · " : ""}niv. ${f.lv}`,
          p.x,
          p.y - R - 19,
        );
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
    const dSt = Math.hypot(P.x - STATION.x, P.y - STATION.y);
    if (dSt < 900) {
      const p = view.project(STATION.x, STATION.y, -40);
      c.textAlign = "center";
      c.fillStyle = COL.ink;
      font(c, 14);
      c.fillText("Station Origine", p.x, p.y - 150 * k);
      c.fillStyle = COL.mute;
      font(c, 12, 600);
      c.fillText(
        dSt < STATION_RULES.dockRadius ? "Zone d'amarrage" : "Toucher la station pour amarrer",
        p.x,
        p.y - 150 * k + 15,
      );
    }
    const qt = questTarget(s);
    if (qt) {
      const p = view.project(qt.x, qt.y);
      const m = 50;
      const on = p.on && p.x > m && p.x < W - m && p.y > m + 20 && p.y < H - m;
      let px = p.x;
      let py = p.y - 40 - Math.sin(this.time * 3) * 3;
      if (!on) {
        const a = Math.atan2(p.y - H / 2, p.x - W / 2);
        const r = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6));
        px = W / 2 + Math.cos(a) * r;
        py = H / 2 + Math.sin(a) * r;
        c.save();
        c.translate(px, py);
        c.rotate(a);
        c.fillStyle = COL.gold;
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
      c.strokeStyle = COL.gold;
      c.lineWidth = 2;
      c.strokeRect(-8, -8, 16, 16);
      c.restore();
      c.fillStyle = COL.gold;
      font(c, 12);
      c.textAlign = "center";
      c.fillText(fmtDist(Math.hypot(qt.x - P.x, qt.y - P.y)), px, py + 25);
    }
    void ui;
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
    frame(c, 12, 12, compact ? 190 : 250, compact ? 84 : 52);
    c.textAlign = "left";
    c.fillStyle = COL.ink;
    fitText(c, z.name, 24, 34, compact ? 130 : 220, 18, 700);
    c.fillStyle = COL.mute;
    font(c, 13, 600);
    c.fillText(`Ennemis niv. ${levelAt(Math.max(d, 650))} · ${Math.round(d)} u`, 24, 52);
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
    const by = H - 50;
    frame(c, 12, by - 24, bw + 24, 62);
    const mh = maxHull(pr.level);
    const low = P.hull / mh < 0.3;
    bar(c, 24, by, bw, P.hull, mh, low ? "#8f1f17" : "#8e9aa8", low ? COL.foe : "#eef3f8", "Coque");
    bar(c, 24, by + 24, bw, P.shield, maxShield(pr.level), "#1f7fb0", COL.cy, "Bouclier");
    if (!compact) {
      const xw = Math.min(380, W - 640);
      const xx = (W - xw) / 2;
      if (xw > 140) {
        frame(c, xx - 12, 12, xw + 24, 46);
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
    const sc = ms / 2 / 9000;
    const ox = mx + ms / 2;
    const oy = my + ms / 2;
    c.fillStyle = "rgba(6,11,19,.8)";
    c.beginPath();
    c.arc(ox, oy, ms / 2 + 6, 0, TAU);
    c.fill();
    c.strokeStyle = "rgba(79,195,247,.4)";
    c.lineWidth = 1.5;
    c.stroke();
    ZONES.slice(0, 2).forEach((zz, i) => {
      c.strokeStyle = i === 0 || pr.level >= GRADES[2].level ? "rgba(79,195,247,.5)" : "rgba(229,72,59,.5)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(ox, oy, zz.outer * sc, 0, TAU);
      c.stroke();
    });
    c.fillStyle = COL.cy;
    c.fillRect(ox - 2, oy - 2, 4, 4);
    c.fillStyle = COL.foe;
    for (const f of s.foes) c.fillRect(ox + f.x * sc - 1, oy + f.y * sc - 1, 2, 2);
    c.fillStyle = pr.questIndex > 2 ? COL.cy : COL.gold;
    c.fillRect(ox + RELAY.x * sc - 1.5, oy + RELAY.y * sc - 1.5, 3, 3);
    const qt = questTarget(s);
    if (qt) {
      c.save();
      c.translate(ox + qt.x * sc, oy + qt.y * sc);
      c.rotate(Math.PI / 4);
      c.fillStyle = COL.gold;
      c.fillRect(-3, -3, 6, 6);
      c.restore();
    }
    c.fillStyle = "#fff";
    c.beginPath();
    c.arc(ox + P.x * sc, oy + P.y * sc, 3, 0, TAU);
    c.fill();
    const pb = { x: mx - 50, y: 14, w: 36, h: 36 };
    frame(c, pb.x, pb.y, pb.w, pb.h);
    c.fillStyle = COL.ink;
    c.fillRect(pb.x + 12, pb.y + 11, 4, 14);
    c.fillRect(pb.x + 20, pb.y + 11, 4, 14);
    ui.buttons.push({ ...pb, action: { type: "pause" } });
    const q = QUEST[pr.questIndex];
    const fw = compact ? 182 : 250;
    const fy = my + ms + 16;
    const lx = W - fw;
    const mw = fw - 24;
    frame(c, W - fw - 12, fy, fw, 76);
    c.textAlign = "right";
    font(c, 13);
    c.fillStyle = COL.gold;
    c.fillText(`${pr.credits} cr · ${pr.scrap} ferr.`, W - 24, fy + 19);
    c.textAlign = "left";
    c.fillStyle = COL.mute;
    font(c, 11);
    c.fillText("QUÊTE", lx, fy + 19);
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
      fitText(c, "Chapitre 1 terminé", lx, fy + 42, mw, 16, 700);
      c.fillStyle = COL.mute;
      fitText(c, "La suite au prochain jalon", lx, fy + 63, mw, 13);
    }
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
      frame(c, bx, by, bw, 48);
      c.textAlign = "left";
      c.fillStyle = COL.cy;
      fitText(c, `Charge quantique · ${destination(j.dest).name}`, bx + 12, by + 20, bw - 24, 15, 700);
      c.fillStyle = "#0a111b";
      c.fillRect(bx + 12, by + 30, bw - 24, 7);
      c.fillStyle = COL.cy;
      c.fillRect(bx + 12, by + 30, (bw - 24) * k, 7);
      return;
    }
    const rows: { label: string; detail: string; action: UiAction }[] = [];
    const dSt = Math.hypot(P.x - STATION.x, P.y - STATION.y);
    if (dSt < 700)
      rows.push({
        label: s.dockOnArrival ? "Approche de la station…" : "Amarrer · Station Origine",
        detail: fmtDist(dSt),
        action: { type: "dock" },
      });
    for (const D of DESTINATIONS) {
      const dd = Math.hypot(D.at.x - P.x, D.at.y - P.y);
      if (s.progress.known[D.id] && dd > 500)
        rows.push({ label: `Saut · ${D.name}`, detail: fmtDist(dd), action: { type: "jump", dest: D.id } });
    }
    if (!rows.length) return;
    const bw = compact ? 190 : 250;
    const bh = compact ? 32 : 36;
    const ph = 24 + rows.length * (bh + 6);
    const bx = compact ? W - bw - 12 : (W - bw) / 2;
    const by = H - 12 - ph;
    frame(c, bx, by, bw, ph);
    c.textAlign = "left";
    c.fillStyle = COL.mute;
    font(c, 11);
    c.fillText("NAVIGATION", bx + 12, by + 17);
    rows.forEach((r, i) => {
      const y = by + 24 + i * (bh + 6);
      const dock = r.action.type === "dock";
      c.fillStyle = dock ? "rgba(233,182,90,.12)" : "rgba(79,195,247,.1)";
      c.fillRect(bx + 8, y, bw - 16, bh);
      c.strokeStyle = dock ? "rgba(233,182,90,.55)" : "rgba(79,195,247,.45)";
      c.lineWidth = 1;
      c.strokeRect(bx + 8.5, y + 0.5, bw - 17, bh - 1);
      c.fillStyle = COL.ink;
      c.textAlign = "left";
      fitText(c, `» ${r.label}`, bx + 16, y + bh / 2 + 5, bw - 96, compact ? 13 : 15, 700);
      c.textAlign = "right";
      c.fillStyle = dock ? COL.gold : COL.cy;
      font(c, 12);
      c.fillText(r.detail, bx + bw - 16, y + bh / 2 + 5);
      ui.buttons.push({ x: bx + 8, y, w: bw - 16, h: bh, action: r.action });
    });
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
        const g = GRADES[bn.grade];
        insignia(c, bn.grade, bx + 46, by + 48, 68);
        label = "PROMOTION";
        title = g.name;
        line = `Débloque : ${g.unlock}`;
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
        if (bn.kind === "quest") {
          const q = QUEST[bn.index];
          label = `MISSION ACCOMPLIE · ${q.id}`;
          title = q.name;
          line = `+${q.xp} XP · +${q.credits} crédits${q.insignes ? ` · +${q.insignes} insigne${q.insignes > 1 ? "s" : ""}` : ""}`;
        } else {
          label = "CHAPITRE 1 TERMINÉ";
          title = "Le cadet";
          line = "Le Champ de débris vous attend. Suite au prochain jalon.";
        }
      }
      c.textAlign = "left";
      c.fillStyle = COL.mute;
      font(c, 13);
      c.fillText(label, bx + 92, by + 28);
      c.fillStyle = gold ? COL.gold : COL.cy;
      fitText(c, title, bx + 92, by + 56, bw - 104, 27, 700);
      c.fillStyle = COL.ink;
      fitText(c, line, bx + 92, by + 80, bw - 104, 14);
      c.globalAlpha = 1;
    }
    if (this.toast.life > 0) {
      this.toast.life -= dt;
      c.globalAlpha = Math.min(1, this.toast.life);
      c.textAlign = "center";
      font(c, 18);
      const tw = Math.min(W - 24, c.measureText(this.toast.text).width + 36);
      const ty = this.banners.length ? H * 0.18 + 136 : H * 0.26;
      frame(c, W / 2 - tw / 2, ty - 26, tw, 38);
      c.fillStyle = COL.gold;
      fitText(c, this.toast.text, W / 2, ty, tw - 20, 18, 700);
      c.globalAlpha = 1;
    }
  }
}
