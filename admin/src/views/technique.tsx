import { useMemo, useState } from "react";
import { BarList } from "@/components/bar-list";
import { Figures } from "@/components/figures";
import { Nothing, Panel } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { dayLong, clock, int, pct, plural } from "@/lib/format";
import type { Insights } from "@/lib/insights";
import { total, type Report } from "@/lib/model";
import { VERSION } from "../../../src/data/version.ts";

type Group = Insights["errors"][number];

/** Errors listed at most; the filter searches all of them. */
const MAX_ERRORS = 50;

const when = (ms: number): string => `${dayLong(Math.floor(ms / 86_400_000))} ${clock(ms)}`;

/** One group of errors: the latest message, where it comes from, on which versions and screens. */
function ErrorRow({ g }: { g: Group }) {
  const old = g.versions.every((v) => v.version !== VERSION);
  return (
    <TableRow>
      <TableCell className="align-top whitespace-normal">
        <p className="font-mono text-xs leading-relaxed break-words">{g.example}</p>
        <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {g.versions.map((v) => (
            <Badge
              key={v.version}
              variant={v.version === VERSION ? "secondary" : "outline"}
              title={`${plural(v.count, "fois", "fois")} en ${v.version}`}
              className="nums"
            >
              {v.version}
            </Badge>
          ))}
          {old && <span className="text-warn">seulement sur d'anciennes versions</span>}
          {g.src && <span className="truncate font-mono">{g.src}</span>}
        </p>
      </TableCell>
      <TableCell className="align-top text-right text-xs whitespace-normal text-muted-foreground max-sm:hidden">
        <span className="block text-foreground nums">{plural(g.devices, "joueur")}</span>
        {g.sessions ? `${pct(g.touch / g.sessions)} tactile` : ""}
        <span className="block">vue {when(g.last)}</span>
      </TableCell>
      <TableCell className="align-top text-right">
        <Badge variant={g.count >= 10 ? "destructive" : "secondary"} className="nums">
          {int(g.count)}
        </Badge>
      </TableCell>
    </TableRow>
  );
}

export function Technique({ report: r, insights }: { report: Report; insights: Insights | null }) {
  const [query, setQuery] = useState("");
  const groups: Group[] = useMemo(
    () =>
      insights?.errors ??
      r.errors.map((e) => ({
        signature: e.msg,
        example: e.msg,
        src: "",
        count: e.count,
        sessions: 0,
        devices: 0,
        touch: 0,
        versions: [],
        first: 0,
        last: 0,
      })),
    [insights, r.errors],
  );
  const errors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? groups.filter((e) => e.example.toLowerCase().includes(q) || e.src.toLowerCase().includes(q)) : groups;
  }, [groups, query]);
  const count = total(r.errors, (e) => e.count);
  const p = r.perf;
  return (
    <>
      <Figures
        items={[
          { label: "Images par seconde", value: p.samples ? int(p.medianFps) : "—", note: "médiane des mesures" },
          {
            label: "Sous 40 images/s",
            value: p.samples ? pct(p.slowShare) : "—",
            note: `sur ${plural(p.samples, "mesure")}`,
          },
          { label: "Baisses de résolution", value: int(p.qualityDown), note: "décidées par le jeu, trop lent" },
          {
            label: "Erreurs",
            value: int(count),
            note: plural(groups.length, "erreur distincte", "erreurs distinctes"),
          },
        ]}
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Appareils" description="Ce qui pilote le vaisseau, par session.">
          <BarList
            unit="sessions"
            rows={[
              { key: "touch", label: "Tactile", value: r.inputs.touch },
              { key: "mouse", label: "Souris et clavier", value: r.inputs.mouse },
              { key: "gamepad", label: "Manette", value: r.inputs.gamepad },
            ].sort((a, b) => b.value - a.value)}
            empty="Aucune session sur la période."
          />
        </Panel>
        <Panel title="Versions du jeu" description="Sessions par version du jeu.">
          <BarList
            unit="sessions"
            rows={r.versions.map((v) => ({ key: v.version, label: v.version, value: v.sessions }))}
            empty="Aucune session sur la période."
          />
        </Panel>
      </div>
      <Panel
        title="Erreurs du jeu"
        description="Exceptions remontées par les navigateurs des joueurs, les plus fréquentes d'abord. Les messages qui ne diffèrent que par un nombre ou un nom de fichier sont réunis ; le dernier reçu est montré."
        action={
          groups.length > 0 && (
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer les messages"
              aria-label="Filtrer les messages d'erreur"
              className="h-8 w-44 sm:w-60"
            />
          )
        }
      >
        {groups.length === 0 ? (
          <Nothing title="Aucune erreur sur la période" />
        ) : errors.length === 0 ? (
          <Nothing title="Aucun message ne contient ce texte">Effacez le filtre pour tout revoir.</Nothing>
        ) : (
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead>Message, versions et fichier</TableHead>
                <TableHead className="w-36 text-right max-sm:hidden">Qui, quand</TableHead>
                <TableHead className="w-20 text-right">Nombre</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {errors.slice(0, MAX_ERRORS).map((g) => (
                <ErrorRow key={g.signature} g={g} />
              ))}
            </TableBody>
          </Table>
        )}
        {errors.length > MAX_ERRORS && (
          <p className="mt-3 text-xs text-muted-foreground">
            {int(MAX_ERRORS)} premières erreurs sur {int(errors.length)} : filtrez pour trouver les autres.
          </p>
        )}
      </Panel>
    </>
  );
}
