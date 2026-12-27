import { BarList } from "@/components/bar-list";
import { DeathMap } from "@/components/death-map";
import { Figures } from "@/components/figures";
import { Panel } from "@/components/panel";
import { dec, int } from "@/lib/format";
import type { Insights } from "@/lib/insights";
import { causeName, total, zoneColor, type Report } from "@/lib/model";

export function Combat({ report: r, insights }: { report: Report; insights: Insights | null }) {
  const deaths = total(r.deathsByZone, (d) => d.deaths);
  const hours = r.playMinutes / 60;
  const worst = r.deathsByZone[0];
  const cause = r.deathsByCause[0];
  return (
    <>
      <Figures
        items={[
          { label: "Morts", value: int(deaths), note: "vaisseaux détruits" },
          { label: "Par heure de vol", value: hours >= 1 ? dec(deaths / hours) : "—" },
          {
            label: "Zone la plus meurtrière",
            word: !!worst,
            value: worst ? worst.zone : "—",
            note: worst ? `${int(worst.deaths)} morts` : undefined,
          },
          {
            label: "Premier tueur",
            word: !!cause,
            value: cause ? causeName(cause.by) : "—",
            note: cause ? `${int(cause.deaths)} morts` : undefined,
          },
        ]}
      />
      {insights && (
        <Panel title="Carte des morts" description="Où les vaisseaux ont été détruits dans le système.">
          <DeathMap deaths={insights.deaths} total={deaths} />
        </Panel>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Morts par zone" description="Où le vaisseau a été détruit.">
          <BarList
            unit="morts"
            rows={r.deathsByZone.map((d) => ({
              key: d.zone,
              label: d.zone,
              value: d.deaths,
              color: zoneColor(d.zone),
            }))}
            empty="Aucune mort sur la période."
          />
        </Panel>
        <Panel title="Morts par cause" description="L'ennemi qui a porté le dernier coup.">
          <BarList
            unit="morts"
            max={12}
            rows={r.deathsByCause.map((d) => ({ key: String(d.by), label: causeName(d.by), value: d.deaths }))}
            empty="Aucune mort sur la période."
          />
        </Panel>
      </div>
    </>
  );
}
