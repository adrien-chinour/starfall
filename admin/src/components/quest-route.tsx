import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { dec, int, mins, plural } from "@/lib/format";
import type { Leg } from "@/lib/model";
import { Nothing, Panel } from "./panel.tsx";

/**
 * The quest as the player travels it: the five zones in a row, wide as their number of missions, one column per
 * mission (players who finished it in the period), the zone's colour as on the game's map, its deaths underneath.
 */
export function QuestRoute({ legs, onTable }: { legs: Leg[]; onTable?: () => void }) {
  const top = Math.max(0, ...legs.flatMap((l) => l.missions.map((m) => m.players)));
  return (
    <Panel
      title="Parcours de la quête"
      description={
        <>
          Joueurs ayant terminé chaque mission sur la période, de la Ceinture d'Origine à l'Abysse.
          {onTable && (
            <>
              {" "}
              <button type="button" onClick={onTable} className="text-primary underline-offset-4 hover:underline">
                Voir le tableau des missions
              </button>
            </>
          )}
        </>
      }
    >
      {top === 0 ? (
        <Nothing title="Aucune mission terminée sur la période" />
      ) : (
        <div>
          <ol className="grid gap-5 md:flex md:gap-4">
            {legs.map((leg) => (
              <li key={leg.chapter} className="flex min-w-0 flex-col" style={{ flex: `${leg.missions.length} 1 0` }}>
                <div className="flex h-16 items-end gap-[3px] md:h-40">
                  {leg.missions.map((m) => (
                    <Tooltip key={m.id}>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          className="group flex h-full min-w-0 flex-1 items-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          aria-label={`Mission ${m.id}, ${m.name} : ${plural(m.players, "joueur")}`}
                        >
                          <span
                            className="block w-full rounded-t-[4px] transition-opacity group-hover:opacity-80"
                            style={{
                              height: m.players ? `${Math.max(3, (m.players / top) * 100)}%` : "2px",
                              background: m.players ? leg.color : "var(--border)",
                            }}
                          />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-64">
                        <p className="font-semibold">
                          {m.id} · {m.name}
                        </p>
                        {m.players ? (
                          <p>
                            {plural(m.players, "joueur")}, {mins(m.medianMinutes)} et{" "}
                            {m.medianDeaths
                              ? `${dec(m.medianDeaths)} mort${m.medianDeaths >= 2 ? "s" : ""}`
                              : "aucune mort"}{" "}
                            en médiane
                          </p>
                        ) : (
                          <p>Terminée par personne sur la période</p>
                        )}
                      </TooltipContent>
                    </Tooltip>
                  ))}
                </div>
                <div className="mt-3 border-t-2 pt-2.5" style={{ borderColor: leg.color }}>
                  <p className="font-heading text-base leading-tight font-semibold">{leg.zone}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    Chapitre {leg.chapter}, {leg.title}
                  </p>
                  <dl className="mt-2 flex gap-4 text-xs text-muted-foreground">
                    <div>
                      <dt className="sr-only">Joueurs</dt>
                      <dd>
                        <span className="figure text-sm font-semibold text-foreground">{int(leg.players)}</span>{" "}
                        {leg.players >= 2 ? "joueurs" : "joueur"}
                      </dd>
                    </div>
                    <div>
                      <dt className="sr-only">Morts dans la zone</dt>
                      <dd>
                        <span className="figure text-sm font-semibold text-foreground">{int(leg.deaths)}</span>{" "}
                        {leg.deaths >= 2 ? "morts" : "mort"}
                      </dd>
                    </div>
                  </dl>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </Panel>
  );
}
