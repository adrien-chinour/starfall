import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { int, plural } from "@/lib/format";
import { peak, type DayPoint } from "@/lib/model";
import { PICKED } from "@/lib/ui";
import { Nothing, Panel } from "./panel.tsx";

type Metric = "devices" | "sessions";

const config = {
  devices: { label: "Joueurs", color: "var(--chart-1)" },
  sessions: { label: "Sessions", color: "var(--chart-1)" },
} satisfies ChartConfig;

/**
 * Players (or sessions) per UTC day, every day of the period. Up to a month, one bar a day; past it, an area, where
 * bars would be too thin to point at.
 */
export function ActivityChart({ points, className }: { points: DayPoint[]; className?: string }) {
  const [metric, setMetric] = useState<Metric>("devices");
  const best = peak(points, metric);
  const noun = metric === "devices" ? "joueur" : "session";
  const bars = points.length <= 31;
  const common = {
    data: points,
    margin: { top: 8, right: 4, left: 0, bottom: 0 },
    accessibilityLayer: true,
  };
  const axes = (
    <>
      <CartesianGrid vertical={false} strokeDasharray="2 6" />
      <XAxis
        dataKey="label"
        tickLine={false}
        axisLine={false}
        tickMargin={8}
        minTickGap={18}
        interval="preserveStartEnd"
      />
      <YAxis width={36} allowDecimals={false} tickLine={false} axisLine={false} tickMargin={4} />
      <ChartTooltip
        cursor={bars ? { fill: "var(--accent)", opacity: 0.6 } : { stroke: "var(--muted-foreground)", strokeWidth: 1 }}
        content={
          <ChartTooltipContent
            indicator="line"
            labelFormatter={(_, payload) => (payload?.[0]?.payload as DayPoint | undefined)?.date ?? ""}
          />
        }
      />
    </>
  );
  return (
    <Panel
      className={className}
      title={metric === "devices" ? "Joueurs par jour" : "Sessions par jour"}
      description={best ? `Pic : ${plural(best[metric], noun)}, le ${best.date}` : "Aucune session sur la période."}
      action={
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          spacing={0}
          value={metric}
          onValueChange={(v) => v && setMetric(v as Metric)}
          aria-label="Mesure"
        >
          <ToggleGroupItem value="devices" className={PICKED}>
            Joueurs
          </ToggleGroupItem>
          <ToggleGroupItem value="sessions" className={PICKED}>
            Sessions
          </ToggleGroupItem>
        </ToggleGroup>
      }
    >
      {best ? (
        <ChartContainer config={config} className="aspect-auto h-64 w-full">
          {bars ? (
            <BarChart {...common} barCategoryGap={points.length > 14 ? 2 : "18%"}>
              {axes}
              <Bar dataKey={metric} fill={`var(--color-${metric})`} radius={[4, 4, 0, 0]} maxBarSize={48} />
            </BarChart>
          ) : (
            <AreaChart {...common}>
              <defs>
                <linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={`var(--color-${metric})`} stopOpacity={0.32} />
                  <stop offset="100%" stopColor={`var(--color-${metric})`} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              {axes}
              <Area
                dataKey={metric}
                type="linear"
                stroke={`var(--color-${metric})`}
                strokeWidth={2}
                fill="url(#activity-fill)"
                activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
              />
            </AreaChart>
          )}
        </ChartContainer>
      ) : (
        <Nothing title="Personne n'a joué sur la période">Les jours s'afficheront dès la première session.</Nothing>
      )}
      {best && (
        <>
          <p className="mt-2 text-xs text-muted-foreground">
            Jours UTC. Le premier n'est compté qu'à partir de l'heure où commence la période.
          </p>
          <p className="sr-only">{points.map((p) => `${p.date} : ${int(p[metric])}`).join(", ")}</p>
        </>
      )}
    </Panel>
  );
}
