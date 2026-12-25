import type { CloudSync } from "../save/sync.ts";

export type Screen = "title" | "play" | "pause" | "station" | "controls" | "map";

export interface Settings {
  bloom: boolean;
  muted: boolean;
  /** Anonymous game statistics sent to the server. */
  stats: boolean;
}

/** Tiny observable for the Preact screens: the game loop bumps it when screen data changes. */
export class Store {
  screen: Screen = "title";
  back: Screen = "title";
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
