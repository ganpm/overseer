import { useState } from "react";
import type { MarketData } from "pkg/overseer";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useMarketData } from "@/hooks/game";
import { filterAndSort } from "@/lib/filter-sort";
import type { OverviewLayout } from "@/components/split-layout";
import { SectionHeading } from "@/components/section-heading";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  SortController,
  type SortConfig,
  type SortState,
} from "@/components/sort-controller";
import { selectSortFn } from "@/lib/sort";
import { TickerRow } from "@/features/market/ticker-row";
import { PriceChartCard } from "@/features/market/price-chart-card";
import { SaturationMeter } from "@/features/market/saturation-meter";
import { OrderPanel } from "@/features/market/order-panel";
import { AutoSellForm } from "@/features/market/auto-sell-form";

const sortConfig: SortConfig<MarketData> = {
  resourceName: {
    label: "Resource",
    sortFn: (a, b) => a.resourceName.localeCompare(b.resourceName),
  },
  symbol: {
    label: "Symbol",
    sortFn: (a, b) => a.symbol.localeCompare(b.symbol),
  },
  price: {
    label: "Price",
    sortFn: (a, b) => a.price - b.price,
  },
  change: {
    label: "Change (30s)",
    sortFn: (a, b) => a.change - b.change,
  },
  amount: {
    label: "Held",
    sortFn: (a, b) => a.amount - b.amount,
  },
  saturation: {
    label: "Market pressure",
    sortFn: (a, b) => a.saturation - b.saturation,
  },
};

export interface MarketOverviewProps {
  layout?: OverviewLayout;
}

/** Ticker list plus the selected market's chart, pressure meter, order panel and auto-sell rule. */
export function MarketOverview({ layout = "mobile" }: MarketOverviewProps) {
  const markets = useMarketData();
  const [selectedName, setSelectedName] = useState(() => markets[0]?.resourceName ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortState, setSortState] = useState<SortState<MarketData>>({
    field: "resourceName",
    direction: "ascending",
  });
  // Look the selection up in the full list so the detail stays put when a search hides its row.
  const selected = markets.find((m) => m.resourceName === selectedName) ?? markets[0];
  const desktop = layout === "desktop";

  if (!selected) return null;

  const visibleMarkets = filterAndSort(markets, {
    query: searchQuery,
    filters: [(market) => market.resourceName, (market) => market.symbol],
    sortFn: selectSortFn(sortConfig, sortState),
  });

  const controls = (
    <div className="flex gap-2">
      <InputGroup>
        <InputGroupInput
          placeholder="Search..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Search markets"
        />
        <InputGroupAddon>
          <Search />
        </InputGroupAddon>
        {searchQuery.trim() !== "" && (
          <InputGroupAddon align="inline-end" className="tabular-nums">{visibleMarkets.length} results</InputGroupAddon>
        )}
      </InputGroup>
      <SortController sortState={sortState} onChange={setSortState} config={sortConfig} />
    </div>
  );

  const tickerList = visibleMarkets.length === 0 ? (
    <p className="my-5 flex justify-center text-muted-foreground">No markets match your search.</p>
  ) : (
    <div className="flex flex-col gap-0.5">
      {visibleMarkets.map((market) => (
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
          {/* Keep the search and sort controls in view while the list scrolls. */}
          <div className="sticky top-0 z-10 flex flex-col gap-2 bg-background pb-2">
            <SectionHeading>Markets</SectionHeading>
            {controls}
          </div>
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
      <div className="flex flex-col gap-2">
        <SectionHeading>Markets</SectionHeading>
        {controls}
      </div>
      {tickerList}
    </div>
  );
}
