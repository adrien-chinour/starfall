import { useMemo, useState } from "react";
import { int, plural } from "@/lib/format";
import { mapPoint, type Insights } from "@/lib/insights";
import { causeName } from "@/lib/model";
import { ZONES } from "../../../src/data/zones.ts";
import { Nothing } from "./panel.tsx";

const SIZE = 100;
const C = SIZE / 2;

/**
 * Where ships were destroyed, on the system's map drawn as rings of equal width (one per zone): the angle is the
 * game's, the distance reads zone by zone. Each death is a faint dot, so the places where many fall stand out.
 */
export function DeathMap({ deaths, total }: { deaths: Insights["deaths"]; total: number }) {
  const [cause, setCause] = useState<string | null>(null);
  const causes = useMemo(() => {
    const n = new Map<string, number>();
    for (const d of deaths) n.set(d.by, (n.get(d.by) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [deaths]);
  const shown = cause ? deaths.filter((d) => d.by === cause) : deaths;
  const points = useMemo(() => shown.map((d) => mapPoint(d.x, d.y)), [shown]);
  if (!deaths.length) return <Nothing title="Aucune mort sur la période" />;
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-start">
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="mx-auto aspect-square w-full max-w-[34rem] shrink-0"
        role="img"
        aria-label={`Carte du système : ${plural(shown.length, "mort")} placées`}
      >
        {ZONES.map((z, i) => {
          const r = ((i + 1) / ZONES.length) * (C - 1);
          return (
            <g key={z.name}>
              <circle cx={C} cy={C} r={r} fill="none" stroke={z.color} strokeOpacity={0.35} strokeWidth={0.25} />
              <text
                x={C}
                y={C - r + 2.4}
                textAnchor="middle"
                fontSize={1.9}
                fill={z.color}
                fillOpacity={0.8}
                className="font-heading"
              >
                {z.name}
              </text>
            </g>
          );
        })}
        <circle cx={C} cy={C} r={0.9} fill="var(--foreground)" />
        {points.map(([x, y], i) => (
          <circle
            key={i}
            cx={C + x * (C - 1)}
            cy={C + y * (C - 1)}
            r={0.7}
            fill="var(--destructive)"
            fillOpacity={0.45}
          />
        ))}
      </svg>
      <div className="flex min-w-0 flex-col gap-2 md:w-56">
        <p className="text-xs text-muted-foreground">
          {deaths.length < total
            ? `Les ${int(deaths.length)} morts les plus récentes sur ${int(total)}.`
            : `${plural(deaths.length, "mort")} placées.`}{" "}
          Point blanc : la station de départ. Chaque anneau est une zone, de même largeur sur la carte.
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par cause">
          {[[null, deaths.length] as const, ...causes].map(([by, n]) => (
            <button
              key={by ?? "all"}
              type="button"
              aria-pressed={cause === by}
              onClick={() => setCause(by)}
              className="rounded-md border px-2 py-1 text-xs aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-primary"
            >
              {by ? causeName(by) : "Toutes"} <span className="nums text-muted-foreground">{int(n)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
