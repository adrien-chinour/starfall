import { BarList } from "@/components/bar-list";
import { Figures } from "@/components/figures";
import { Nothing, Panel } from "@/components/panel";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { int, pct } from "@/lib/format";
import { contractName, incidentName, itemName, oreName, shipName, siteName, type Insights } from "@/lib/insights";
import { total } from "@/lib/model";
import { ORES } from "../../../src/data/industry.ts";

const rate = (part: number, whole: number): string => (whole ? pct(part / whole) : "—");

/** A table of counts, one row per kind, the columns given. */
function Counts<T>({
  rows,
  name,
  columns,
  empty,
}: {
  rows: T[];
  name: (r: T) => string;
  columns: { head: string; value: (r: T) => string }[];
  empty: string;
}) {
  if (!rows.length) return <Nothing title={empty} />;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead />
          {columns.map((c) => (
            <TableHead key={c.head} className="text-right">
              {c.head}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={name(r)}>
            <TableCell>{name(r)}</TableCell>
            {columns.map((c) => (
              <TableCell key={c.head} className="text-right nums">
                {c.value(r)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function Content({ insights: i }: { insights: Insights }) {
  const c = i.content;
  const accepted = total(c.contracts, (x) => x.accepted);
  const done = total(c.contracts, (x) => x.done);
  const started = total(c.incidents, (x) => x.started);
  const ok = total(c.incidents, (x) => x.ok);
  return (
    <>
      <Figures
        items={[
          { label: "Contrats acceptés", value: int(accepted), note: `${rate(done, accepted)} remplis` },
          { label: "Incidents en vol", value: int(started), note: `${rate(ok, started)} réussis` },
          {
            label: "Journalières remplies",
            value: int(c.dailies.done),
            note: `${int(c.dailies.all)} journées complètes`,
          },
          {
            label: "Plus longue série",
            value: c.dailies.bestStreak ? `${int(c.dailies.bestStreak)} j` : "—",
            note: "journées complètes d'affilée",
          },
        ]}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Contrats" description="Tableau des stations : acceptés, remplis, abandonnés, par type.">
          <Counts
            rows={c.contracts}
            name={(x) => contractName(x.kind)}
            empty="Aucun contrat sur la période"
            columns={[
              { head: "Acceptés", value: (x) => int(x.accepted) },
              { head: "Remplis", value: (x) => int(x.done) },
              { head: "Abandonnés", value: (x) => int(x.abandoned) },
              { head: "Réussite", value: (x) => rate(x.done, x.accepted) },
            ]}
          />
        </Panel>
        <Panel title="Incidents en vol" description="Déclenchés et réussis, par type.">
          <Counts
            rows={c.incidents}
            name={(x) => incidentName(x.kind)}
            empty="Aucun incident sur la période"
            columns={[
              { head: "Déclenchés", value: (x) => int(x.started) },
              { head: "Réussis", value: (x) => int(x.ok) },
              { head: "Réussite", value: (x) => rate(x.ok, x.started) },
            ]}
          />
        </Panel>
        <Panel title="Consommables utilisés" description="En vol, par consommable.">
          <BarList
            unit="utilisations"
            rows={c.items.map((x) => ({ key: x.id, label: itemName(x.id), value: x.used }))}
            empty="Aucun consommable utilisé sur la période."
          />
        </Panel>
        <Panel title="Minerai extrait" description="Unités minées, par minerai.">
          <BarList
            unit="unités"
            rows={c.ores.map((x) => ({
              key: x.ore,
              label: oreName(x.ore),
              value: x.units,
              color: ORES.find((o) => o.kind === x.ore)?.color,
            }))}
            empty="Aucun minerai extrait sur la période."
          />
        </Panel>
        <Panel title="Sites cachés décodés" description="Par type de site.">
          <BarList
            unit="sites"
            rows={c.sites.map((x) => ({ key: x.kind, label: siteName(x.kind), value: x.done }))}
            empty="Aucun site décodé sur la période."
          />
        </Panel>
        <Panel title="Boss errants" description="Apparus et abattus.">
          <Counts
            rows={c.rovers}
            name={(x) => x.name}
            empty="Aucun boss errant sur la période"
            columns={[
              { head: "Apparus", value: (x) => int(x.spawns) },
              { head: "Abattus", value: (x) => int(x.kills) },
              { head: "Taux", value: (x) => rate(x.kills, x.spawns) },
            ]}
          />
        </Panel>
        <Panel title="Vaisseaux achetés" description="Au chantier naval de Lumen.">
          <BarList
            unit="achats"
            rows={c.ships.map((x) => ({ key: x.ship, label: shipName(x.ship), value: x.bought }))}
            empty="Aucun vaisseau acheté sur la période."
          />
        </Panel>
      </div>
    </>
  );
}
