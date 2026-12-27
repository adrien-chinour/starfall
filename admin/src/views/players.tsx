import { Figures } from "@/components/figures";
import { Nothing, Panel } from "@/components/panel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dayLong, int, pct, plural } from "@/lib/format";
import { funnel, retention, worstStep, type Insights, type Step } from "@/lib/insights";
import { ZONES } from "../../../src/data/zones.ts";

const share = (x: { players: number; back: number } | null): string => (x && x.players ? pct(x.back / x.players) : "—");

function Funnel({ steps }: { steps: Step[] }) {
  const worst = worstStep(steps);
  return (
    <ol className="flex flex-col gap-2.5">
      {steps.map((s) => (
        <li key={s.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
          <span className="truncate text-sm" title={s.label}>
            {s.label}
          </span>
          <span className="text-sm nums">
            <span className="figure text-base font-semibold">{int(s.players)}</span>
            <span className="ml-2 inline-block w-10 text-right text-xs text-muted-foreground">{pct(s.share)}</span>
            <span
              className={`ml-2 inline-block w-12 text-right text-xs ${s === worst ? "font-semibold text-warn" : "text-muted-foreground"}`}
              title={s.lost ? `${plural(s.lost, "joueur")} de moins qu'à l'étape précédente` : undefined}
            >
              {s.lost ? `−${int(s.lost)}` : ""}
            </span>
          </span>
          <span aria-hidden className="col-span-2 h-1.5 rounded-full bg-muted">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${Math.max(s.players ? 1.5 : 0, s.share * 100)}%`,
                background: s.chapter ? ZONES[s.chapter - 1]?.color : "var(--chart-1)",
              }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Players({ insights: i, days }: { insights: Insights; days: number }) {
  const steps = funnel(i.funnel);
  const worst = worstStep(steps);
  const ret = retention(i.cohorts);
  const cohorts = [...i.cohorts].reverse();
  return (
    <>
      <Figures
        items={[
          { label: "Nouveaux joueurs", value: int(i.funnel.players), note: "premier passage sur la période" },
          {
            label: "Revenus le lendemain",
            value: share(ret.d1),
            note: ret.d1 ? `${int(ret.d1.back)} sur ${int(ret.d1.players)}` : "pas encore de lendemain",
          },
          {
            label: "Revenus au 7e jour",
            value: share(ret.d7),
            note: ret.d7 ? `${int(ret.d7.back)} sur ${int(ret.d7.players)}` : "aucun 7e jour encore",
          },
          {
            label: "Plus grosse perte",
            word: !!worst,
            value: worst ? worst.label.replace(/^[\d.]+ · /, "") : "—",
            note: worst ? `${plural(worst.lost, "joueur")} ne vont pas plus loin` : undefined,
          },
        ]}
      />
      <div className="grid gap-4 xl:grid-cols-5">
        <Panel
          className="xl:col-span-3"
          title="Jusqu'où vont les nouveaux joueurs"
          description="Les joueurs arrivés sur la période, suivis jusqu'à aujourd'hui : combien ont terminé chaque mission, dans l'ordre de la quête. En orange, l'étape qui en perd le plus."
        >
          {i.funnel.players ? (
            <Funnel steps={steps} />
          ) : (
            <Nothing title="Aucun nouveau joueur sur la période">Choisissez une période plus longue.</Nothing>
          )}
        </Panel>
        <Panel
          className="xl:col-span-2"
          title="Retour des joueurs"
          description="Par jour d'arrivée (UTC) : joueurs revenus le lendemain, et le septième jour après."
        >
          {cohorts.length ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Arrivés le</TableHead>
                  <TableHead className="text-right">Joueurs</TableHead>
                  <TableHead className="text-right">Lendemain</TableHead>
                  <TableHead className="text-right">7e jour</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cohorts.slice(0, days > 31 ? 60 : 31).map((c) => (
                  <TableRow key={c.day}>
                    <TableCell>{dayLong(c.day)}</TableCell>
                    <TableCell className="text-right nums">{int(c.players)}</TableCell>
                    <TableCell className="text-right nums">{c.d1 === null ? "—" : pct(c.d1 / c.players)}</TableCell>
                    <TableCell className="text-right nums">{c.d7 === null ? "—" : pct(c.d7 / c.players)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <Nothing title="Aucun nouveau joueur sur la période" />
          )}
          <p className="mt-3 text-xs text-muted-foreground">« — » : ce jour-là n'est pas encore arrivé.</p>
        </Panel>
      </div>
    </>
  );
}
