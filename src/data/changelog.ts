import raw from "../../CHANGELOG.md?raw";
import { RELEASE, type GameRelease } from "./version.ts";

/** One version of the changelog, or the pending changes merged since the last one (`version` null). */
export interface Release {
  version: string | null;
  /** ISO date, empty for pending changes. */
  date: string;
  title: string;
  items: string[];
}

const PENDING = "À venir";

/**
 * Reads the changelog: `## <version> · <date> · <title>` (or `## À venir`) headings, then `- ` items whose following
 * indented lines continue them. Anything before the first heading is the file's own preamble.
 */
export function parseChangelog(text: string): Release[] {
  const out: Release[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("## ")) {
      const head = line.slice(3).trim();
      if (head === PENDING) out.push({ version: null, date: "", title: "", items: [] });
      else {
        const [version = "", date = "", ...title] = head.split(" · ");
        out.push({ version, date, title: title.join(" · "), items: [] });
      }
      continue;
    }
    const cur = out.at(-1);
    if (!cur) continue;
    if (line.startsWith("- ")) cur.items.push(line.slice(2).trim());
    else if (line.startsWith("  ") && line.trim() && cur.items.length > 0)
      cur.items[cur.items.length - 1] += ` ${line.trim()}`;
  }
  return out;
}

/**
 * The pending changes become the release the build is for: the file keeps `## À venir`, the version comes from the
 * release (GAME_VERSION at build). Nothing changes for a development build, or when the file already has an entry for
 * that version.
 */
export function stamp(releases: Release[], r: GameRelease): Release[] {
  const [first, ...rest] = releases;
  if (r.version === "dev" || first?.version !== null || releases.some((x) => x.version === r.version)) return releases;
  return [{ ...first, version: r.version, date: r.date, title: r.title }, ...rest];
}

export const RELEASES: readonly Release[] = stamp(parseChangelog(raw), RELEASE);

/** "2026-12-26" → "26 décembre 2026". */
export const releaseDate = (iso: string): string => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};
