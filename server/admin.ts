/**
 * Admin dashboard: HTTP Basic access checked against ADMIN_USER / ADMIN_PASSWORD, and the page, rendered on the
 * server from the statistics report and the save counts. No script: the page only reads, links change the period.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { Report } from "./stats.ts";
import type { SaveSummary } from "./store.ts";

export interface AdminCreds {
  user: string;
  password: string;
}

/** Periods offered, in days; anything else falls back to the default. */
export const PERIODS = [1, 7, 30, 90, 365] as const;
export const DEFAULT_DAYS = 7;
const DAY = 86_400_000;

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

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Every text that reaches the page goes through here: event data comes from players' browsers. */
export const esc = (v: unknown): string => String(v).replace(/[&<>"']/g, (c) => ESC[c]);

const fmt = (n: number): string => n.toLocaleString("fr-FR");
const date = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10);
const short = (day: number): string => {
  const d = new Date(day * DAY);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

function tile(label: string, value: string, note = ""): string {
  return `<div class="tile"><p class="label">${esc(label)}</p><p class="value">${esc(value)}</p>${
    note ? `<p class="note">${esc(note)}</p>` : ""
  }</div>`;
}

/** Horizontal bars, one series: the row label, the bar, its value at the tip; the rest in the tooltip. */
function bars(rows: { label: string; value: number; tip?: string }[], empty = "Aucune donnée sur la période."): string {
  if (!rows.length) return `<p class="empty">${esc(empty)}</p>`;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return `<div class="bars">${rows
    .map((r) => {
      const tip = `${r.label} · ${fmt(r.value)}${r.tip ? ` · ${r.tip}` : ""}`;
      return `<div class="bar" title="${esc(tip)}"><span class="name">${esc(r.label)}</span><span class="track"><span class="fill" style="width:${((r.value / max) * 100).toFixed(1)}%"></span></span><span class="num">${fmt(r.value)}</span></div>`;
    })
    .join("")}</div>`;
}

function table(head: string[], rows: (string | number)[][], empty = "Aucune donnée sur la période."): string {
  if (!rows.length) return `<p class="empty">${esc(empty)}</p>`;
  const cell = (v: string | number) => (typeof v === "number" ? `<td class="n">${fmt(v)}</td>` : `<td>${esc(v)}</td>`);
  return `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map(cell).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

/** Players per day, every day of the period (zero days included), with its table view. */
function activity(r: Report, days: number, now: number): string {
  const last = Math.floor(now / DAY);
  const first = last - days + 1;
  const by = new Map(r.daily.map((d) => [d.day, d]));
  const series = Array.from({ length: days }, (_, i) => {
    const d = by.get(first + i);
    return { day: first + i, devices: d?.devices ?? 0, sessions: d?.sessions ?? 0 };
  });
  const max = Math.max(1, ...series.map((d) => d.devices));
  const peak = series.reduce((a, b) => (b.devices > a.devices ? b : a), series[0]);
  const cols = series
    .map((d) => {
      const h = (d.devices / max) * 100;
      const tip = `${date(d.day)} · ${fmt(d.devices)} joueurs · ${fmt(d.sessions)} sessions`;
      return `<div class="col" title="${esc(tip)}">${d.devices ? `<span class="cfill" style="height:${h.toFixed(1)}%"></span>` : ""}</div>`;
    })
    .join("");
  const rows = [...series].reverse().map((d) => [date(d.day), d.devices, d.sessions]);
  return `<div class="chart"><p class="peak">Pic : ${fmt(peak.devices)} joueurs le ${esc(short(peak.day))}</p><div class="cols">${cols}</div><div class="axis"><span>${esc(short(first))}</span><span>${esc(short(last))}</span></div></div><details><summary>Voir le tableau</summary>${table(["jour", "joueurs", "sessions"], rows)}</details>`;
}

function card(title: string, body: string, wide = false): string {
  return `<section class="card${wide ? " wide" : ""}"><h2>${esc(title)}</h2>${body}</section>`;
}

export interface AdminPage {
  /** Null when the server keeps no statistics. */
  report: Report | null;
  saves: SaveSummary;
  days: number;
  now: number;
}

export function renderAdmin({ report: r, saves, days, now }: AdminPage): string {
  const nav = PERIODS.map(
    (p) => `<a href="/admin?days=${p}"${p === days ? ' aria-current="page"' : ""}>${p === 1 ? "24 h" : `${p} j`}</a>`,
  ).join("");
  const since = date(Math.floor((now - days * DAY) / DAY));
  const parts: string[] = [];
  if (r) {
    const hours = Math.round(r.playMinutes / 6) / 10;
    parts.push(
      `<div class="tiles">${[
        tile("Joueurs", fmt(r.devices), "appareils distincts"),
        tile("Sessions", fmt(r.sessions)),
        tile("Temps de vol", `${fmt(hours)} h`),
        tile("Session médiane", `${fmt(r.medianSessionMinutes)} min`),
        tile("Sauvegardes en ligne", fmt(saves.saves), `${fmt(saves.active)} écrites sur la période`),
      ].join("")}</div>`,
    );
    parts.push('<div class="grid">');
    parts.push(card("Joueurs par jour", activity(r, days, now), true));
    parts.push(
      card(
        "Missions terminées",
        table(
          ["mission", "joueurs", "durée méd. (min)", "morts méd."],
          r.missions.map((m) => [m.id, m.players, m.medianMinutes, m.medianDeaths]),
        ),
      ),
    );
    parts.push(
      card(
        "Niveau atteint",
        bars(r.levels.map((l) => ({ label: `niv. ${l.level}`, value: l.players, tip: "joueurs" }))),
      ),
    );
    parts.push(card("Morts par zone", bars(r.deathsByZone.map((d) => ({ label: d.zone, value: d.deaths })))));
    parts.push(card("Morts par cause", bars(r.deathsByCause.map((d) => ({ label: d.by, value: d.deaths })))));
    parts.push(
      card(
        "Boss",
        table(
          ["boss", "apparitions", "victoires", "combat méd. (s)"],
          r.bosses.map((b) => [b.name, b.spawns, b.kills, b.medianSeconds]),
        ),
      ),
    );
    parts.push(
      card("Versions du jeu", bars(r.versions.map((v) => ({ label: v.version, value: v.sessions, tip: "sessions" })))),
    );
    const perf = r.perf.samples
      ? `<p class="line">${fmt(r.perf.medianFps)} images par seconde en médiane · ${fmt(Math.round(r.perf.slowShare * 100))} % des mesures sous 40 · ${fmt(r.perf.qualityDown)} baisses de résolution</p>`
      : `<p class="empty">Aucune mesure de performance sur la période.</p>`;
    parts.push(
      card(
        "Appareils",
        bars([
          { label: "tactile", value: r.inputs.touch, tip: "sessions" },
          { label: "souris", value: r.inputs.mouse, tip: "sessions" },
          { label: "manette", value: r.inputs.gamepad, tip: "sessions" },
        ]) + perf,
      ),
    );
    parts.push(
      card(
        "Sauvegarde en ligne",
        `<p class="line">${fmt(saves.saves)} sauvegardes · ${fmt(saves.active)} écrites sur la période · ${fmt(saves.devices)} appareils reliés · ${fmt(saves.shared)} sur plusieurs appareils</p>` +
          bars(
            Object.entries(r.cloud)
              .sort((a, b) => b[1] - a[1])
              .map(([k, v]) => ({ label: k.replace(/^cloud_/, ""), value: v, tip: "événements" })),
            "Aucun événement de sauvegarde en ligne sur la période.",
          ),
      ),
    );
    parts.push(
      card(
        "Erreurs du jeu",
        table(
          ["message", "nombre"],
          r.errors.map((e) => [e.msg, e.count]),
          "Aucune erreur sur la période.",
        ),
        true,
      ),
    );
    parts.push("</div>");
  } else {
    parts.push(
      `<div class="tiles">${tile("Sauvegardes en ligne", fmt(saves.saves), `${fmt(saves.active)} écrites sur la période`)}</div>`,
      '<p class="empty">Le serveur ne garde pas de statistiques.</p>',
    );
  }
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<title>Starfall · tableau de bord</title>
<style>${CSS}</style>
</head>
<body>
<header><h1>Starfall <span>· tableau de bord</span></h1><nav aria-label="Période">${nav}</nav></header>
<p class="period">Depuis le ${esc(since)} (jours en UTC) · généré le ${esc(new Date(now).toISOString().slice(0, 16).replace("T", " "))} UTC</p>
<main>${parts.join("")}</main>
</body>
</html>`;
}

const CSS = `
@font-face{font-family:Rajdhani;font-weight:600;src:url(/fonts/rajdhani-600.woff2) format("woff2")}
@font-face{font-family:Rajdhani;font-weight:700;src:url(/fonts/rajdhani-700.woff2) format("woff2")}
@font-face{font-family:"Titillium Web";font-weight:400;src:url(/fonts/titillium-400.woff2) format("woff2")}
:root{--space:#02040a;--panel:#070d17;--edge:#1c2a3b;--ink:#d5dfea;--mute:#8a9bb0;--cy:#4fc3f7;--gold:#e9b65a}
*{box-sizing:border-box}
body{margin:0;padding:24px;background:var(--space);color:var(--ink);font:15px/1.45 "Titillium Web",system-ui,sans-serif}
header{display:flex;flex-wrap:wrap;gap:12px 24px;align-items:center;justify-content:space-between}
h1{margin:0;font:700 26px/1.1 Rajdhani,sans-serif;letter-spacing:.04em}
h1 span{color:var(--mute);font-weight:600}
nav{display:flex;gap:6px}
nav a{padding:5px 12px;border:1px solid var(--edge);border-radius:4px;color:var(--mute);text-decoration:none;font:600 14px Rajdhani,sans-serif}
nav a:hover{color:var(--ink);border-color:var(--mute)}
nav a[aria-current]{color:var(--space);background:var(--cy);border-color:var(--cy)}
.period{margin:6px 0 20px;color:var(--mute);font-size:13px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-bottom:12px}
.tile,.card{background:var(--panel);border:1px solid var(--edge);border-radius:6px;padding:14px 16px}
.tile p{margin:0}
.label{color:var(--mute);font-size:13px}
.value{font:700 30px/1.15 Rajdhani,sans-serif;margin-top:4px!important}
.note{color:var(--mute);font-size:12px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:12px}
.card.wide{grid-column:1/-1}
h2{margin:0 0 12px;font:700 17px Rajdhani,sans-serif;letter-spacing:.03em}
.empty{color:var(--mute);margin:0}
.line{margin:12px 0 0;color:var(--ink)}
.bars{display:grid;gap:6px}
.bar{display:grid;grid-template-columns:minmax(70px,30%) 1fr auto;gap:10px;align-items:center;padding:2px 0}
.bar:hover .fill{background:#8bd8fa}
.name{color:var(--mute);font-size:13px;overflow-wrap:anywhere}
.track{height:12px;display:block}
.fill{display:block;height:12px;min-width:2px;background:var(--cy);border-radius:0 4px 4px 0}
.num{font:600 15px Rajdhani,sans-serif;min-width:2.5em;text-align:right}
.chart{position:relative}
.peak{margin:0 0 8px;color:var(--mute);font-size:13px}
.cols{display:flex;align-items:flex-end;gap:2px;height:150px;border-bottom:1px solid var(--edge)}
.col{flex:1 1 0;min-width:0;height:100%;display:flex;align-items:flex-end;justify-content:center}
.col:hover{background:rgba(79,195,247,.08)}
.cfill{display:block;width:100%;max-width:24px;min-height:2px;background:var(--cy);border-radius:4px 4px 0 0}
.axis{display:flex;justify-content:space-between;color:var(--mute);font-size:12px;margin-top:4px}
details{margin-top:10px}
summary{cursor:pointer;color:var(--mute);font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14px}
th{text-align:left;color:var(--mute);font-weight:400;font-size:13px;border-bottom:1px solid var(--edge);padding:4px 8px 6px 0}
td{padding:5px 8px 5px 0;border-bottom:1px solid #111b28;overflow-wrap:anywhere}
td.n{font:600 15px Rajdhani,sans-serif;text-align:right;white-space:nowrap}
th:not(:first-child){text-align:right}
@media (max-width:600px){body{padding:14px}.grid{grid-template-columns:1fr}.value{font-size:26px}}
`;
