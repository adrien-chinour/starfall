import { readFile, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, join, normalize, sep } from "node:path";
import type { Catalog, NodeVigie, ServerReporter } from "@adrien-chinour/vigie/node";
import type { CloudDoc } from "../src/save/protocol.ts";
import { checkBasic, parseDays, PERIODS, type AdminCreds, type AdminReport } from "./admin.ts";
import { InvalidBatch, parseBatch, type EventStore } from "./events.ts";
import { report } from "./stats.ts";
import { insights } from "./insights.ts";
import type { SaveStore } from "./store.ts";

export const MAX_BODY = 64 * 1024;
/** A batch of signals: what Vigie itself accepts. */
const MAX_BATCH = 256 * 1024;
/** Routes timed for Vigie. */
const WATCHED = new Set(["/api/saves", "/api/saves/me", "/api/saves/me/link", "/api/saves/me/recovery", "/api/claim"]);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

/** Requests allowed per client and per window, by bucket. */
const LIMITS = {
  create: [20, 3600_000],
  claim: [30, 600_000],
  api: [1200, 600_000],
  events: [120, 600_000],
  /** Wrong admin passwords: past this, every attempt is refused for the rest of the window, right or wrong. */
  admin: [10, 600_000],
} as const;
type Bucket = keyof typeof LIMITS;

export interface AppOptions {
  store: SaveStore;
  /** Game statistics; without it POST /api/events answers 404. */
  events?: EventStore;
  /** Admin dashboard credentials (ADMIN_USER, ADMIN_PASSWORD); without them /admin does not exist. */
  admin?: AdminCreds;
  /** Observability; without it, what the browsers send for it is dropped. */
  vigie?: NodeVigie<Catalog>;
  /** Built game (dist/); without it only the API answers. */
  staticDir?: string;
  now?: () => number;
}

/**
 * The admin page (dist/admin/): its own scripts and styles, inline styles (Radix and the charts set them on elements),
 * data from its own origin, nothing else.
 */
const ADMIN_CSP =
  "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** Plain-text bodies of the errors outside the API. */
const TEXT: Record<number, string> = { 401: "Unauthorized", 404: "Not found", 429: "Too many requests" };

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A save document: integer version, a progress object, two numbers. Anything else is dropped. */
export function parseDoc(x: unknown): CloudDoc {
  const d = x as Partial<CloudDoc> | null;
  if (
    !d ||
    typeof d !== "object" ||
    !Number.isInteger(d.v) ||
    (d.v as number) < 0 ||
    (d.v as number) > 1000 ||
    !d.progress ||
    typeof d.progress !== "object" ||
    Array.isArray(d.progress) ||
    typeof d.hullRatio !== "number" ||
    typeof d.savedAt !== "number"
  )
    throw new HttpError(400, "invalid save document");
  return { v: d.v as number, progress: d.progress, hullRatio: d.hullRatio, savedAt: d.savedAt };
}

async function readText(req: IncomingMessage, max: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > max) throw new HttpError(413, "body too large");
      chunks.push(chunk);
    }
  } catch (e) {
    // The player closed the page or lost the network while sending: not a failure of the server.
    if ((e as NodeJS.ErrnoException).code === "ECONNRESET") throw new HttpError(400, "request interrupted");
    throw e;
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const text = await readText(req, MAX_BODY);
  try {
    const v: unknown = JSON.parse(text || "{}");
    if (!v || typeof v !== "object") throw new Error();
    return v as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

/** Client address: Cloudflare's header first, then the proxy chain, then the socket. */
function clientIp(req: IncomingMessage): string {
  const cf = req.headers["cf-connecting-ip"];
  if (typeof cf === "string" && cf) return cf;
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff) return xff.split(",")[0].trim();
  return req.socket.remoteAddress ?? "?";
}

/** HTTP handler: the save API under /api, the built game everywhere else. */
export function createApp(o: AppOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const now = o.now ?? Date.now;
  const hits = new Map<string, { n: number; until: number }>();

  const limit = (bucket: Bucket, ip: string): void => {
    const [max, win] = LIMITS[bucket];
    const k = `${bucket}:${ip}`;
    const t = now();
    let h = hits.get(k);
    if (!h || h.until < t) {
      if (hits.size > 50_000) for (const [key, v] of hits) if (v.until < t) hits.delete(key);
      h = { n: 0, until: t + win };
      hits.set(k, h);
    }
    if (++h.n > max) throw new HttpError(429, "too many requests");
  };

  /** The bucket is full: refuse without even looking at the request. */
  const exhausted = (bucket: Bucket, ip: string): boolean => {
    const h = hits.get(`${bucket}:${ip}`);
    return !!h && h.until >= now() && h.n >= LIMITS[bucket][0];
  };

  const auth = (req: IncomingMessage): string => {
    const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? "");
    const id = m ? o.store.auth(m[1], now()) : null;
    if (!id) throw new HttpError(401, "unknown device");
    return id;
  };

  async function api(req: IncomingMessage, res: ServerResponse, path: string): Promise<void> {
    const ip = clientIp(req);
    const route = `${req.method} ${path}`;
    limit("api", ip);
    switch (route) {
      case "GET /api/health":
      // Uptime probes ask with HEAD; Node leaves the body out by itself.
      case "HEAD /api/health":
        return send(res, 200, { ok: true });
      case "POST /api/saves": {
        limit("create", ip);
        const body = await readJson(req);
        return send(res, 201, o.store.create(parseDoc(body.doc), now()));
      }
      case "GET /api/saves/me": {
        const save = o.store.get(auth(req));
        if (!save) throw new HttpError(404, "save not found");
        return send(res, 200, save);
      }
      case "PUT /api/saves/me": {
        const id = auth(req);
        const body = await readJson(req);
        if (!Number.isInteger(body.baseRev)) throw new HttpError(400, "baseRev required");
        const r = o.store.put(id, parseDoc(body.doc), body.baseRev as number, now());
        return send(res, r.ok ? 200 : 409, r.value);
      }
      case "POST /api/saves/me/link":
        return send(res, 200, o.store.link(auth(req), now()));
      case "POST /api/saves/me/recovery":
        return send(res, 200, { recovery: o.store.renewRecovery(auth(req)) });
      case "POST /api/events": {
        if (!o.events) throw new HttpError(404, "no such route");
        limit("events", ip);
        // Sent as text/plain by the game, to stay a simple request (no CORS preflight): parsed the same.
        const body = await readJson(req);
        try {
          o.events.add(parseBatch(body), now());
        } catch (e) {
          if (e instanceof InvalidBatch) throw new HttpError(400, e.message);
          throw e;
        }
        res.writeHead(204, { "Cache-Control": "no-store" });
        return void res.end();
      }
      case "POST /api/vigie": {
        const status = o.vigie ? await o.vigie.relay(await readText(req, MAX_BATCH), ip) : 204;
        res.writeHead(status, { "Cache-Control": "no-store" });
        return void res.end();
      }
      case "POST /api/claim": {
        limit("claim", ip);
        const body = await readJson(req);
        const claimed = typeof body.code === "string" ? o.store.claim(body.code, now()) : null;
        if (!claimed) throw new HttpError(404, "unknown or expired code");
        return send(res, 200, claimed);
      }
      default:
        throw new HttpError(404, "no such route");
    }
  }

  /** /admin and below: HTTP Basic first, then the data (/admin/api/report) or the page's files (dist/admin/). */
  async function admin(req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
    if (!o.admin || (req.method !== "GET" && req.method !== "HEAD")) throw new HttpError(404, "not found");
    const ip = clientIp(req);
    const given = req.headers.authorization;
    if (given !== undefined && exhausted("admin", ip)) throw new HttpError(429, "too many requests");
    if (!checkBasic(given, o.admin)) {
      // A request without credentials is the browser asking what to send: only wrong ones count.
      if (given !== undefined) limit("admin", ip);
      res.setHeader("WWW-Authenticate", 'Basic realm="Starfall admin", charset="UTF-8"');
      throw new HttpError(401, "unauthorized");
    }
    res.setHeader("X-Robots-Tag", "noindex");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", ADMIN_CSP);
    const path = url.pathname;
    if (path === "/admin") {
      // The page loads its files by relative path: it needs the trailing slash. The period is kept.
      res.writeHead(301, { Location: `/admin/${url.search}`, "Cache-Control": "no-store" });
      return void res.end();
    }
    if (path === "/admin/api/report") {
      const t = now();
      const days = parseDays(url.searchParams.get("days"));
      const since = t - days * 86_400_000;
      const body: AdminReport = {
        days,
        periods: PERIODS,
        now: t,
        report: o.events ? report(o.events, since) : null,
        previous: o.events ? report(o.events, since - days * 86_400_000, since) : null,
        insights: o.events ? insights(o.events, since, Number.MAX_SAFE_INTEGER, t) : null,
        saves: o.store.summary(since),
      };
      const json = JSON.stringify(body);
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(json),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      return void res.end(req.method === "HEAD" ? undefined : json);
    }
    if (path.startsWith("/admin/api/")) throw new HttpError(404, "not found");
    await file(req, res, path, true);
  }

  /** A file of the build; the admin page's (dist/admin/) only when `admin`, after the password, and only those. */
  async function file(req: IncomingMessage, res: ServerResponse, path: string, admin = false): Promise<void> {
    if (!o.staticDir || (req.method !== "GET" && req.method !== "HEAD")) throw new HttpError(404, "not found");
    const root = normalize(o.staticDir);
    let decoded: string;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      throw new HttpError(404, "not found");
    }
    let target = normalize(join(root, decoded));
    if (target !== root && !target.startsWith(root + sep)) throw new HttpError(404, "not found");
    // Checked on the decoded path: /%61dmin/ is /admin/ on disk, and must not skip the password.
    const adminRoot = join(root, "admin");
    if ((target === adminRoot || target.startsWith(adminRoot + sep)) !== admin) throw new HttpError(404, "not found");
    let info = await stat(target).catch(() => null);
    if (info?.isDirectory()) {
      // A page in a folder (/design/) loads its files by relative path: it needs the trailing slash.
      if (!path.endsWith("/")) {
        res.writeHead(301, { Location: `${path}/`, "Cache-Control": "no-cache" });
        return void res.end();
      }
      target = join(target, "index.html");
      info = await stat(target).catch(() => null);
    }
    if (!info?.isFile()) throw new HttpError(404, "not found");
    // Hashed bundles: the game's (/assets/), the design board's (/design/assets/), the admin page's (/admin/assets/).
    // The admin's stay out of shared caches, and its page is never kept.
    const hashed = /^\/((design|admin)\/)?assets\//.test(path);
    res.writeHead(200, {
      "Content-Type": TYPES[extname(target)] ?? "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": hashed
        ? `${admin ? "private" : "public"}, max-age=31536000, immutable`
        : admin
          ? "no-store"
          : "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") return void res.end();
    res.end(await readFile(target));
  }

  /** Times a call to the save API. Paths are taken from a list: anyone can invent one. */
  function watch(req: IncomingMessage, res: ServerResponse, path: string): ServerReporter<Catalog> | undefined {
    if (!o.vigie || !WATCHED.has(path) || req.method === "OPTIONS") return undefined;
    const signals = o.vigie.request(req.headers);
    const start = performance.now();
    res.on("finish", () =>
      signals.timing(`${req.method} ${path}`, performance.now() - start, { status: res.statusCode }),
    );
    return signals;
  }

  return (req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    const path = url.pathname;
    const isApi = path === "/api" || path.startsWith("/api/");
    const isAdmin = path === "/admin" || path.startsWith("/admin/");
    if (isApi) {
      // Bearer tokens, no cookies: any page (local build, other host) may call the API.
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, PUT, POST, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Max-Age", "86400");
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        return void res.end();
      }
    }
    const signals = watch(req, res, path);
    (isApi ? api(req, res, path) : isAdmin ? admin(req, res, url) : file(req, res, path)).catch((e: unknown) => {
      const status = e instanceof HttpError ? e.status : 500;
      if (status === 500) {
        console.error(e);
        (signals ?? o.vigie)?.error(e, { path });
      }
      if (res.headersSent) return void res.end();
      if (isApi) send(res, status, { error: e instanceof HttpError ? e.message : "server error" });
      else {
        res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
        res.end(TEXT[status] ?? "Server error");
      }
    });
  };
}
