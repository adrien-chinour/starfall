import { Card } from "@/components/ui/card";

export interface FigureItem {
  label: string;
  value: string;
  note?: string;
  /** A word, not a number: set smaller so a zone's name fits. */
  word?: boolean;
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
            {i.note && <dd className="mt-1.5 text-xs text-muted-foreground">{i.note}</dd>}
          </div>
        ))}
      </dl>
    </Card>
  );
}
