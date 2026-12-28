import { h, render } from "preact";
import "./fonts.css";
import "./style.css";
import { Sound } from "./audio/audio.ts";
import { VERSION } from "./data/version.ts";
import { makeFoe } from "./game/combat.ts";
import { seedFoes } from "./game/foes.ts";
import { dockNow } from "./game/player.ts";
import { drainEvents, step, STEP, type Command } from "./game/sim.ts";
import { createState, maxHull, type Foe, type GameState } from "./game/state.ts";
import { emergencyRepair, repair, repairCost, sellParts, sellScrap } from "./game/station.ts";
import { craftGear, craftItem, sellOre } from "./game/industry.ts";
import { buyGear, buyShip, flyShip } from "./game/shipyard.ts";
import { buyGood } from "./game/shop.ts";
import { abandonContract, acceptContract, nameFoe, rerollBoard, rerollCost } from "./game/contracts.ts";
import { startIncident } from "./game/incidents.ts";
import { spawnRover } from "./game/rovers.ts";
import type { IncidentKind } from "./data/contracts.ts";
import { collectTribute } from "./game/fiefs.ts";
import { collectDrone, upgradeDrone, wakeDrone } from "./game/drone.ts";
import { shipClass } from "./data/ships.ts";
import { Input } from "./input/input.ts";
import { View } from "./render/view.ts";
import { adoptDoc, clear, load, migrate, save, SAVE_VERSION, type SaveData, type Storage } from "./save/save.ts";
import { CloudSync } from "./save/sync.ts";
import { randomId, Telemetry, FLUSH_EVERY } from "./telemetry/telemetry.ts";
import { GameTracker } from "./telemetry/tracker.ts";
import { connectVigie } from "./telemetry/vigie.ts";
import { installed, setupInstall } from "./pwa/install.ts";
import { FrameStats, ResolutionGovernor } from "./ui/perf.ts";
import { FOLDS, Hud, type UiState } from "./ui/hud.ts";
import { GUIDE_HASH, guideTabOf } from "./ui/guide.tsx";
import { App, type Actions } from "./ui/screens.tsx";
import { Store, type Settings } from "./ui/store.ts";

const SETTINGS_KEY = "starfall.settings";

/** Browser storage when allowed; a sandboxed frame may refuse it, so fall back to memory. */
function safeStorage(): Storage {
  const memory = new Map<string, string>();
  const fallback: Storage = {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => void memory.set(k, v),
    removeItem: (k) => void memory.delete(k),
  };
  try {
    const ls = window.localStorage;
    const probe = "starfall.probe";
    ls.setItem(probe, "1");
    ls.removeItem(probe);
    return {
      getItem: (k) => {
        try {
          return ls.getItem(k);
        } catch {
          return fallback.getItem(k);
        }
      },
      setItem: (k, v) => {
        try {
          ls.setItem(k, v);
        } catch {
          fallback.setItem(k, v);
        }
      },
      removeItem: (k) => {
        try {
          ls.removeItem(k);
        } catch {
          fallback.removeItem(k);
        }
      },
    };
  } catch {
    return fallback;
  }
}

const storage = safeStorage();

interface Hot {
  data?: Record<string, unknown>;
  ready?: (fn: (data: Record<string, unknown> | undefined) => void) => void;
  snapshot?: (fn: () => unknown) => void;
}
const hot = (window as unknown as { claude?: { hot?: Hot } }).claude?.hot;

function readSettings(): Settings {
  try {
    const raw = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}") as Partial<Settings>;
    const mobile = matchMedia("(pointer: coarse)").matches;
    return {
      bloom: raw.bloom ?? true,
      muted: raw.muted ?? false,
      stats: raw.stats ?? true,
      perf: raw.perf ?? false,
      folded: Array.isArray(raw.folded) ? FOLDS.filter((f) => raw.folded?.includes(f)) : mobile ? ["nav"] : [],
      ...(typeof raw.seen === "string" ? { seen: raw.seen } : {}),
      ...(mobile && raw.bloom === undefined ? { bloom: true } : {}),
    };
  } catch {
    return { bloom: true, muted: false, stats: true, perf: false, folded: [] };
  }
}

const stage = document.getElementById("stage") as HTMLDivElement;
const worldCanvas = document.getElementById("world") as HTMLCanvasElement;
const hudCanvas = document.getElementById("hud") as HTMLCanvasElement;
const uiRoot = document.getElementById("ui") as HTMLDivElement;
const hudCtx = hudCanvas.getContext("2d") as CanvasRenderingContext2D;

const store = new Store(readSettings());
const coarse = matchMedia("(pointer: coarse)").matches;
// Render resolution: at most 1.75 device pixels per CSS pixel on a phone, 2 elsewhere; lowered while the game runs
// slow, except under test automation, whose software renderer is always slow and whose captures should stay sharp.
const governor = new ResolutionGovernor(Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2));
const autoQuality = !navigator.webdriver;
const quality = () => ({ bloom: store.settings.bloom, dpr: governor.dpr });
const view = new View(worldCanvas, quality());
const hud = new Hud();
hud.touch = coarse;
const ui: UiState = { menu: null, buttons: [], folded: store.settings.folded };
const sound = new Sound();
sound.muted = store.settings.muted;

const saved = load(storage);
store.hasSave = !!saved;
let game: GameState = saved ? createState(saved.progress, saved.hullRatio) : createState();
dockNow(game);
drainEvents(game);
view.setRocks(game);

const input = new Input(hudCanvas, view, () => game, ui, {
  pause: () => {
    if (store.screen === "play") store.go("pause");
    else if (store.screen === "pause" || store.screen === "map") store.go("play");
    else if (store.screen === "guide") actions.closeGuide();
    else if (store.screen === "controls") actions.back();
  },
  map: () => {
    if (store.screen === "play" && !game.player.docked && game.player.dead <= 0) {
      store.go("map");
      telemetry.track("map_open");
    } else if (store.screen === "map") store.go("play");
  },
  fold: (panel) => {
    const f = store.settings.folded;
    store.settings.folded = f.includes(panel) ? f.filter((x) => x !== panel) : [...f, panel];
    ui.folded = store.settings.folded;
    saveSettings();
  },
  click: () => sound.click(),
  active: () => store.screen === "play",
});

/** Replaces the game with a save received from the online save (title or station screen only). */
function adopt(raw: Record<string, unknown>): void {
  const doc = adoptDoc(storage, raw);
  game = createState(doc.progress, doc.hullRatio);
  dockNow(game);
  drainEvents(game);
  view.setRocks(game);
  ui.menu = null;
  store.hasSave = true;
  store.towed = false;
  store.bump();
}

/** Set once the statistics exist: the online save reports changes from its constructor on. */
let ready = false;
let cloudActive = false;
const vigie = connectVigie({
  release: VERSION,
  // The development server has no API.
  endpoint: import.meta.env.PROD ? "/api/vigie" : undefined,
  device: () => telemetry.device,
  save: () => cloud.saveId,
  enabled: () => store.settings.stats,
});
const cloud = new CloudSync(storage, {
  fetch: (input, init) =>
    // The visit is named to our own server only: another one may refuse a header it does not know.
    typeof input === "string" && input.startsWith("/")
      ? fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), ...vigie.headers() } })
      : fetch(input, init),
  now: () => Date.now(),
  adopt,
  canAdopt: () =>
    store.screen === "title" || store.screen === "station" || store.screen === "controls" || store.screen === "guide",
  changed: () => {
    if (ready) {
      // The online save turned on (after the first mission, or asked): worth a statistic.
      const active = cloud.view.active;
      if (!cloudActive && active) telemetry.track("cloud_on", { level: game.progress.level });
      cloudActive = active;
    }
    store.bump();
  },
});
store.cloud = cloud;

const telemetry = new Telemetry(
  storage,
  {
    fetch: (input, init) => fetch(input, init),
    now: () => Date.now(),
    base: () => cloud.base(),
    save: () => cloud.saveId,
    enabled: () => store.settings.stats,
    id: () => randomId((n) => crypto.getRandomValues(new Uint8Array(n))),
    tracked: (type, data) => vigie.track(type, data),
  },
  VERSION,
);
const tracker = new GameTracker(telemetry);
cloudActive = cloud.view.active;
ready = true;
telemetry.track("session_start", {
  touch: coarse,
  w: Math.round(innerWidth),
  h: Math.round(innerHeight),
  dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
  lang: (navigator.language || "").slice(0, 8),
  standalone: installed(),
  save: !!saved,
  level: game.progress.level,
  quest: game.progress.questIndex,
  bloom: store.settings.bloom,
  muted: store.settings.muted,
});
setupInstall(() => telemetry.track("app_installed", { level: game.progress.level }));
let errors = 0;
const trackError = (msg: string, src: string) => {
  if (++errors <= 5) telemetry.track("error", { msg: msg.slice(0, 160), src: src.slice(0, 120) });
};
window.addEventListener("error", (e) => trackError(String(e.message), `${e.filename ?? ""}:${e.lineno ?? 0}`));
window.addEventListener("unhandledrejection", (e) => trackError(String(e.reason), "promise"));
window.addEventListener("gamepadconnected", (e) => telemetry.track("gamepad", { id: e.gamepad.id.slice(0, 60) }));
setInterval(() => void telemetry.flush(), FLUSH_EVERY * 1000);

let saveClock = 0;
/** Local save, mirrored online. `important`: docking, take-off, mission, level, leaving. */
function persist(important = false): SaveData | null {
  if (store.screen === "title") return null;
  wakeDrone(game.progress, Date.now());
  const doc = save(storage, game.progress, game.player.hull / maxHull(game.progress), Date.now());
  store.hasSave = true;
  cloud.saved(doc, important);
  return doc;
}

function saveSettings(): void {
  storage.setItem(SETTINGS_KEY, JSON.stringify(store.settings));
}

let pendingUndock = false;

const actions: Actions = {
  newGame: () => {
    sound.unlock();
    clear(storage);
    cloud.forget();
    // A new pilot has nothing to catch up on: only later versions count as news.
    store.settings.seen = VERSION;
    saveSettings();
    telemetry.track("new_game", { had: store.hasSave });
    tracker.begin(true);
    game = createState();
    seedFoes(game);
    view.setRocks(game);
    store.towed = false;
    store.go("play");
    persist();
    hud.say("Cliquez ou touchez l'espace pour piloter · touchez un ennemi pour l'engager");
  },
  continueGame: () => {
    sound.unlock();
    store.go("station");
    telemetry.track("continue", { level: game.progress.level, quest: game.progress.questIndex });
    tracker.begin(false);
    const doc = load(storage);
    // Continuing plays this device's save: past the first mission it goes online right away.
    if (doc && !cloud.view.active) cloud.saved(doc, true);
    else void cloud.check(doc);
  },
  resume: () => {
    sound.unlock();
    store.go("play");
  },
  quit: () => {
    persist(true);
    if (!game.player.docked) {
      dockNow(game);
      drainEvents(game);
    }
    store.go("title");
  },
  undock: () => {
    sound.unlock();
    pendingUndock = true;
  },
  repair: () => {
    telemetry.track("repair", { cost: repairCost(game), level: game.progress.level });
    repair(game);
    sound.click();
    persist();
    store.bump();
  },
  emergency: () => {
    telemetry.track("emergency_repair", { level: game.progress.level });
    emergencyRepair(game);
    sound.click();
    persist();
    store.bump();
  },
  collectDrone: () => {
    const h = collectDrone(game, Date.now());
    if (!h) return;
    telemetry.track("drone_collect", {
      hours: Math.round(h.hours * 100) / 100,
      value: h.value,
      mk: game.progress.drone + 1,
      full: h.full,
      level: game.progress.level,
    });
    sound.purchase();
    persist(true);
    store.bump();
  },
  collectTribute: () => {
    if (!collectTribute(game)) return;
    sound.purchase();
    persist(true);
    store.bump();
  },
  upgradeDrone: () => {
    const credits = game.progress.credits;
    if (!upgradeDrone(game, Date.now())) return;
    telemetry.track("drone_upgrade", {
      mk: game.progress.drone + 1,
      credits: credits - game.progress.credits,
      level: game.progress.level,
    });
    sound.purchase();
    persist(true);
    store.bump();
  },
  sell: (what) => {
    const credits = what === "ore" ? sellOre(game) : what === "parts" ? sellParts(game) : sellScrap(game);
    telemetry.track("sell", { credits, what, station: game.port });
    sound.click();
    persist();
    store.bump();
  },
  buyGood: (what, n) => {
    const credits = buyGood(game, what, n);
    if (!credits) return;
    telemetry.track("shop_buy", { what, n, credits, station: game.port, level: game.progress.level });
    sound.purchase();
    persist(true);
    store.bump();
  },
  craftItem: (id, n) => {
    if (!craftItem(game, id, n, Date.now())) return;
    telemetry.track("craft_start", { kind: "item", id, n, level: game.progress.level });
    sound.purchase();
    persist(true);
    store.bump();
  },
  craftGear: (slot) => {
    if (!craftGear(game, slot, Date.now())) return;
    telemetry.track("craft_start", { kind: "gear", id: slot, n: 1, level: game.progress.level });
    sound.purchase();
    persist(true);
    store.bump();
  },
  buyShip: (id) => {
    if (!buyShip(game, id)) return;
    const c = shipClass(id);
    telemetry.track("ship_buy", { ship: id, level: game.progress.level, credits: c.credits, insignes: c.insignes });
    sound.purchase();
    persist(true);
    store.bump();
  },
  flyShip: (id) => {
    if (!flyShip(game, id)) return;
    telemetry.track("ship_switch", { ship: id, level: game.progress.level });
    sound.click();
    persist(true);
    store.bump();
  },
  acceptContract: (index) => {
    if (!acceptContract(game, index)) return;
    sound.click();
    persist(true);
    store.bump();
  },
  abandonContract: () => {
    if (!abandonContract(game)) return;
    sound.click();
    persist(true);
    store.bump();
  },
  rerollBoard: () => {
    const cost = rerollCost(game.progress);
    if (!rerollBoard(game)) return;
    telemetry.track("contract_reroll", { credits: cost, level: game.progress.level });
    sound.purchase();
    persist(true);
    store.bump();
  },
  buyGear: (slot) => {
    const credits = game.progress.credits;
    const level = buyGear(game, slot);
    if (!level) return;
    telemetry.track("gear_buy", {
      slot,
      mk: level + 1,
      credits: credits - game.progress.credits,
      level: game.progress.level,
    });
    sound.purchase();
    persist(true);
    store.bump();
  },
  toggleSound: () => {
    sound.unlock();
    store.settings.muted = !store.settings.muted;
    sound.setMuted(store.settings.muted);
    saveSettings();
    telemetry.track("settings", { muted: store.settings.muted, bloom: store.settings.bloom });
    store.bump();
  },
  toggleBloom: () => {
    store.settings.bloom = !store.settings.bloom;
    view.setQuality(quality());
    saveSettings();
    telemetry.track("settings", { muted: store.settings.muted, bloom: store.settings.bloom });
    store.bump();
  },
  togglePerf: () => {
    store.settings.perf = !store.settings.perf;
    saveSettings();
    store.bump();
  },
  toggleStats: () => {
    store.settings.stats = !store.settings.stats;
    saveSettings();
    if (store.settings.stats) telemetry.track("stats_on");
    else telemetry.clear();
    store.bump();
  },
  controls: () => {
    store.go("controls");
  },
  back: () => {
    store.go(store.back);
  },
  guide: (tab) => {
    const opening = store.screen !== "guide";
    store.guideTab = tab;
    if (tab === "versions" && store.settings.seen !== VERSION) {
      store.settings.seen = VERSION;
      saveSettings();
    }
    history.replaceState(null, "", `#${GUIDE_HASH[tab]}`);
    telemetry.track("guide", { tab, from: opening ? store.screen : "guide" });
    store.go("guide");
  },
  closeGuide: () => {
    history.replaceState(null, "", location.pathname + location.search);
    store.go(store.guideBack);
  },
  cloudEnable: () => void cloud.enable(),
  cloudLink: () => {
    telemetry.track("cloud_link");
    void cloud.link();
  },
  cloudRecovery: () => void cloud.renewRecovery(),
  cloudClaim: async (code) => {
    const err = await cloud.claim(code);
    telemetry.track("cloud_claim", { ok: !err });
    if (!err) tracker.begin(false);
    return err;
  },
  cloudResolve: (keep) => {
    telemetry.track("cloud_resolve", { keep });
    void cloud.resolveConflict(keep);
  },
  closeMap: () => {
    store.go("play");
  },
  jump: (dest) => {
    input.act({ type: "jump", dest });
    store.go("play");
  },
};

render(h(App, { store, a: actions, game: () => game }), uiRoot);
// A link to #guide, #contenu, #faq or #versions opens the guide over the title screen.
function openLinked(): void {
  const linked = guideTabOf(location.hash);
  if (!linked) return;
  if (store.screen === "title" || (store.screen === "guide" && linked !== store.guideTab)) actions.guide(linked);
}
openLinked();
window.addEventListener("hashchange", openLinked);

// When hosted where storage is refused, the host keeps the run across page reloads instead.
function restoreHot(data: Record<string, unknown> | undefined): void {
  if (store.hasSave || store.screen !== "title" || !data || typeof data.v !== "number") return;
  let doc: ReturnType<typeof migrate>;
  try {
    doc = migrate(data);
  } catch {
    return;
  }
  game = createState(doc.progress, doc.hullRatio);
  dockNow(game);
  drainEvents(game);
  store.hasSave = true;
  store.bump();
}
if (hot?.ready) hot.ready(restoreHot);
else restoreHot(hot?.data);
hot?.snapshot?.(() =>
  store.hasSave
    ? {
        v: SAVE_VERSION,
        progress: game.progress,
        hullRatio: game.player.hull / maxHull(game.progress),
        savedAt: 0,
      }
    : {},
);
store.subscribe(() => {
  hudCanvas.style.visibility = store.screen === "play" ? "visible" : "hidden";
});
hudCanvas.style.visibility = "hidden";

function resize(): void {
  const r = stage.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const hh = Math.max(1, Math.round(r.height));
  view.resize(w, hh);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  hudCanvas.width = Math.round(w * dpr);
  hudCanvas.height = Math.round(hh * dpr);
  hudCanvas.style.width = `${w}px`;
  hudCanvas.style.height = `${hh}px`;
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  W = w;
  H = hh;
}
let W = 1;
let H = 1;
new ResizeObserver(resize).observe(stage);
resize();

let last = performance.now();
const frames = new FrameStats(3000);
const work = new FrameStats(3000);
let perfClock = 0;
let meterClock = 0;
let meter: HTMLDivElement | null = null;

/** Frame timing in flight: the resolution governor, the `perf` statistics event every 2 min, the on-screen meter. */
function measure(ms: number, busy: number): void {
  if (store.screen !== "play" || document.visibilityState !== "visible") {
    meter?.remove();
    meter = null;
    return;
  }
  frames.add(ms);
  work.add(busy);
  if (autoQuality) {
    const dpr = governor.frame(ms);
    if (dpr !== null) {
      view.setQuality(quality());
      telemetry.track("quality_down", { dpr, fps: Math.round(frames.fps()) });
    }
  }
  const draw = view.drawStats();
  perfClock += ms;
  if (perfClock >= 120_000) {
    perfClock = 0;
    telemetry.track("perf", {
      fps: Math.round(frames.fps()),
      p95: Math.round(frames.quantile(0.95)),
      work: Math.round(work.quantile(0.5) * 10) / 10,
      dpr: governor.dpr,
      bloom: store.settings.bloom,
      calls: draw.calls,
      tris: Math.round(draw.triangles / 1000),
      w: Math.round(innerWidth),
      h: Math.round(innerHeight),
    });
  }
  meterClock += ms;
  if (!store.settings.perf) {
    meter?.remove();
    meter = null;
    return;
  }
  if (meterClock < 500 && meter) return;
  meterClock = 0;
  if (!meter) {
    meter = document.createElement("div");
    meter.id = "perf";
    stage.append(meter);
  }
  const px = `${Math.round(innerWidth * governor.dpr)}×${Math.round(innerHeight * governor.dpr)}`;
  const num = (n: number, d = 0) => n.toLocaleString("fr-FR", { maximumFractionDigits: d });
  // Narrow screens (phone in portrait) keep one line: no triangles, no pixel size.
  const wide = innerWidth >= 600;
  meter.textContent =
    `${num(frames.fps())} i/s · lentes ${num(frames.quantile(0.95))} ms · calcul ${num(work.quantile(0.5), 1)} ms · ` +
    `${draw.calls} appels${wide ? ` · ${num(draw.triangles / 1000)} k tri` : ""} · ×${num(governor.dpr, 2)}` +
    (wide ? ` (${px})` : "");
}

function tick(now: number): void {
  const ms = now - last;
  const dt = Math.min(0.1, ms / 1000);
  last = now;
  const running = store.screen === "play" || store.screen === "station";
  if (!running && store.screen !== "pause" && input.padConfirm()) {
    if (store.screen === "title") {
      if (store.hasSave) actions.continueGame();
      else actions.newGame();
    }
  }
  if (store.screen === "station" && input.padConfirm()) actions.undock();
  if (store.screen === "map" && input.padMap()) actions.closeMap();
  if (running) {
    // The sim never reads the clock: it gets the local day for the daily missions.
    const now = new Date();
    game.today = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
    game.clock = now.getTime();
    // One step per displayed frame (split when the frame is long): a fixed 1/60 s step judders on 90 and 120 Hz
    // screens, where some frames would advance nothing.
    const n = Math.max(1, Math.ceil(dt / STEP - 0.05));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const cmd: Command = store.screen === "play" ? input.poll(h) : {};
      if (pendingUndock) {
        cmd.undock = true;
        pendingUndock = false;
      }
      step(game, cmd, h);
    }
    const evs = drainEvents(game);
    tracker.update(game, evs, dt, store.screen === "play");
    if (evs.length) {
      view.events(evs, game);
      hud.events(evs, game);
      sound.events(evs);
      for (const e of evs) {
        if (e.type === "docked") {
          store.go("station");
          ui.menu = null;
          persist(true);
          void cloud.check(null);
        } else if (e.type === "undocked") {
          store.towed = false;
          store.go("play");
          persist(true);
        } else if (e.type === "respawn") store.towed = true;
        else if (e.type === "questDone" || e.type === "levelUp") persist(true);
      }
    }
    saveClock += dt;
    if (saveClock > 10) {
      saveClock = 0;
      persist();
    }
  }
  const t0 = performance.now();
  view.render(game, store.screen === "pause" || store.screen === "map" ? 0 : dt);
  if (store.screen === "play") hud.draw(hudCtx, game, view, ui, dt, W, H);
  else hudCtx.clearRect(0, 0, W, H);
  measure(ms, performance.now() - t0);
  sound.update(store.screen === "play" ? game.player.thr : 0, store.screen === "play" && game.jump?.phase === "jump");
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
performance.mark("starfall-ready");

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    const doc = persist();
    if (doc) cloud.flush(doc);
    void telemetry.flush(true);
    if (store.screen === "play") store.go("pause");
  } else if (store.screen === "title" || store.screen === "station") void cloud.check(load(storage));
});
window.addEventListener("pagehide", () => {
  const doc = persist();
  if (doc) cloud.flush(doc);
  telemetry.track("session_end", { secs: Math.round(performance.now() / 1000), play: Math.round(tracker.play) });
  void telemetry.flush(true);
  void vigie.flush(true);
});
void cloud.check(saved);

declare global {
  interface Window {
    starfall: {
      readonly state: GameState;
      view: View;
      store: Store;
      actions: Actions;
      telemetry: Telemetry;
      /** HUD buttons and folded panels, for scripts that tap the HUD. */
      ui: UiState;
      spawn(
        type: Foe["type"],
        x: number,
        y: number,
        lv: number,
        opts?: { elite?: boolean; aggro?: boolean; name?: string },
      ): Foe;
      incident(kind: IncidentKind): boolean;
      rover(zone: number): Foe;
    };
  }
}
window.starfall = {
  get state() {
    return game;
  },
  view,
  store,
  actions,
  telemetry,
  ui,
  /** Debug and screenshot scripts (scripts/essai): puts a foe at (x, y), aggressive if asked. */
  spawn(type, x, y, lv, opts = {}) {
    const f = makeFoe(game, type, x, y, lv, opts.elite ?? false);
    if (opts.aggro) f.aggro = true;
    if (opts.name) nameFoe(game, f, opts.name);
    game.foes.push(f);
    return f;
  },
  /** Starts an in-flight incident around the ship. */
  incident: (kind) => startIncident(game, kind),
  /** Raises a zone's roaming boss 500 u ahead of the ship. */
  rover: (zone) => spawnRover(game, zone, game.player.x + 500, game.player.y),
};
