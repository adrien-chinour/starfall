import type { Catalog, NodeVigie } from "@adrien-chinour/vigie/node";
import type { SaveStore } from "./store.ts";

const DAY = 24 * 3600_000;

/** What the server keeps, counted now: players' events cannot tell it. Totals only, nothing about a save. */
export function measureSaves(store: SaveStore, vigie: Pick<NodeVigie<Catalog>, "metric">, now: number): void {
  const { saves, active, devices, shared } = store.summary(now - DAY);
  vigie.metric("cloud_saves", saves);
  vigie.metric("cloud_saves_day", active);
  vigie.metric("cloud_devices", devices);
  vigie.metric("cloud_shared", shared);
}
