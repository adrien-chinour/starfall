import { agentOf, createVigie } from "@adrien-chinour/vigie";
import type { EventValue } from "./protocol.ts";

export interface VigieHooks {
  release: string;
  /** Where our own server relays to Vigie; undefined: nothing is sent. */
  endpoint: string | undefined;
  /** The id the statistics already keep: a player stays the same one in both. */
  device: () => string;
  /** Online save id, when the device has one. */
  save: () => string | undefined;
  /** The player's setting: when off, nothing is recorded nor sent. */
  enabled: () => boolean;
}

/** The host alone of the site the player comes from, never its page nor an IP address. */
export function referrerOf(address: string, own: string): { referrer?: string } {
  if (!URL.canParse(address)) return {};
  const { hostname } = new URL(address);
  return !hostname || hostname === own || /^\[|^[\d.]+$/.test(hostname) ? {} : { referrer: hostname };
}

/** The same statistics, sent to Vigie too, with the errors and their call stack. */
export function connectVigie(h: VigieHooks) {
  const vigie = createVigie({
    project: "starfall",
    release: h.release,
    endpoint: h.endpoint,
    device: h.device,
    subject: h.save,
    enabled: h.enabled,
    // The game tells its sessions itself, with what it knows of them.
    auto: { session: false },
  });
  return {
    ...vigie,
    /** An event of the statistics, in the shape Vigie gives to each kind of signal. */
    track(type: string, data: Record<string, EventValue> = {}): void {
      // Errors reach Vigie by themselves, with their stack.
      if (type === "error") return;
      if (type === "perf" && typeof data.fps === "number") {
        const { fps, ...rest } = data;
        vigie.metric("fps", fps, rest);
      } else if (type === "session_start")
        vigie.event(type, {
          ...agentOf(navigator.userAgent),
          ...referrerOf(document.referrer, location.hostname),
          ...data,
        });
      else vigie.event(type, data);
    },
  };
}
