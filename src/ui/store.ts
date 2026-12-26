import type { CloudSync } from "../save/sync.ts";
import type { GuideTab } from "./guide.tsx";
import type { Fold } from "./hud.ts";

export type Screen = "title" | "play" | "pause" | "station" | "controls" | "map" | "guide";

export interface Settings {
  bloom: boolean;
  muted: boolean;
  /** Anonymous game statistics sent to the server. */
  stats: boolean;
  /** Last version whose changelog the player saw: the title screen points out a newer one. */
  seen?: string;
  /** On-screen performance meter (frame rate, frame time, draw calls, resolution). */
  perf: boolean;
  /** Folded HUD panels: navigation starts folded on a phone. */
  folded: Fold[];
}

/** Tiny observable for the Preact screens: the game loop bumps it when screen data changes. */
export class Store {
  screen: Screen = "title";
  back: Screen = "title";
  /** Where the guide returns to, and the tab it shows. */
  guideBack: Screen = "title";
  guideTab: GuideTab = "about";
  towed = false;
  settings: Settings;
  hasSave = false;
  cloud: CloudSync | null = null;
  private version = 0;
  private listeners = new Set<() => void>();

  constructor(settings: Settings) {
    this.settings = settings;
  }

  get v(): number {
    return this.version;
  }

  go(screen: Screen): void {
    if (screen === "controls") this.back = this.screen;
    if (screen === "guide" && this.screen !== "controls" && this.screen !== "guide") this.guideBack = this.screen;
    this.screen = screen;
    this.bump();
  }

  bump(): void {
    this.version++;
    for (const l of this.listeners) l();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
