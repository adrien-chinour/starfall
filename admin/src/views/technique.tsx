import { useMemo, useState } from "react";
import { BarList } from "@/components/bar-list";
import { Figures } from "@/components/figures";
import { Nothing, Panel } from "@/components/panel";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { int, pct, plural } from "@/lib/format";
import { total, type Report } from "@/lib/model";

/** Errors listed at most; the filter searches all of them. */
const MAX_ERRORS = 50;

export function Technique({ report: r }: { report: Report }) {
  const [query, setQuery] = useState("");
  const errors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? r.errors.filter((e) => e.msg.toLowerCase().includes(q)) : r.errors;
  }, [r.errors, query]);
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
            note: plural(r.errors.length, "message distinct", "messages distincts"),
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
        description="Exceptions remontées par les navigateurs des joueurs, les plus fréquentes d'abord."
        action={
          r.errors.length > 0 && (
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
        {r.errors.length === 0 ? (
          <Nothing title="Aucune erreur sur la période" />
        ) : errors.length === 0 ? (
          <Nothing title="Aucun message ne contient ce texte">Effacez le filtre pour tout revoir.</Nothing>
        ) : (
          <Table className="table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead>Message</TableHead>
                <TableHead className="w-20 text-right">Nombre</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {errors.slice(0, MAX_ERRORS).map((e) => (
                <TableRow key={e.msg}>
                  <TableCell className="font-mono text-xs leading-relaxed break-words whitespace-normal">
                    {e.msg}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge variant={e.count >= 10 ? "destructive" : "secondary"} className="nums">
                      {int(e.count)}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {errors.length > MAX_ERRORS && (
          <p className="mt-3 text-xs text-muted-foreground">
            {int(MAX_ERRORS)} premiers messages sur {int(errors.length)} : filtrez pour trouver les autres.
          </p>
        )}
      </Panel>
    </>
  );
}
