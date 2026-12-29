/**
 * Browser test kit: opens the built game in Chrome (Playwright), on a seeded save, and takes screenshots.
 * Used by the `essai-jeu` skill and runnable by hand: `node scripts/essai/exemple.ts`.
 *
 * Environment: ESSAI_URL (served build, default http://127.0.0.1:4173/), ESSAI_OUT (screenshot folder,
 * default /tmp/starfall-essai), CHROME (browser binary, default /usr/bin/google-chrome).
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright-core";
import { QUEST, type DestId } from "../../src/data/quest.ts";
import { SAVE_KEY, SAVE_VERSION } from "../../src/save/save.ts";
import { newProgress, type Foe, type FoeType, type GameState, type Progress } from "../../src/game/state.ts";

/** What the game exposes for debugging (src/main.ts), seen from the page. */
declare global {
  interface Window {
    starfall: {
      readonly state: GameState;
      spawn(
        type: FoeType,
        x: number,
        y: number,
        lv: number,
        opts?: { elite?: boolean; aggro?: boolean; name?: string },
      ): Foe;
      incident(kind: "distress" | "cache" | "ambush"): boolean;
      rover(zone: number): Foe;
    };
  }
}

export const URL = process.env.ESSAI_URL ?? "http://127.0.0.1:4173/";
export const OUT = process.env.ESSAI_OUT ?? "/tmp/starfall-essai";
const CHROME = process.env.CHROME ?? "/usr/bin/google-chrome";

export const VIEWPORTS = {
  bureau: { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
  mobile: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
  large: { viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 },
  paysage: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
} as const;

/** The mission that makes each destination known: a save past it knows the destination. */
const FOUND_BY: Partial<Record<DestId, string>> = {
  sigma: "1.3",
  kappa: "2.1",
  vigilant: "2.4",
  lumen: "3.1",
  forge: "3.4",
  citadel: "4.1",
  phare: "5.1",
  envers: "6.1",
};

const index = (id: string): number => {
  const i = QUEST.findIndex((m) => m.id === id);
  if (i < 0) throw new Error(`Mission inconnue : ${id}`);
  return i;
};

/** Progress of a pilot who just reached mission `id`, at its minimum level; `extra` overrides any field. */
export function progressAt(id: string, extra: Partial<Progress> = {}): Progress {
  const qi = index(id);
  const p = newProgress();
  const known = { ...p.known };
  for (const [dest, by] of Object.entries(FOUND_BY)) known[dest as DestId] = qi > index(by);
  return {
    ...p,
    level: QUEST[qi].level,
    questIndex: qi,
    known,
    beam: qi > index("2.1"),
    credits: 2000,
    ...extra,
  };
}

export async function launch(): Promise<Browser> {
  mkdirSync(OUT, { recursive: true });
  return chromium.launch({
    executablePath: CHROME,
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
  });
}

export interface Session {
  page: Page;
  /** JavaScript errors of the page: `finish` fails when there is any. */
  errors: string[];
}

const sessions: Session[] = [];

/** Opens the title screen on a fresh browser context whose save is `progress`, closing the previous one. */
export async function open(
  browser: Browser,
  progress: Progress,
  opts: { device?: keyof typeof VIEWPORTS; hullRatio?: number } = {},
): Promise<Session> {
  // One page at a time: several WebGL pages on the software renderer stall the browser.
  for (const old of sessions) if (!old.page.isClosed()) await old.page.context().close();
  const ctx = await browser.newContext(VIEWPORTS[opts.device ?? "bureau"]);
  const doc = { v: SAVE_VERSION, progress, hullRatio: opts.hullRatio ?? 1, savedAt: 1 };
  // Seeded once per context: a reload keeps what the game saved since.
  await ctx.addInitScript(
    ([key, json]) => {
      if (sessionStorage.getItem("essai.seeded")) return;
      localStorage.setItem(key, json);
      localStorage.setItem("starfall.settings", JSON.stringify({ muted: true }));
      sessionStorage.setItem("essai.seeded", "1");
    },
    [SAVE_KEY, JSON.stringify(doc)] as const,
  );
  const page = await ctx.newPage();
  const s: Session = { page, errors: [] };
  page.on("pageerror", (e) => s.errors.push(e.message));
  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2500);
  sessions.push(s);
  return s;
}

/** Title screen → station of the saved home port. */
export async function continueGame(s: Session): Promise<void> {
  await s.page.click("text=Continuer", { force: true });
  await s.page.waitForTimeout(1500);
}

/** Station → space, then a short wait for the camera. */
export async function undock(s: Session): Promise<void> {
  await s.page.click("text=Décoller", { force: true });
  await s.page.waitForTimeout(1200);
}

/** A tab of the city screen: "Quai", "Chantier naval", "Équipementier". */
export async function tab(s: Session, name: string): Promise<void> {
  await s.page.click(`nav.tabs button:has-text("${name}")`, { force: true });
  await s.page.waitForTimeout(500);
}

/** Moves the ship, stops it and cancels its destination; `clear` also removes the foes around. */
export async function teleport(s: Session, x: number, y: number, clear = true): Promise<void> {
  await s.page.evaluate(
    ([x, y, clear]) => {
      const g = window.starfall.state;
      g.player.x = x;
      g.player.y = y;
      g.player.vx = g.player.vy = 0;
      g.dest = null;
      if (clear) g.foes = g.foes.filter((f) => f.site >= 0);
    },
    [x, y, clear] as const,
  );
}

/** The ship can no longer die (its hull bar shows 1 000 000: say so under the screenshot). */
export async function invulnerable(s: Session): Promise<void> {
  await s.page.evaluate(() => {
    const p = window.starfall.state.player;
    p.hull = p.shield = 1e6;
  });
}

/** Lets the game run `ms` while the ship holds still, so the camera settles on it. */
export async function hold(s: Session, ms: number): Promise<void> {
  await s.page.evaluate(
    (ms) =>
      new Promise<void>((done) => {
        const g = window.starfall.state;
        const t0 = performance.now();
        const tick = () => {
          g.player.vx = g.player.vy = 0;
          g.dest = null;
          if (performance.now() - t0 < ms) requestAnimationFrame(tick);
          else done();
        };
        tick();
      }),
    ms,
  );
}

/** Puts a foe at (dx, dy) from the ship, aggressive by default. */
export async function spawn(
  s: Session,
  type: FoeType,
  dx: number,
  dy: number,
  opts: { lv?: number; elite?: boolean; aggro?: boolean; name?: string } = {},
): Promise<void> {
  await s.page.evaluate(
    ([type, dx, dy, lv, elite, aggro, name]) => {
      const p = window.starfall.state.player;
      window.starfall.spawn(type, p.x + dx, p.y + dy, lv ?? window.starfall.state.progress.level, {
        elite,
        aggro,
        name: name ?? undefined,
      });
    },
    [type, dx, dy, opts.lv ?? null, opts.elite ?? false, opts.aggro ?? true, opts.name ?? null] as const,
  );
}

/** Screenshot `<OUT>/<name>.png`; `full` captures the whole scrolled page (screens). */
export async function shot(s: Session, name: string, full = false): Promise<string> {
  const path = join(OUT, `${name}.png`);
  await s.page.screenshot({ path, fullPage: full });
  console.log(path);
  return path;
}

/** Closes the browser; fails if a page threw a JavaScript error. */
export async function finish(browser: Browser): Promise<void> {
  await browser.close();
  const errors = sessions.flatMap((s) => s.errors);
  if (errors.length) {
    console.error(`Erreurs JavaScript :\n${errors.join("\n")}`);
    process.exitCode = 1;
  }
}
