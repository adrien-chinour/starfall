import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { Nothing, Panel } from "@/components/panel";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dec, int, mins, pct, secs } from "@/lib/format";
import { missionRows, type Report } from "@/lib/model";

const levelConfig = { players: { label: "Joueurs", color: "var(--chart-2)" } } satisfies ChartConfig;

export function Progression({ report: r }: { report: Report }) {
  const missions = missionRows(r);
  const top = Math.max(1, ...missions.map((m) => m.players));
  const levels = r.levels.map((l) => ({ ...l, label: String(l.level) }));
  return (
    <>
      <Panel
        title="Missions terminées"
        description="Dans l'ordre de la quête. Durée et morts : médianes des joueurs qui l'ont finie, du début de la mission à sa fin."
      >
        {missions.length === 0 ? (
          <Nothing>Aucune mission terminée sur la période.</Nothing>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mission</TableHead>
                <TableHead className="hidden md:table-cell">Zone</TableHead>
                <TableHead className="w-[30%]">Joueurs</TableHead>
                <TableHead className="text-right">Durée</TableHead>
                <TableHead className="text-right">Morts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {missions.map((m) => (
                <TableRow key={m.id}>
                  <TableCell className="max-w-[16rem] whitespace-normal">
                    <span className="figure mr-2 text-muted-foreground">{m.id}</span>
                    {m.name}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    <span className="flex items-center gap-2">
                      <span aria-hidden className="size-2 rounded-full" style={{ background: m.color }} />
                      {m.zone}
                    </span>
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <span className="figure w-8 text-right font-semibold">{int(m.players)}</span>
                      <span aria-hidden className="h-1.5 flex-1 rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full"
                          style={{ width: `${(m.players / top) * 100}%`, background: m.color }}
                        />
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-right nums">{mins(m.medianMinutes)}</TableCell>
                  <TableCell className="text-right nums">{dec(m.medianDeaths)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Panel>
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Niveau atteint" description="Joueurs par plus haut niveau vu sur la période.">
          {levels.length === 0 ? (
            <Nothing />
          ) : (
            <ChartContainer config={levelConfig} className="aspect-auto h-60 w-full">
              <BarChart data={levels} margin={{ top: 8, right: 4, left: 0, bottom: 0 }} accessibilityLayer>
                <CartesianGrid vertical={false} strokeDasharray="2 6" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={8} />
                <YAxis width={32} allowDecimals={false} tickLine={false} axisLine={false} />
                <ChartTooltip
                  cursor={{ fill: "var(--accent)", opacity: 0.6 }}
                  content={<ChartTooltipContent indicator="line" labelFormatter={(l) => `Niveau ${String(l)}`} />}
                />
                <Bar dataKey="players" fill="var(--color-players)" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ChartContainer>
          )}
        </Panel>
        <Panel title="Boss" description="Combats engagés, victoires et durée médiane d'une victoire.">
          {r.bosses.length === 0 ? (
            <Nothing>Aucun boss rencontré sur la période.</Nothing>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Boss</TableHead>
                  <TableHead className="text-right">Combats</TableHead>
                  <TableHead className="w-[34%]">Victoires</TableHead>
                  <TableHead className="text-right">Durée</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {r.bosses.map((b) => {
                  const rate = b.spawns ? b.kills / b.spawns : 0;
                  return (
                    <TableRow key={b.name}>
                      <TableCell className="max-w-[12rem] truncate font-medium">{b.name}</TableCell>
                      <TableCell className="text-right nums">{int(b.spawns)}</TableCell>
                      <TableCell>
                        <span className="flex items-center gap-3">
                          <Progress
                            value={Math.min(100, rate * 100)}
                            className="h-1.5 flex-1"
                            aria-label={`Victoires : ${pct(rate)}`}
                          />
                          <span className="w-16 text-right text-xs nums text-muted-foreground">
                            {int(b.kills)} ({pct(rate)})
                          </span>
                        </span>
                      </TableCell>
                      <TableCell className="text-right nums">{b.kills ? secs(b.medianSeconds) : "—"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
