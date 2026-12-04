import type { MarketData } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { Area, AreaChart, CartesianGrid, Line, XAxis, YAxis, matchByDataKey } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { SAMPLE_INTERVAL_MS } from "@/context/game";
import { changeColorClass, formatMoney, formatSignedPercent } from "@/lib/format";

export interface PriceChartCardProps extends React.HTMLAttributes<HTMLDivElement> {
  market: MarketData;
}

/** Live mid price with the fair price as a dashed reference, over the sample window. */
export function PriceChartCard({ market, className, ...props }: PriceChartCardProps) {
  const { symbol, resourceName, price, change, points } = market;
  const rising = change >= 0;

  const config = {
    close: {
      label: "Price",
      color: rising ? "var(--healthy-foreground)" : "var(--error-foreground)",
    },
    fair: {
      label: "Fair value",
      color: "var(--muted-foreground)",
    },
  } satisfies ChartConfig;

  // Set domainMin to the 2nd point to hide the disappearing 1st point whenever the chart is updated.
  const domainMin = points[1]?.timestamp ?? 0;
  const domainMax = points[points.length - 1]?.timestamp ?? 0;
  const tickFormatter = (timestamp: number) => {
    const seconds = Math.round((domainMax - timestamp) / 1000);
    return seconds === 0 ? "Now" : `T-${seconds}s`;
  };

  return (
    <div className={cn("flex flex-col gap-3 rounded-md border border-border bg-card p-3 shadow-md", className)} {...props}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-lg font-semibold">{symbol}</span>
            <span className="text-sm text-muted-foreground">{resourceName}</span>
          </div>
        </div>
        <div className="flex flex-col items-end">
          <span className="text-2xl font-semibold tabular-nums">{formatMoney(price)}</span>
          <span className={cn("text-sm tabular-nums", changeColorClass(change))}>
            {formatSignedPercent(change)} <span className="text-muted-foreground">30s</span>
          </span>
        </div>
      </div>
      <ChartContainer config={config} className="aspect-auto h-56 w-full">
        <AreaChart data={points} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id={`price-fill-${symbol}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-close)" stopOpacity={0.25} />
              <stop offset="100%" stopColor="var(--color-close)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeOpacity={0.5} />
          <YAxis
            type="number"
            width="auto"
            domain={["auto", "auto"]}
            tickFormatter={(value: number) => formatMoney(value)}
            tickLine={false}
            axisLine={false}
          />
          <XAxis
            dataKey="timestamp"
            type="number"
            domain={[domainMin, domainMax]}
            allowDataOverflow={true}
            tickFormatter={tickFormatter}
            tickLine={false}
            niceTicks="adaptive"
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                className="w-44"
                labelFormatter={(_, payload) => tickFormatter(Number(payload?.[0]?.payload?.timestamp ?? domainMax))}
                formatter={(value, name) => (
                  <div className="flex w-full justify-between gap-2">
                    <span className="text-muted-foreground">{config[name as keyof typeof config]?.label ?? name}</span>
                    <span className="font-medium tabular-nums">{formatMoney(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          <Line
            dataKey="fair"
            stroke="var(--color-fair)"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            dot={false}
            type="monotone"
            animationDuration={SAMPLE_INTERVAL_MS}
            animationMatchBy={matchByDataKey("timestamp")}
            animationEasing="linear"
          />
          <Area
            dataKey="close"
            stroke="var(--color-close)"
            strokeWidth={2}
            fill={`url(#price-fill-${symbol})`}
            type="monotone"
            animationDuration={SAMPLE_INTERVAL_MS}
            animationMatchBy={matchByDataKey("timestamp")}
            animationEasing="linear"
          />
        </AreaChart>
      </ChartContainer>
      <div className="flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: config.close.color }} /> Price
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: config.fair.color }} /> Fair value
        </span>
      </div>
    </div>
  );
}
