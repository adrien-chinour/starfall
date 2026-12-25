import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { createApp } from "./app.ts";
import { SaveStore } from "./store.ts";

const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? "data/starfall.db";
const BACKUP_DIR = process.env.BACKUP_DIR ?? join(dirname(DB_PATH), "backups");
const STATIC_DIR = process.env.STATIC_DIR ?? "dist";
/** Daily copies kept in BACKUP_DIR. */
const KEEP = 14;

mkdirSync(dirname(DB_PATH), { recursive: true });
mkdirSync(BACKUP_DIR, { recursive: true });
const store = new SaveStore(DB_PATH);

/** One copy per day (the file name holds the date), the oldest beyond KEEP removed. */
function backup(): void {
  const day = new Date().toISOString().slice(0, 10);
  const name = `starfall-${day}.db`;
  try {
    const files = readdirSync(BACKUP_DIR).filter((f) => /^starfall-\d{4}-\d{2}-\d{2}\.db$/.test(f));
    if (!files.includes(name)) {
      store.backup(join(BACKUP_DIR, name));
      files.push(name);
      console.log(`backup ${name}`);
    }
    for (const f of files.sort().slice(0, -KEEP)) rmSync(join(BACKUP_DIR, f));
  } catch (e) {
    console.error("backup failed", e);
  }
}

backup();
const timer = setInterval(backup, 3600_000);

const server = createServer(createApp({ store, staticDir: STATIC_DIR }));
server.listen(PORT, () => console.log(`starfall on :${PORT}, saves in ${DB_PATH}`));

function stop(): void {
  clearInterval(timer);
  server.close(() => {
    store.close();
    process.exit(0);
  });
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
