import type { MarketData } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { formatMoney, formatPercent } from "@/lib/format";

/** The meter spans 0 to this multiple of the sweet spot. */
const METER_MAX = 2;

const describe = (saturation: number) => {
  if (saturation < -0.05) return { label: "Short supply", tone: "text-(--healthy-foreground)" };
  if (saturation < 0.5) return { label: "Healthy", tone: "text-(--healthy-foreground)" };
  if (saturation < 1) return { label: "Busy", tone: "text-(--warning-foreground)" };
  return { label: "Flooded", tone: "text-(--error-foreground)" };
};

/**
 * How hard the market is being pushed. 100% means the overhang matches steady selling at the
 * sweet-spot rate; past that, selling faster earns less money in total.
 */
export function SaturationMeter({ market, className }: { market: MarketData; className?: string }) {
  const { saturation, demand, basePrice, spread } = market;
  const { label, tone } = describe(saturation);
  const fill = Math.min(Math.max(saturation, 0), METER_MAX) / METER_MAX;
  const ceiling = (basePrice * demand) / Math.E;

  return (
    <div className={cn("flex flex-col gap-3 rounded-md border border-border bg-card p-3 shadow-md", className)}>
      <div className="flex items-baseline justify-between">
        <span className="text-sm font-medium">Market pressure</span>
        <span className={cn("text-sm font-medium tabular-nums", tone)}>
          {label} · {formatPercent(Math.max(saturation, 0))}
        </span>
      </div>
      <div className="relative h-2 rounded-full bg-muted">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-foreground/70 transition-[width] duration-300"
          style={{ width: `${fill * 100}%` }}
        />
        {/* Sweet spot marker */}
        <div className="absolute -top-1 h-4 w-0.5 bg-foreground" style={{ left: `${(1 / METER_MAX) * 100}%` }} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-xs">
        <div className="flex flex-col">
          <span className="text-muted-foreground">Sweet spot</span>
          <span className="font-medium tabular-nums">{demand.toLocaleString()} /s</span>
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground">Max income</span>
          <span className="font-medium tabular-nums">{formatMoney(ceiling)}/s</span>
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground">Spread</span>
          <span className="font-medium tabular-nums">{formatPercent(spread)}</span>
        </div>
      </div>
    </div>
  );
}
