import { useState } from "react";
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
  selectSortFn,
} from "@/components/sort-controller";
import { filterAndSort } from "@/lib/filter-sort";
import { ThroughputList } from "@/features/analytics/throughput-list";
import { PowerChartCard } from "@/features/analytics/power-chart-card";
import { SectionHeading } from "@/components/section-heading";
import type { OverviewLayout } from "@/components/split-layout";


const isEffectivelyZero = (value: number) => Math.abs(value) < 1e-9;

export interface AnalyticsOverviewProps {
  layout?: OverviewLayout;
}

export function AnalyticsOverview({ layout = "mobile" }: AnalyticsOverviewProps) {
  const throughputChartData = useThroughputChartData();
  const powerChartData = usePowerChartData();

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

  // Desktop: single scrolling column, power first, with wide cards (table left, chart right).
  if (layout === "desktop") {
    return (
      <div className="h-full min-h-0 overflow-auto scrollbar-hidden pb-4">
        <SectionHeading>Power</SectionHeading>
        <div className="my-2">
          <PowerChartCard series={powerChartData} orientation="horizontal" />
        </div>
        <SectionHeading className="mt-4">Throughput ({nonzeroThroughputChartData.length})</SectionHeading>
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
    );
  }

  return (
    <Accordion multiple defaultValue={["throughput", "power"]}>
      <AccordionItem value="throughput">
        <AccordionTrigger>Throughput ({nonzeroThroughputChartData.length})</AccordionTrigger>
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
