import { mineable } from "../game/industry.ts";
import { ITEMS } from "../data/industry.ts";
import { clamp, type Vec } from "../core/math.ts";
import { DESTINATIONS } from "../data/quest.ts";
import { foeRadius } from "../game/combat.ts";
import { isWreck, salvageable } from "../game/salvage.ts";
import type { Command } from "../game/sim.ts";
import type { GameState, OrderType } from "../game/state.ts";
import { nearestStation, openStations } from "../game/station.ts";
import { rockRadius, rocksNear } from "../game/world.ts";
import type { View } from "../render/view.ts";
import type { Fold, UiAction, UiState } from "../ui/hud.ts";

export interface InputHooks {
  pause(): void;
  map(): void;
  /** Folds or unfolds a HUD panel. */
  fold(panel: Fold): void;
  click(): void;
  active(): boolean;
}

const ORDER_CYCLE: OrderType[] = ["orbit", "keep", "approach"];

/** Mouse, touch, keyboard and gamepad, turned into simulation commands and HUD actions. */
export class Input {
  private pending: Command = {};
  private keys = new Set<string>();
  private touches = new Map<number, Vec>();
  private pinch: { d: number; zoom: number } | null = null;
  private dragging = false;
  /** Screen point of the finger or button that guides the ship, re-aimed every step while held. */
  private drag: { id: number; at: Vec } | null = null;
  private padPrev: boolean[] = [];
  /** Pointer holding the on-screen boost button; kept out of the touches so it never starts a pinch. */
  private boostId: number | null = null;
  device: "pointer" | "keys" | "pad" = "pointer";

  private el: HTMLElement;
  private view: View;
  private state: () => GameState;
  private ui: UiState;
  private hooks: InputHooks;

  constructor(el: HTMLElement, view: View, state: () => GameState, ui: UiState, hooks: InputHooks) {
    this.el = el;
    this.view = view;
    this.state = state;
    this.ui = ui;
    this.hooks = hooks;
    el.addEventListener("pointerdown", (e) => this.down(e));
    el.addEventListener("pointermove", (e) => this.move(e));
    el.addEventListener("pointerup", (e) => this.up(e));
    el.addEventListener("pointercancel", (e) => this.up(e));
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      this.pending.dest = null;
    });
    el.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.zoomBy(Math.exp(-e.deltaY * 0.0012));
      },
      { passive: false },
    );
    window.addEventListener("keydown", (e) => this.key(e, true));
    window.addEventListener("keyup", (e) => this.key(e, false));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.boostId = null;
    });
  }

  private pos(e: PointerEvent): Vec {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  zoomBy(f: number): void {
    this.view.zoom = clamp(this.view.zoom * f, 0.55, 1.45);
  }

  act(a: UiAction): void {
    this.hooks.click();
    if (a.type === "jump") this.pending.jump = a.dest;
    else if (a.type === "dock") this.pending.dock = true;
    else if (a.type === "act") this.pending.act = true;
    else if (a.type === "item") this.pending.item = a.id;
    else if (a.type === "probe") this.pending.probe = true;
    else if (a.type === "map") this.hooks.map();
    else if (a.type === "fold") this.hooks.fold(a.panel);
    else if (a.type === "pause") this.hooks.pause();
    else if (a.type === "boost") return;
    else {
      this.pending.order = { type: a.order, target: a.target };
      this.ui.menu = null;
    }
  }

  private button(p: Vec): boolean {
    for (const b of this.ui.buttons) {
      const hit = b.round
        ? Math.hypot(p.x - (b.x + b.w / 2), p.y - (b.y + b.h / 2)) < b.w / 2
        : p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
      if (hit) {
        this.act(b.action);
        return true;
      }
    }
    return false;
  }

  private down(e: PointerEvent): void {
    if (!this.hooks.active()) return;
    this.el.setPointerCapture(e.pointerId);
    const p = this.pos(e);
    const boost = this.ui.buttons.find((b) => b.action.type === "boost");
    if (boost && Math.hypot(p.x - (boost.x + boost.w / 2), p.y - (boost.y + boost.h / 2)) < boost.w / 2 + 6) {
      this.boostId = e.pointerId;
      this.device = "pointer";
      return;
    }
    this.touches.set(e.pointerId, p);
    this.device = "pointer";
    if (this.touches.size === 2) {
      const [a, b] = [...this.touches.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: this.view.zoom };
      this.dragging = false;
      this.drag = null;
      return;
    }
    if (e.button === 2) return;
    if (this.button(p)) return;
    const s = this.state();
    const P = s.player;
    if (P.docked || P.dead > 0) return;
    const k = this.view.scale;
    const me = this.view.project(P.x, P.y);
    if (Math.hypot(p.x - me.x, p.y - me.y) < Math.max(26, 24 * k)) {
      this.pending.dest = null;
      return;
    }
    let best: number | null = null;
    let bd = Infinity;
    for (const f of s.foes) {
      if (f.cloaked) continue;
      const q = this.view.project(f.x, f.y);
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < Math.max(30, (foeRadius(f) + 8) * k) && d < bd) {
        bd = d;
        best = f.id;
      }
    }
    if (best !== null) {
      this.pending.order = { type: s.order?.target === best ? s.order.type : "orbit", target: best };
      this.ui.menu = { target: best, t: 0 };
      this.hooks.click();
      return;
    }
    this.ui.menu = null;
    for (const S of openStations(s)) {
      const st = this.view.project(S.at.x, S.at.y, -40);
      if (Math.hypot(p.x - st.x, p.y - st.y) < 70 * k + 20) {
        this.pending.dock = true;
        this.hooks.click();
        return;
      }
    }
    // A tap on a wreck that still holds something sends the beam; on a rock near the ship, the mining laser.
    {
      const w = this.view.pick(p.x, p.y);
      let hit: number | null = null;
      if (w)
        rocksNear(s.grid, s.rocks, w.x, w.y, 140, (r, i) => {
          if (hit !== null || Math.hypot(r.x - w.x, r.y - w.y) >= rockRadius(r) + 14) return;
          if (isWreck(r) ? salvageable(s, i) : mineable(s, i) && Math.hypot(r.x - s.player.x, r.y - s.player.y) < 700)
            hit = i;
        });
      if (hit !== null) {
        this.pending.salvage = hit;
        this.hooks.click();
        return;
      }
    }
    const w = this.view.pick(p.x, p.y);
    if (w) {
      this.pending.dest = w;
      this.dragging = true;
      this.drag = { id: e.pointerId, at: p };
    }
  }

  private move(e: PointerEvent): void {
    if (!this.touches.has(e.pointerId)) return;
    const p = this.pos(e);
    this.touches.set(e.pointerId, p);
    if (this.pinch && this.touches.size >= 2) {
      const [a, b] = [...this.touches.values()];
      this.view.zoom = clamp((this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / this.pinch.d, 0.55, 1.45);
      return;
    }
    if (this.dragging && this.drag?.id === e.pointerId) this.drag.at = p;
  }

  private up(e: PointerEvent): void {
    if (e.pointerId === this.boostId) {
      this.boostId = null;
      return;
    }
    this.touches.delete(e.pointerId);
    if (this.touches.size < 2) this.pinch = null;
    if (this.drag?.id === e.pointerId) this.drag = null;
    if (this.touches.size === 0) {
      this.dragging = false;
      this.drag = null;
    }
  }

  private key(e: KeyboardEvent, down: boolean): void {
    if (e.target instanceof HTMLInputElement) return;
    if (down && (e.code === "Escape" || e.code === "KeyP")) {
      this.hooks.pause();
      return;
    }
    if (down && (e.code === "KeyM" || e.code === "Tab")) {
      e.preventDefault();
      this.hooks.map();
      return;
    }
    if (!this.hooks.active()) return;
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (down) {
      if (e.code === "Space") this.pending.lockNearest = true;
      if (e.code === "KeyE") this.pending.dock = true;
      if (e.code === "KeyR") this.pending.act = true;
      const it = ["Digit5", "Digit6", "Digit7", "Digit8"].indexOf(e.code);
      if (it >= 0) this.pending.item = ITEMS[it].id;
      if (e.code === "KeyF") this.pending.probe = true;
      if (e.code === "Equal" || e.code === "NumpadAdd") this.zoomBy(1.12);
      if (e.code === "Minus" || e.code === "NumpadSubtract") this.zoomBy(1 / 1.12);
      const n = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(e.code);
      if (n >= 0 && DESTINATIONS[n]) this.pending.jump = DESTINATIONS[n].id;
      this.keys.add(e.code);
    } else this.keys.delete(e.code);
  }

  private readPad(): { x: number; y: number; b: boolean[] } | null {
    let pads: (Gamepad | null)[] = [];
    try {
      pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
    } catch {
      return null;
    }
    const g = pads.find((p) => p?.connected);
    if (!g) return null;
    const dz = (v: number) => (Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8);
    return { x: dz(g.axes[0] ?? 0), y: dz(g.axes[1] ?? 0), b: g.buttons.map((b) => b.pressed) };
  }

  /** Gamepad Select or B while the map is open: closes it. */
  padMap(): boolean {
    const p = this.readPad();
    const hit = !!p && ((!!p.b[8] && !this.padPrev[8]) || (!!p.b[1] && !this.padPrev[1]));
    if (p) this.padPrev = p.b;
    return hit;
  }

  /** Gamepad A while on a menu screen: lets the pad start the game. */
  padConfirm(): boolean {
    const p = this.readPad();
    const a = !!p?.b[0] && !this.padPrev[0];
    if (p) this.padPrev = p.b;
    return a;
  }

  poll(dt: number): Command {
    const cmd = this.pending;
    this.pending = {};
    // A held finger keeps pointing: the camera follows the ship, so the same screen point aims further ahead.
    if (this.dragging && this.drag && !this.pinch && cmd.dest === undefined) {
      const w = this.view.pick(this.drag.at.x, this.drag.at.y);
      const s = this.state();
      if (w && !s.order && !s.jump) cmd.dest = w;
    }
    let kx = 0;
    let ky = 0;
    const k = this.keys;
    if (k.has("KeyW") || k.has("ArrowUp") || k.has("KeyZ")) ky--;
    if (k.has("KeyS") || k.has("ArrowDown")) ky++;
    if (k.has("KeyA") || k.has("ArrowLeft") || k.has("KeyQ")) kx--;
    if (k.has("KeyD") || k.has("ArrowRight")) kx++;
    let steer: Vec | null = null;
    if (kx || ky) {
      const l = Math.hypot(kx, ky);
      steer = { x: kx / l, y: ky / l };
      this.device = "keys";
    }
    const pad = this.readPad();
    if (pad) {
      const edge = (i: number) => !!pad.b[i] && !this.padPrev[i];
      if (pad.x || pad.y) {
        steer = { x: pad.x, y: pad.y };
        this.device = "pad";
      }
      if (edge(0)) {
        cmd.lockNearest = true;
        this.device = "pad";
      }
      if (edge(1)) cmd.dest = null;
      if (edge(2)) {
        const s = this.state();
        if (s.order) {
          const next = ORDER_CYCLE[(ORDER_CYCLE.indexOf(s.order.type) + 1) % ORDER_CYCLE.length];
          cmd.order = { type: next, target: s.order.target };
          this.ui.menu = { target: s.order.target, t: 0 };
        }
      }
      if (edge(3)) {
        const s = this.state();
        const P = s.player;
        const near = nearestStation(s);
        if (near.d < near.st.dock + 440) cmd.dock = true;
        else {
          const far = DESTINATIONS.filter(
            (D) => s.progress.known[D.id] && Math.hypot(D.at.x - P.x, D.at.y - P.y) > 500,
          );
          if (far.length) cmd.jump = far[0].id;
        }
      }
      if (pad.b[4]) this.zoomBy(1 - dt * 1.2);
      if (pad.b[5]) this.zoomBy(1 + dt * 1.2);
      if (edge(9)) this.hooks.pause();
      if (edge(6)) cmd.probe = true;
      // D-pad: the consumables, up, right, down, left.
      [12, 15, 13, 14].forEach((b, i) => {
        if (edge(b)) cmd.item = ITEMS[i].id;
      });
      if (edge(8)) this.hooks.map();
      this.padPrev = pad.b;
    }
    if (steer || this.device !== "pointer") cmd.steer = steer;
    if (k.has("ShiftLeft") || k.has("ShiftRight") || this.boostId !== null || !!pad?.b[7]) cmd.boost = true;
    return cmd;
  }
}
