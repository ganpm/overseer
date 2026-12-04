import { Area, AreaChart, CartesianGrid, XAxis, YAxis, matchByDataKey } from "recharts";
import type { FinanceChartData } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { useFinanceChartData, useMarketData } from "@/hooks/game";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { SAMPLE_INTERVAL_MS } from "@/context/game";
import { SectionHeading } from "@/components/section-heading";
import { BalanceTicker } from "@/components/balance-ticker";
import type { OverviewLayout } from "@/components/split-layout";
import {
  changeColorClass,
  formatCompactMoney,
  formatMoney,
  formatMoneyRate,
  formatPercent,
} from "@/lib/format";

const SECONDS_PER_YEAR = 31_536_000;
const INTERVAL_SECONDS = SAMPLE_INTERVAL_MS / 1000;

/** Fixed categorical order; top resources take slots 1-4, everything else folds into "Other". */
const SERIES_COLORS = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];
const OTHER_KEY = "Other";
const OTHER_COLOR = "var(--series-other)";

const card = "flex flex-col gap-2 rounded-md border border-border bg-card p-3 shadow-md";

function useTimeAxis(points: { timestamp: number }[]) {
  const domainMin = points[1]?.timestamp ?? 0;
  const domainMax = points[points.length - 1]?.timestamp ?? 0;
  const tickFormatter = (timestamp: number) => {
    const seconds = Math.round((domainMax - timestamp) / 1000);
    return seconds === 0 ? "Now" : `T-${seconds}s`;
  };
  return { domain: [domainMin, domainMax] as [number, number], tickFormatter };
}

function KpiTile({ label, children, sub, className }: {
  label: string;
  children: React.ReactNode;
  sub?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(card, "gap-1", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold tabular-nums">{children}</span>
      {sub && <span className="text-xs text-muted-foreground">{sub}</span>}
    </div>
  );
}

function BalanceChart({ finance }: { finance: FinanceChartData }) {
  const { points } = finance;
  const { domain, tickFormatter } = useTimeAxis(points);
  const config = { balance: { label: "Balance", color: "var(--series-1)" } } satisfies ChartConfig;

  return (
    <div className={card}>
      <span className="text-sm font-medium">Balance</span>
      <ChartContainer config={config} className="aspect-auto h-48 w-full">
        <AreaChart data={points} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="balance-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--color-balance)" stopOpacity={0.3} />
              <stop offset="100%" stopColor="var(--color-balance)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} strokeOpacity={0.5} />
          <YAxis width="auto" domain={["auto", "auto"]} tickFormatter={formatCompactMoney} tickLine={false} axisLine={false} />
          <XAxis dataKey="timestamp" type="number" domain={domain} allowDataOverflow tickFormatter={tickFormatter} tickLine={false} niceTicks="adaptive" />
          <ChartTooltip
            content={
              <ChartTooltipContent
                hideLabel
                className="w-40"
                formatter={(value) => (
                  <div className="flex w-full justify-between gap-2">
                    <span className="text-muted-foreground">Balance</span>
                    <span className="font-medium tabular-nums">{formatMoney(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          <Area
            dataKey="balance"
            type="monotone"
            stroke="var(--color-balance)"
            strokeWidth={2}
            fill="url(#balance-fill)"
            animationDuration={SAMPLE_INTERVAL_MS}
            animationMatchBy={matchByDataKey("timestamp")}
            animationEasing="linear"
          />
        </AreaChart>
      </ChartContainer>
    </div>
  );
}

function RevenueByResourceChart({ finance, series }: { finance: FinanceChartData; series: string[] }) {
  const { points } = finance;
  const { domain, tickFormatter } = useTimeAxis(points);
  // Only show "Other" when something outside the top series actually sold.
  const hasOther = points.some((point) =>
    Object.entries(point.revenueByResource).some(([name, amount]) => amount > 0 && !series.includes(name)));
  const keys = hasOther ? [...series, OTHER_KEY] : series;
  const colorOf = (key: string, i: number) => (key === OTHER_KEY ? OTHER_COLOR : SERIES_COLORS[i]);

  // Recharts data keys can't contain spaces safely in CSS vars, so index the series.
  const config = Object.fromEntries(
    keys.map((key, i) => [`s${i}`, { label: key, color: colorOf(key, i) }]),
  ) satisfies ChartConfig;

  const data = points.map((point) => {
    const row: Record<string, number> = { timestamp: point.timestamp };
    let other = 0;
    for (const [name, amount] of Object.entries(point.revenueByResource)) {
      const i = series.indexOf(name);
      if (i >= 0) row[`s${i}`] = amount / INTERVAL_SECONDS;
      else other += amount / INTERVAL_SECONDS;
    }
    series.forEach((_, i) => { row[`s${i}`] ??= 0; });
    if (hasOther) row[`s${series.length}`] = other;
    return row;
  });

  return (
    <div className={card}>
      <span className="text-sm font-medium">Revenue by resource</span>
      {/* Legend is always present for 2+ series. */}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {keys.map((key, i) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: colorOf(key, i) }} />
            {key}
          </span>
        ))}
      </div>
      <ChartContainer config={config} className="aspect-auto h-48 w-full">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.5} />
          <YAxis width="auto" tickFormatter={formatMoneyRate} tickLine={false} axisLine={false} />
          <XAxis dataKey="timestamp" type="number" domain={domain} allowDataOverflow tickFormatter={tickFormatter} tickLine={false} niceTicks="adaptive" />
          <ChartTooltip
            content={
              <ChartTooltipContent
                className="w-48"
                labelFormatter={(_, payload) => tickFormatter(Number(payload?.[0]?.payload?.timestamp ?? 0))}
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <span className="size-2 rounded-sm" style={{ background: config[name as string]?.color }} />
                      {config[name as string]?.label}
                    </span>
                    <span className="font-medium tabular-nums">{formatMoneyRate(Number(value))}</span>
                  </div>
                )}
              />
            }
          />
          {keys.map((key, i) => (
            <Area
              key={key}
              dataKey={`s${i}`}
              stackId="revenue"
              type="stepAfter"
              fill={colorOf(key, i)}
              fillOpacity={0.85}
              // Surface-colored stroke gives the 2px gap between stacked segments.
              stroke="var(--card)"
              strokeWidth={2}
              animationDuration={SAMPLE_INTERVAL_MS}
              animationMatchBy={matchByDataKey("timestamp")}
              animationEasing="linear"
            />
          ))}
        </AreaChart>
      </ChartContainer>
    </div>
  );
}

function TopMarketsTable({ finance, total }: { finance: FinanceChartData; total: number }) {
  const markets = useMarketData();
  const rows = Object.entries(finance.revenueByResource)
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className={card}>
      <span className="text-sm font-medium">Top markets · last 30s</span>
      {rows.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          No sales yet. Sell something on the Market tab or turn on auto-sell.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="py-1 text-left font-normal">Resource</th>
              <th className="py-1 text-right font-normal">Revenue</th>
              <th className="py-1 text-right font-normal">Share</th>
              <th className="py-1 text-right font-normal">Price</th>
              <th className="py-1 text-right font-normal">30s</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([name, amount]) => {
              const market = markets.find((m) => m.resourceName === name);
              return (
                <tr key={name} className="border-b border-border last:border-0">
                  <td className="py-1.5">
                    <span className="font-mono text-xs font-semibold">{market?.symbol}</span>{" "}
                    <span className="text-muted-foreground">{name}</span>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{formatMoney(amount)}</td>
                  <td className="py-1.5 text-right tabular-nums">{formatPercent(total > 0 ? amount / total : 0)}</td>
                  <td className="py-1.5 text-right tabular-nums">{market ? formatMoney(market.price) : "—"}</td>
                  <td className={cn("py-1.5 text-right tabular-nums", changeColorClass(market?.change ?? 0))}>
                    {market ? formatPercent(market.change) : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

export interface FinanceOverviewProps {
  layout?: OverviewLayout;
}

/** SaaS-style revenue dashboard: KPIs, balance and revenue charts, and top markets. */
export function FinanceOverview({ layout = "mobile" }: FinanceOverviewProps) {
  const finance = useFinanceChartData();
  const markets = useMarketData();
  const declarationIndex = (name: string) => markets.findIndex((m) => m.resourceName === name);
  const desktop = layout === "desktop";
  const {
    averageRevenueRate,
    averageSpendRate,
    averageNetRate,
    totalRevenue,
    totalPurchases,
    totalConstruction,
    revenueByResource,
  } = finance;

  const windowRevenue = Object.values(revenueByResource).reduce((sum, v) => sum + v, 0);
  const topSeries = Object.entries(revenueByResource)
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SERIES_COLORS.length)
    .map(([name]) => name)
    // Order slots by game-data declaration (raw to complex) rather than rank, so colors don't swap as ranks change.
    .sort((a, b) => declarationIndex(a) - declarationIndex(b));

  return (
    <div className={cn("flex flex-col gap-3", desktop ? "h-full overflow-auto scrollbar-hidden pb-6" : "pb-4")}>
      <SectionHeading>Overview</SectionHeading>
      <div className={cn("grid gap-3", desktop ? "grid-cols-4" : "grid-cols-2")}>
        <KpiTile label="Balance" sub={`${formatCompactMoney(totalRevenue)} earned all-time`}>
          <BalanceTicker />
        </KpiTile>
        <KpiTile label="Revenue" sub="30s average">
          {formatMoneyRate(averageRevenueRate)}
        </KpiTile>
        <KpiTile label="Net income" sub={`${formatMoneyRate(averageSpendRate)} spent`}>
          <span className={changeColorClass(averageNetRate)}>{formatMoneyRate(averageNetRate)}</span>
        </KpiTile>
        <KpiTile label="ARR" sub="annualized, very real">
          {formatCompactMoney(averageRevenueRate * SECONDS_PER_YEAR)}
        </KpiTile>
      </div>
      <div className={cn("grid gap-3", desktop && "grid-cols-2")}>
        <BalanceChart finance={finance} />
        <RevenueByResourceChart finance={finance} series={topSeries} />
      </div>
      <div className={cn("grid gap-3", desktop && "grid-cols-[minmax(0,2fr)_minmax(0,1fr)]")}>
        <TopMarketsTable finance={finance} total={windowRevenue} />
        <div className={card}>
          <span className="text-sm font-medium">All-time</span>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">Sales</dt>
            <dd className="text-right tabular-nums">{formatMoney(totalRevenue)}</dd>
            <dt className="text-muted-foreground">Resource purchases</dt>
            <dd className="text-right tabular-nums">{formatMoney(totalPurchases > 0 ? -totalPurchases : 0)}</dd>
            <dt className="text-muted-foreground">Construction (net of refunds)</dt>
            <dd className="text-right tabular-nums">{formatMoney(totalConstruction > 0 ? -totalConstruction : 0)}</dd>
            <dt className="border-t border-border pt-1.5 font-medium">Profit</dt>
            <dd className={cn("border-t border-border pt-1.5 text-right font-medium tabular-nums", changeColorClass(totalRevenue - totalPurchases - totalConstruction))}>
              {formatMoney(totalRevenue - totalPurchases - totalConstruction)}
            </dd>
          </dl>
        </div>
      </div>
    </div>
  );
}
