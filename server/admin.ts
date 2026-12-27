/**
 * Admin dashboard, server side: HTTP Basic access checked against ADMIN_USER / ADMIN_PASSWORD, and the data the page
 * reads (GET /admin/api/report). The page itself is the admin/ build (React, shadcn/ui), served from dist/admin/.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { Insights } from "./insights.ts";
import type { Report } from "./stats.ts";
import type { SaveSummary } from "./store.ts";

export interface AdminCreds {
  user: string;
  password: string;
}

/** Periods offered, in days; anything else falls back to the default. */
export const PERIODS = [1, 7, 30, 90, 365] as const;
export const DEFAULT_DAYS = 7;

/** Both variables set and non-empty, or no dashboard at all. */
export function adminCreds(env: Record<string, string | undefined>): AdminCreds | null {
  const user = env.ADMIN_USER ?? "";
  const password = env.ADMIN_PASSWORD ?? "";
  return user && password ? { user, password } : null;
}

const digest = (s: string): Buffer => createHash("sha256").update(s, "utf8").digest();
/** Constant time, whatever the lengths: both sides are hashed first. */
const same = (a: string, b: string): boolean => timingSafeEqual(digest(a), digest(b));

/** True when an `Authorization: Basic …` header carries exactly these credentials. */
export function checkBasic(header: string | undefined, c: AdminCreds): boolean {
  const m = /^Basic +([A-Za-z0-9+/]+=*)$/i.exec(header ?? "");
  if (!m) return false;
  const text = Buffer.from(m[1], "base64").toString("utf8");
  const i = text.indexOf(":");
  if (i < 0) return false;
  // Both compared every time: no early exit that would tell a right user from a wrong one.
  const user = same(text.slice(0, i), c.user);
  const password = same(text.slice(i + 1), c.password);
  return user && password;
}

export function parseDays(v: string | null): number {
  const n = Number(v);
  return (PERIODS as readonly number[]).includes(n) ? n : DEFAULT_DAYS;
}

/** What GET /admin/api/report?days=N answers: the figures of the period, read by the admin/ page. */
export interface AdminReport {
  days: number;
  periods: readonly number[];
  /** Server time of the report, in ms. */
  now: number;
  /** Null when the server keeps no statistics. */
  report: Report | null;
  /** The period just before, as long: for the changes shown beside each figure. */
  previous: Report | null;
  insights: Insights | null;
  saves: SaveSummary;
}
