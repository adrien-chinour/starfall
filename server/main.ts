import { mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { createVigie } from "@adrien-chinour/vigie/node";
import { adminCreds } from "./admin.ts";
import { createApp } from "./app.ts";
import { EventStore } from "./events.ts";
import { measureSaves } from "./measures.ts";
import { SaveStore } from "./store.ts";

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? "data/starfall.db";
const EVENTS_PATH = process.env.EVENTS_PATH ?? join(dirname(DB_PATH), "events.db");
const BACKUP_DIR = process.env.BACKUP_DIR ?? join(dirname(DB_PATH), "backups");
const STATIC_DIR = process.env.STATIC_DIR ?? "dist";
const MAPS_DIR = process.env.MAPS_DIR ?? "dist-maps";
/** Daily copies kept in BACKUP_DIR, per database. */
const KEEP = 14;

mkdirSync(dirname(DB_PATH), { recursive: true });
mkdirSync(dirname(EVENTS_PATH), { recursive: true });
mkdirSync(BACKUP_DIR, { recursive: true });

/** The release of the built game (vite.config.ts). */
function release(): string {
  try {
    return (JSON.parse(readFileSync(join(STATIC_DIR, "release.json"), "utf8")) as { release: string }).release;
  } catch {
    return "dev";
  }
}
// Without VIGIE_URL and VIGIE_KEY, nothing is sent.
const vigie = createVigie({ release: release(), endpoint: process.env.VIGIE_URL, key: process.env.VIGIE_KEY });
void vigie.sourceMaps(MAPS_DIR).then((n) => n && console.log(`${n} source maps sent to Vigie`));

const store = new SaveStore(DB_PATH);
const events = new EventStore(EVENTS_PATH);
const databases: [string, { backup(path: string): void }][] = [
  ["starfall", store],
  ["events", events],
];

/** One copy per database and per day (the file name holds the date), the oldest beyond KEEP removed. */
function backup(): void {
  const day = new Date().toISOString().slice(0, 10);
  for (const [prefix, db] of databases) {
    const name = `${prefix}-${day}.db`;
    try {
      const pattern = new RegExp(`^${prefix}-\\d{4}-\\d{2}-\\d{2}\\.db$`);
      const files = readdirSync(BACKUP_DIR).filter((f) => pattern.test(f));
      if (!files.includes(name)) {
        db.backup(join(BACKUP_DIR, name));
        files.push(name);
        console.log(`backup ${name}`);
      }
      for (const f of files.sort().slice(0, -KEEP)) rmSync(join(BACKUP_DIR, f));
    } catch (e) {
      console.error(`backup ${prefix} failed`, e);
      vigie.error(e, { job: "backup" });
    }
  }
}

/** Hourly: daily copies, statistics past their retention dropped, and what the server keeps counted for Vigie. */
function hourly(): void {
  backup();
  try {
    const n = events.purge(Date.now());
    if (n) console.log(`purged ${n} old events`);
  } catch (e) {
    console.error("purge failed", e);
    vigie.error(e, { job: "purge" });
  }
  try {
    measureSaves(store, vigie, Date.now());
  } catch (e) {
    console.error("measures failed", e);
    vigie.error(e, { job: "measures" });
  }
}

hourly();
const timer = setInterval(hourly, 3600_000);

const admin = adminCreds(process.env) ?? undefined;
if (admin && admin.password.length < 12)
  console.warn("admin dashboard: ADMIN_PASSWORD is short, 12 characters or more advised");
console.log(admin ? "admin dashboard on /admin" : "admin dashboard off (ADMIN_USER and ADMIN_PASSWORD not set)");

const server = createServer(createApp({ store, events, admin, staticDir: STATIC_DIR, vigie }));
server.listen(PORT, () => console.log(`starfall on :${PORT}, saves in ${DB_PATH}, statistics in ${EVENTS_PATH}`));

function stop(): void {
  clearInterval(timer);
  server.close(() => {
    store.close();
    events.close();
    void vigie.flush().finally(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
