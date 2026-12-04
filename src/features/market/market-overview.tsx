import { useState } from "react";
import { cn } from "@/lib/utils";
import { useMarketData } from "@/hooks/game";
import type { OverviewLayout } from "@/components/split-layout";
import { SectionHeading } from "@/components/section-heading";
import { TickerRow } from "@/features/market/ticker-row";
import { PriceChartCard } from "@/features/market/price-chart-card";
import { SaturationMeter } from "@/features/market/saturation-meter";
import { OrderPanel } from "@/features/market/order-panel";
import { AutoSellForm } from "@/features/market/auto-sell-form";

export interface MarketOverviewProps {
  layout?: OverviewLayout;
}

/** Ticker list plus the selected market's chart, pressure meter, order panel and auto-sell rule. */
export function MarketOverview({ layout = "mobile" }: MarketOverviewProps) {
  const markets = useMarketData();
  const [selectedName, setSelectedName] = useState(() => markets[0]?.resourceName ?? "");
  const selected = markets.find((m) => m.resourceName === selectedName) ?? markets[0];
  const desktop = layout === "desktop";

  if (!selected) return null;

  const tickerList = (
    <div className="flex flex-col gap-0.5">
      {markets.map((market) => (
        <TickerRow
          key={market.resourceName}
          market={market}
          selected={market.resourceName === selected.resourceName}
          onSelect={() => setSelectedName(market.resourceName)}
        />
      ))}
    </div>
  );

  const detail = (
    <div className={cn("flex flex-col gap-3", desktop && "pb-6")}>
      <PriceChartCard market={selected} />
      <div className={cn("grid gap-3", desktop && "grid-cols-2")}>
        <OrderPanel market={selected} />
        <div className="flex flex-col gap-3">
          <SaturationMeter market={selected} />
          {/* Key by resource so the form's draft resets when switching markets. */}
          <AutoSellForm key={selected.resourceName} market={selected} />
        </div>
      </div>
    </div>
  );

  if (desktop) {
    return (
      <div className="grid h-full min-h-0 grid-cols-[22rem_minmax(0,1fr)]">
        <aside className="min-h-0 overflow-auto scrollbar-hidden border-r border-border pr-4">
          <SectionHeading>Markets</SectionHeading>
          {tickerList}
        </aside>
        <div className="min-h-0 overflow-auto scrollbar-hidden pl-6 pt-2">
          {detail}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-4">
      {detail}
      <SectionHeading>Markets</SectionHeading>
      {tickerList}
    </div>
  );
}
