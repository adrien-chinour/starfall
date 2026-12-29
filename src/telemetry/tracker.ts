import { FIEFS } from "../data/regions.ts";
import { heldCount } from "../game/fiefs.ts";
import { QUEST } from "../data/quest.ts";
import { zoneAt } from "../data/zones.ts";
import { activeMission } from "../game/progress.ts";
import { maxHull, type GameEvent, type GameState } from "../game/state.ts";
import type { Telemetry } from "./telemetry.ts";

/** Seconds of flight between two position and kill summaries. */
export const HEARTBEAT = 60;

const round = (v: number): number => Math.round(v);
const zoneName = (x: number, y: number): string => zoneAt(Math.hypot(x, y)).name;

/**
 * Turns what happens in the game into statistics: missions with their duration and deaths, deaths with their
 * cause and place, bosses, docking, jumps, and every minute of flight a summary (position, kills by type).
 */
export class GameTracker {
  /** Seconds of flight in this session (pause, map and station screens excluded). */
  play = 0;
  private t: Telemetry;
  private beat = 0;
  private mission: { id: string; play: number; deaths: number; whole: boolean } | null = null;
  private boss: { name: string; play: number } | null = null;
  private kills: Record<string, number> = {};
  /** Boosts started since the last heartbeat. */
  private boosts = 0;
  private started = false;

  constructor(t: Telemetry) {
    this.t = t;
  }

  /** A game starts (`fresh`) or resumes from a save: the mission under way is new only in the first case. */
  begin(fresh: boolean): void {
    this.started = fresh;
    this.mission = null;
    this.boss = null;
  }

  /** Every frame the game runs, with the events drained from the simulation. */
  update(s: GameState, evs: readonly GameEvent[], dt: number, flying: boolean): void {
    if (flying) {
      this.play += dt;
      this.beat += dt;
    }
    for (const e of evs) this.event(s, e);
    const m = activeMission(s.progress);
    if (m && this.mission?.id !== m.id) {
      // The mission running when the session opens started earlier: its duration here is partial.
      const whole = this.started;
      this.mission = { id: m.id, play: this.play, deaths: s.progress.deaths, whole };
      this.t.track("mission_start", { id: m.id, level: s.progress.level, resumed: !whole });
    } else if (!m) this.mission = null;
    this.started = true;
    if (this.beat >= HEARTBEAT) {
      this.beat = 0;
      this.heartbeat(s, "play");
    }
  }

  /** Position, zone and kills since the last summary. */
  heartbeat(s: GameState, screen: string): void {
    const p = s.player;
    const data: Record<string, number | string | boolean> = {
      screen,
      x: round(p.x),
      y: round(p.y),
      zone: zoneName(p.x, p.y),
      level: s.progress.level,
      credits: s.progress.credits,
      play: round(this.play),
      ship: s.progress.ship,
      ash: s.inAsh,
    };
    for (const [k, v] of Object.entries(this.kills)) data[`k_${k}`] = v;
    this.kills = {};
    if (this.boosts) data.boosts = this.boosts;
    this.boosts = 0;
    this.t.track("heartbeat", data);
  }

  private event(s: GameState, e: GameEvent): void {
    const p = s.progress;
    const t = this.t;
    switch (e.type) {
      case "boost":
        this.boosts++;
        break;
      case "levelUp":
        t.track("level_up", { level: e.level, play: round(this.play) });
        break;
      case "promotion":
        t.track("promotion", { grade: e.grade, level: p.level });
        break;
      case "questDone": {
        const id = QUEST[e.index]?.id ?? String(e.index);
        const m = this.mission?.id === id ? this.mission : null;
        t.track("mission_done", {
          id,
          level: p.level,
          secs: m ? round(this.play - m.play) : 0,
          deaths: m ? p.deaths - m.deaths : 0,
          whole: m?.whole ?? false,
        });
        this.mission = null;
        break;
      }
      case "chapterDone":
        t.track("chapter_done", { chapter: e.chapter, level: p.level, play: round(this.play) });
        break;
      case "death":
        t.track("death", {
          x: round(e.x),
          y: round(e.y),
          zone: zoneName(e.x, e.y),
          level: p.level,
          by: e.by ?? "inconnu",
          boss: e.boss,
          mission: this.mission?.id ?? "",
        });
        break;
      case "respawn":
        t.track("towed", { home: p.home, level: p.level });
        break;
      case "docked":
        t.track("dock", { station: s.port, level: p.level });
        break;
      case "undocked":
        t.track("undock", { station: s.port, hull: round((s.player.hull / maxHull(p)) * 100) });
        break;
      case "jumpStart":
        t.track("jump", { dest: e.dest, x: round(s.player.x), y: round(s.player.y) });
        break;
      case "jumpCancel":
        t.track("jump_cancel", { reason: e.reason });
        break;
      case "discover":
        t.track("discover", { dest: e.dest, level: p.level });
        break;
      case "bossSpawn": {
        const f = s.foes.find((x) => x.id === e.id);
        const name = f?.name ?? "?";
        this.boss = { name, play: this.play };
        t.track("boss_spawn", { name, level: p.level, foe: f?.lv ?? 0 });
        break;
      }
      case "kill":
        this.kills[e.foe] = (this.kills[e.foe] ?? 0) + 1;
        if (e.elite) this.kills.elite = (this.kills.elite ?? 0) + 1;
        if (e.boss) {
          const secs = this.boss?.name === e.name ? round(this.play - this.boss.play) : 0;
          t.track("boss_kill", { name: e.name, secs, level: p.level });
          this.boss = null;
        }
        break;
      case "salvageDone":
        t.track("salvage", { scrap: e.scrap, parts: e.parts, blackbox: e.blackbox });
        break;
      case "weeklyWreck":
        t.track("weekly_wreck", { name: e.name, level: p.level });
        break;
      case "fiefTaken":
        t.track("fief_taken", { post: FIEFS[e.post].id, held: e.held, level: p.level });
        break;
      case "fiefAssault":
        t.track("fief_assault", { post: FIEFS[e.post].id, held: heldCount(p), level: p.level });
        break;
      case "fiefSaved":
        t.track("fief_saved", { post: FIEFS[e.post].id, level: p.level });
        break;
      case "fiefLost":
        t.track("fief_lost", { post: FIEFS[e.post].id, held: heldCount(p), level: p.level });
        break;
      case "tribute":
        t.track("tribute", { credits: e.credits, held: heldCount(p), level: p.level });
        break;
      case "stormRelic":
        t.track("storm_relic", { index: e.index, level: p.level });
        break;
      case "raid":
        t.track("quarry_raid", { level: p.level });
        break;
      case "unlock":
        t.track("unlock", { what: e.what });
        break;
      case "beacon":
        t.track("beacon", { index: e.index, level: p.level, play: round(this.play) });
        break;
      case "lineRelay":
        t.track("line_relay", { index: e.index, level: p.level, play: round(this.play) });
        break;
      case "riftProbe":
        t.track("rift_probe", { index: e.index, level: p.level, play: round(this.play) });
        break;
      case "fragment":
        t.track("fragment", { index: e.index, level: p.level, play: round(this.play) });
        break;
      case "mirror":
        t.track("mirror_step", { step: e.step, index: e.index, level: p.level, play: round(this.play) });
        break;
      case "contractAccept": {
        const c = p.contract;
        t.track("contract_accept", { kind: e.kind, station: s.port, zone: c?.zone ?? 0, level: p.level });
        break;
      }
      case "contractDone":
        t.track("contract_done", {
          kind: e.kind,
          credits: e.credits,
          insignes: e.insignes,
          level: p.level,
          done: p.contractsDone,
        });
        break;
      case "contractAbandon":
        t.track("contract_abandon", { kind: e.kind, level: p.level });
        break;
      case "incident":
        t.track("incident", { kind: e.kind, zone: zoneName(e.x, e.y), level: p.level });
        break;
      case "incidentEnd":
        t.track("incident_end", { kind: e.kind, ok: e.ok, credits: e.credits, level: p.level });
        break;
      case "mineDone":
        t.track("mine", { ore: e.ore, n: e.n, level: p.level });
        break;
      case "itemUse":
        t.track("item_use", { id: e.id, zone: zoneName(e.x, e.y), level: p.level });
        break;
      case "craftDone":
        t.track("craft_done", { kind: e.kind, id: e.id, n: e.n, level: p.level });
        break;
      case "plan":
        t.track("plan", { slot: e.slot, from: e.from, level: p.level });
        break;
      case "probe":
        t.track("probe", { zone: zoneName(e.x, e.y), level: p.level });
        break;
      case "siteDone":
        t.track("site_done", { kind: e.kind, zone: e.zone, level: p.level, ambush: e.ambush });
        break;
      case "dailyDone":
        t.track("daily_done", { kind: e.kind, index: e.index, level: p.level });
        break;
      case "dailyAll":
        t.track("daily_all", { streak: e.streak, insignes: e.insignes, level: p.level });
        break;
      case "roverSpawn":
        t.track("rover_spawn", { name: e.name, zone: e.zone, level: p.level });
        break;
      case "roverKill":
        t.track("rover_kill", { name: e.name, zone: e.zone, insignes: e.insignes, level: p.level });
        break;
      case "namedKill":
        t.track("named_kill", { name: e.name, credits: e.credits, insigne: e.insigne, level: p.level });
        break;
      default:
        break;
    }
  }
}
