import type { MarketData } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { changeColorClass, formatMoney, formatSignedPercent } from "@/lib/format";

const SPARK_WIDTH = 72;
const SPARK_HEIGHT = 24;

/** Tiny closing-price line; plain SVG keeps a dozen rows cheap to re-render. */
function Sparkline({ values, className }: { values: number[]; className?: string }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const points = values
    .map((value, i) => {
      const x = (i / (values.length - 1)) * SPARK_WIDTH;
      const y = SPARK_HEIGHT - 2 - ((value - min) / range) * (SPARK_HEIGHT - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg
      width={SPARK_WIDTH}
      height={SPARK_HEIGHT}
      viewBox={`0 0 ${SPARK_WIDTH} ${SPARK_HEIGHT}`}
      className={cn("shrink-0 overflow-visible", className)}
      aria-hidden="true"
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

export interface TickerRowProps {
  market: MarketData;
  selected: boolean;
  onSelect: () => void;
}

export function TickerRow({ market, selected, onSelect }: TickerRowProps) {
  const { symbol, resourceName, price, change, amount, autoSell, points } = market;
  // Skip the first point: it is the one about to scroll out of the window.
  const closes = points.slice(1).map((point) => point.close);

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-md px-3 py-2 text-left transition-colors",
        selected ? "bg-muted" : "hover:bg-muted/60",
      )}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-sm font-semibold">{symbol}</span>
          {autoSell != null && (
            <span className="rounded-sm bg-muted px-1 text-[10px] font-medium uppercase text-muted-foreground">
              Auto
            </span>
          )}
        </div>
        <div className="truncate text-xs text-muted-foreground tabular-nums">
          {resourceName} · {amount.toLocaleString()} held
        </div>
      </div>
      <Sparkline values={closes} className={changeColorClass(change)} />
      <div className="flex w-20 flex-col items-end">
        <span className="text-sm font-medium tabular-nums">{formatMoney(price)}</span>
        <span className={cn("text-xs tabular-nums", changeColorClass(change))}>
          {formatSignedPercent(change)}
        </span>
      </div>
    </button>
  );
}
