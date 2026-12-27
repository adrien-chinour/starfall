import { ActivityChart } from "@/components/activity-chart";
import { Figures } from "@/components/figures";
import { QuestRoute } from "@/components/quest-route";
import { WatchList } from "@/components/watch-list";
import { dec, flight, int, mins } from "@/lib/format";
import { change } from "@/lib/insights";
import { dailySeries, questRoute, watchList, type AdminReport, type Report, type View } from "@/lib/model";

export function Overview({ data, report: r, go }: { data: AdminReport; report: Report; go: (v: View) => void }) {
  const perPlayer = r.devices ? r.sessions / r.devices : 0;
  const p = data.previous;
  const live = data.insights?.live;
  return (
    <>
      <Figures
        items={[
          ...(live === undefined
            ? []
            : [
                {
                  label: "En vol maintenant",
                  value: int(live),
                  note: "joueurs vus ces 3 dernières minutes",
                },
              ]),
          {
            label: "Joueurs",
            value: int(r.devices),
            note: "appareils distincts",
            change: change(r.devices, p?.devices),
          },
          {
            label: "Sessions",
            value: int(r.sessions),
            note: r.devices ? `${dec(perPlayer)} par joueur` : undefined,
            change: change(r.sessions, p?.sessions),
          },
          {
            label: "Temps de vol",
            change: change(r.playMinutes, p?.playMinutes),
            value: flight(r.playMinutes),
            note: r.devices ? `${flight(r.playMinutes / r.devices)} par joueur` : undefined,
          },
          {
            label: "Session médiane",
            value: mins(r.medianSessionMinutes),
            change: change(r.medianSessionMinutes, p?.medianSessionMinutes),
          },
          {
            label: "Sauvegardes en ligne",
            value: int(data.saves.saves),
            note: `${int(data.saves.active)} écrites sur la période`,
          },
        ]}
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <ActivityChart className="xl:col-span-2" points={dailySeries(r.daily, data.days, data.now)} />
        <WatchList items={watchList(r)} go={go} />
      </div>
      <QuestRoute legs={questRoute(r)} onTable={() => go("progression")} />
    </>
  );
}
