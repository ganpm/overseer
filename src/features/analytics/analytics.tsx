import { useRef, useState } from "react";
import type { ThroughputChartData } from "pkg/overseer";
import {
  useThroughputChartData,
  usePowerChartData,
} from "@/hooks/game";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  type SortState,
  type SortConfig,
} from "@/components/sort-controller";
import { selectSortFn } from "@/lib/sort";
import { filterAndSort } from "@/lib/filter-sort";
import { ThroughputList } from "@/features/analytics/throughput-list";
import { PowerChartCard } from "@/features/analytics/power-chart-card";
import { SectionHeading } from "@/components/section-heading";
import type { OverviewLayout } from "@/components/split-layout";
import {
  AnalyticsOutline,
  type OutlineNode,
} from "@/features/analytics/analytics-outline";
import { throughputChartId } from "@/features/analytics/anchor-ids";


const POWER_SECTION_ID = "analytics-power";
const POWER_CHART_ID = "power-chart-main-grid";
const THROUGHPUT_SECTION_ID = "analytics-throughput";

const isEffectivelyZero = (value: number) => Math.abs(value) < 1e-9;

export interface AnalyticsOverviewProps {
  layout?: OverviewLayout;
}

export function AnalyticsOverview({ layout = "mobile" }: AnalyticsOverviewProps) {
  const throughputChartData = useThroughputChartData();
  const powerChartData = usePowerChartData();
  const chartsScrollRef = useRef<HTMLDivElement>(null);

  const nonzeroThroughputChartData = throughputChartData.filter((series) =>
    !isEffectivelyZero(series.currentAmount)
    || !isEffectivelyZero(series.averageNetRate)
    || series.points.some((point) => !isEffectivelyZero(point.produced) || !isEffectivelyZero(point.consumed))
  );

  const [searchQueryThroughput, setSearchQueryThroughput] = useState("");
  const [sortStateThroughput, setSortStateThroughput] = useState<SortState<ThroughputChartData>>({
    field: "resourceName",
    direction: "ascending",
  });
  const sortConfigThroughput: SortConfig<ThroughputChartData> = {
    "resourceName": {
      label: "Resource",
      sortFn: (a, b) => a.resourceName.localeCompare(b.resourceName),
    },
    "currentAmount": {
      label: "Amount",
      sortFn: (a, b) => a.currentAmount - b.currentAmount,
    },
    "averageNetRate": {
      label: "Average Rate",
      sortFn: (a, b) => a.averageNetRate - b.averageNetRate,
    },
  };
  const queriedThroughputCharts = filterAndSort(nonzeroThroughputChartData, {
    query: searchQueryThroughput,
    filters: [
      (series) => series.resourceName,
    ],
    sortFn: selectSortFn(sortConfigThroughput, sortStateThroughput),
  });

  // Desktop: outline rail on the left, single scrolling column on the right, power first,
  // with wide cards (table left, chart right).
  if (layout === "desktop") {
    const outlineNodes: OutlineNode[] = [
      {
        id: POWER_SECTION_ID,
        label: "Power",
        children: [{ id: POWER_CHART_ID, label: "Main Power Grid" }],
      },
      {
        id: THROUGHPUT_SECTION_ID,
        label: `Throughput (${nonzeroThroughputChartData.length})`,
        children: queriedThroughputCharts.map((series) => ({
          id: throughputChartId(series.resourceName),
          label: series.resourceName,
        })),
      },
    ];

    return (
      <div className="grid h-full min-h-0 grid-cols-[14rem_minmax(0,1fr)]">
        <aside className="min-h-0 overflow-auto scrollbar-hidden border-r border-border pr-4 pb-4">
          <AnalyticsOutline nodes={outlineNodes} scrollContainerRef={chartsScrollRef} />
        </aside>
        <div ref={chartsScrollRef} className="min-h-0 overflow-auto scrollbar-hidden pl-6 pb-4">
          <SectionHeading id={POWER_SECTION_ID}>Power</SectionHeading>
          <div className="my-2">
            <PowerChartCard id={POWER_CHART_ID} series={powerChartData} orientation="horizontal" />
          </div>
          <SectionHeading id={THROUGHPUT_SECTION_ID} className="mt-4 tabular-nums">
            Throughput ({nonzeroThroughputChartData.length})
          </SectionHeading>
          <ThroughputList
            searchQuery={searchQueryThroughput}
            setSearchQuery={setSearchQueryThroughput}
            sortStateCharts={sortStateThroughput}
            setSortStateCharts={setSortStateThroughput}
            sortConfigCharts={sortConfigThroughput}
            queriedCharts={queriedThroughputCharts}
            chartData={nonzeroThroughputChartData}
            cardOrientation="horizontal"
          />
        </div>
      </div>
    );
  }

  return (
    <Accordion multiple defaultValue={["throughput", "power"]}>
      <AccordionItem value="throughput">
        <AccordionTrigger className="tabular-nums">Throughput ({nonzeroThroughputChartData.length})</AccordionTrigger>
        <AccordionContent>
          <ThroughputList
            searchQuery={searchQueryThroughput}
            setSearchQuery={setSearchQueryThroughput}
            sortStateCharts={sortStateThroughput}
            setSortStateCharts={setSortStateThroughput}
            sortConfigCharts={sortConfigThroughput}
            queriedCharts={queriedThroughputCharts}
            chartData={nonzeroThroughputChartData}
          />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="power">
        <AccordionTrigger>Power</AccordionTrigger>
        <AccordionContent>
          <PowerChartCard series={powerChartData} />
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  )
}
