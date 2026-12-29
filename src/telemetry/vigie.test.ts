import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { connectVigie, referrerOf } from "./vigie.ts";

interface Sent {
  device: string;
  subject?: string;
  release: string;
  signals: { kind: string; name: string; value?: number; stack?: string; data?: object }[];
}
let sent: Sent[];
let listeners: Record<string, (e: unknown) => void>;
beforeEach(() => {
  sent = [];
  listeners = {};
  const listen = (name: string, f: (e: unknown) => void) => void (listeners[name] = f);
  vi.useFakeTimers();
  vi.stubGlobal("addEventListener", listen);
  vi.stubGlobal("navigator", { userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Firefox/140.0" });
  vi.stubGlobal("document", { addEventListener: listen, hidden: false, referrer: "https://forum.example/t/1?q=a" });
  vi.stubGlobal("location", { hostname: "starfall.test" });
  vi.stubGlobal("fetch", async (_: string, init: RequestInit) => {
    sent.push(JSON.parse(init.body as string) as Sent);
    return new Response(null, { status: 202 });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const connect = (enabled = true) =>
  connectVigie({
    release: "1.2.3",
    endpoint: "/api/vigie",
    device: () => "device-1",
    save: () => "save-0001",
    enabled: () => enabled,
  });

it("gives the statistics to Vigie under the same player, frame rate as a measure, errors with their stack", async () => {
  const vigie = connect();
  vigie.track("session_start", { level: 3 });
  vigie.track("dock", { station: "vega" });
  vigie.track("map_open");
  vigie.track("perf", { fps: 58, dpr: 2 });
  vigie.track("error", { msg: "x is null" });
  listeners.error({ error: new TypeError("x is null") });
  await vigie.flush();
  expect(sent[0]).toMatchObject({ device: "device-1", subject: "save-0001", release: "1.2.3" });
  expect(sent[0].signals).toMatchObject([
    { name: "session_start", data: { browser: "firefox", os: "linux", referrer: "forum.example", level: 3 } },
    { kind: "event", name: "dock", data: { station: "vega" } },
    { kind: "event", name: "map_open" },
    { kind: "metric", name: "fps", value: 58, data: { dpr: 2 } },
    { kind: "error", name: "TypeError", stack: expect.stringContaining("vigie.test.ts") as string },
  ]);
});

it("keeps the host alone of another site, never an IP address", () => {
  expect(referrerOf("https://forum.example/t/1?q=a", "starfall.test")).toEqual({ referrer: "forum.example" });
  for (const none of ["", "https://starfall.test/guide", "http://192.168.1.2/x", "http://[::1]/x"])
    expect(referrerOf(none, "starfall.test")).toEqual({});
});

it("sends nothing once the statistics are off", async () => {
  const vigie = connect(false);
  vigie.track("dock");
  listeners.error({ error: new Error("x") });
  await vigie.flush();
  expect(sent).toEqual([]);
  expect(vigie.headers()).toEqual({});
});
