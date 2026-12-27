import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { adminCreds } from "./admin.ts";
import { createApp } from "./app.ts";
import { EventStore } from "./events.ts";
import { SaveStore } from "./store.ts";

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? "data/starfall.db";
const EVENTS_PATH = process.env.EVENTS_PATH ?? join(dirname(DB_PATH), "events.db");
const BACKUP_DIR = process.env.BACKUP_DIR ?? join(dirname(DB_PATH), "backups");
const STATIC_DIR = process.env.STATIC_DIR ?? "dist";
/** Daily copies kept in BACKUP_DIR, per database. */
const KEEP = 14;

mkdirSync(dirname(DB_PATH), { recursive: true });
mkdirSync(dirname(EVENTS_PATH), { recursive: true });
mkdirSync(BACKUP_DIR, { recursive: true });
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
    }
  }
}

/** Hourly: daily copies, and statistics past their retention dropped. */
function hourly(): void {
  backup();
  try {
    const n = events.purge(Date.now());
    if (n) console.log(`purged ${n} old events`);
  } catch (e) {
    console.error("purge failed", e);
  }
}

hourly();
const timer = setInterval(hourly, 3600_000);

const admin = adminCreds(process.env) ?? undefined;
if (admin && admin.password.length < 12)
  console.warn("admin dashboard: ADMIN_PASSWORD is short, 12 characters or more advised");
console.log(admin ? "admin dashboard on /admin" : "admin dashboard off (ADMIN_USER and ADMIN_PASSWORD not set)");

const server = createServer(createApp({ store, events, admin, staticDir: STATIC_DIR }));
server.listen(PORT, () => console.log(`starfall on :${PORT}, saves in ${DB_PATH}, statistics in ${EVENTS_PATH}`));

function stop(): void {
  clearInterval(timer);
  server.close(() => {
    store.close();
    events.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
