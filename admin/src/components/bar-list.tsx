import type { ReactNode } from "react";
import { int, pct } from "@/lib/format";
import { Nothing } from "./panel.tsx";

export interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
  /** Identity colour (a zone's); the HUD's cyan otherwise. */
  color?: string;
}

/**
 * Horizontal bars, longest first as given, the value at the end of each and its share of the total. Past `max`
 * rows, the rest fold into one "Autres" row.
 */
export function BarList({
  rows,
  max = 10,
  unit,
  empty,
}: {
  rows: BarRow[];
  max?: number;
  /** Word after the value in the hover text: "sessions", "morts". */
  unit: string;
  empty?: ReactNode;
}) {
  const shown = rows.length > max ? rows.slice(0, max - 1) : rows;
  const rest = rows.slice(shown.length);
  const all = rest.length
    ? [...shown, { key: "autres", label: `Autres (${rest.length})`, value: rest.reduce((n, r) => n + r.value, 0) }]
    : shown;
  const sum = all.reduce((n, r) => n + r.value, 0);
  const top = Math.max(1, ...all.map((r) => r.value));
  if (!sum) return <Nothing>{empty}</Nothing>;
  return (
    <ul className="flex flex-col gap-3">
      {all.map((r) => (
        <li
          key={r.key}
          className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5"
          title={`${int(r.value)} ${unit}, ${pct(r.value / sum)}`}
        >
          <span className="flex min-w-0 items-center gap-2 truncate text-sm">
            {"color" in r && r.color && (
              <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: r.color }} />
            )}
            <span className="truncate">{r.label}</span>
          </span>
          <span className="text-sm nums">
            <span className="figure text-base font-semibold">{int(r.value)}</span>
            <span className="ml-2 inline-block w-10 text-right text-xs text-muted-foreground">
              {pct(r.value / sum)}
            </span>
          </span>
          <span aria-hidden className="col-span-2 h-1.5 rounded-full bg-muted">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(1.5, (r.value / top) * 100)}%`,
                background: ("color" in r && r.color) || "var(--chart-1)",
              }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}
