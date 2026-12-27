import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { pct } from "@/lib/format";

export interface FigureItem {
  label: string;
  value: string;
  note?: string;
  /** A word, not a number: set smaller so a zone's name fits. */
  word?: boolean;
  /** Change from the period before, as a share; null or absent when there is nothing to compare with. */
  change?: number | null;
}

/** Up or down from the period before: the arrow and the word carry it, the colour only repeats it. */
function Change({ share }: { share: number }) {
  const flat = Math.abs(share) < 0.005;
  const up = share > 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs nums ${flat ? "text-muted-foreground" : up ? "text-ok" : "text-warn"}`}
      title="Par rapport à la période précédente, de même durée"
    >
      {!flat && <Icon aria-hidden className="size-3.5" />}
      {flat ? "stable" : `${up ? "+" : "−"}${pct(Math.abs(share))}`}
      <span className="sr-only"> par rapport à la période précédente</span>
    </span>
  );
}

/** The period in a few numbers, side by side in one strip, ruled between them. */
export function Figures({ items }: { items: FigureItem[] }) {
  return (
    <Card className="overflow-hidden p-0">
      <dl className="-mr-px -mb-px grid grid-cols-2 md:grid-cols-3 xl:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">
        {items.map((i) => (
          <div key={i.label} className="flex flex-col border-r border-b px-5 py-4 max-md:odd:last:col-span-2">
            <dt className="text-sm text-muted-foreground">{i.label}</dt>
            <dd
              className={`figure mt-1 leading-none font-semibold text-foreground ${i.word ? "pt-1.5 text-xl" : "text-3xl"}`}
            >
              {i.value}
            </dd>
            {(i.note || (i.change !== undefined && i.change !== null)) && (
              <dd className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {i.change !== undefined && i.change !== null && <Change share={i.change} />}
                {i.note && <span>{i.note}</span>}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Card>
  );
}
