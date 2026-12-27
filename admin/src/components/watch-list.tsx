import { CircleCheck, Info, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Level, View, Watch } from "@/lib/model";
import { Panel } from "./panel.tsx";

/** Status: an icon and a word with the colour, never the colour alone. */
const LOOK: Record<Level, { icon: LucideIcon; tone: string; word: string }> = {
  critical: { icon: OctagonAlert, tone: "text-destructive", word: "Urgent" },
  warning: { icon: TriangleAlert, tone: "text-warn", word: "À regarder" },
  info: { icon: Info, tone: "text-primary", word: "Pour info" },
};

export function WatchList({ items, go, className }: { items: Watch[]; go: (v: View) => void; className?: string }) {
  return (
    <Panel className={className} title="À surveiller" description="Ce qui mérite un coup d'œil sur la période.">
      {items.length === 0 ? (
        <p className="flex items-center gap-2 text-sm">
          <CircleCheck className="size-4 text-ok" aria-hidden />
          Rien à signaler sur la période.
        </p>
      ) : (
        <ul className="flex flex-col divide-y">
          {items.map((w) => {
            const look = LOOK[w.level];
            const Icon = look.icon;
            return (
              <li key={w.title} className="flex gap-3 py-3 first:pt-0 last:pb-0">
                <Icon className={`mt-0.5 size-4 shrink-0 ${look.tone}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    <span className="sr-only">{look.word} : </span>
                    {w.title}
                  </p>
                  <p className="mt-0.5 text-xs break-words text-muted-foreground">{w.detail}</p>
                </div>
                <Button variant="ghost" size="xs" className="shrink-0" onClick={() => go(w.view)}>
                  Voir
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
