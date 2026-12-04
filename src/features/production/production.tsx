import { useState } from "react";
import {
  useCatalog,
  useGameSnapshot,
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
import type { BuildingGroupInstance, InventoryEntry } from "pkg/overseer";
import { BuildingList } from "@/features/production/building-list";
import { InventoryList } from "@/features/production/inventory-list";
import { SectionHeading } from "@/components/section-heading";
import { SplitLayout, type OverviewLayout } from "@/components/split-layout";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LayoutList as ListIcon, Workflow as GraphIcon } from "lucide-react";
import { ProductionGraph } from "@/features/production/graph/production-graph";

type ProductionView = "list" | "graph";
const VIEW_STORAGE_KEY = "production-view";

// Graph is the default view; List only when the player chose it before.
const readStoredView = (): ProductionView =>
  localStorage.getItem(VIEW_STORAGE_KEY) === "list" ? "list" : "graph";

export interface ProductionOverviewProps {
  layout?: OverviewLayout;
}

export const ProductionOverview = ({ layout = "mobile" }: ProductionOverviewProps) => {
  const catalog = useCatalog();
  const snapshot = useGameSnapshot();

  const availableGenerators = catalog.generationBuildings;
  const availableProducers = catalog.productionBuildings;
  const constructedBuildings = snapshot.buildings.filter((building) => building.totalCount > 0);
  const constructedGenerators = constructedBuildings.filter((building) => building.process.powerGeneration > 0);
  const constructedProducers = constructedBuildings.filter((building) => building.process.powerConsumption > 0);
  const rawInventory = [...snapshot.inventory];

  const [view, setView] = useState<ProductionView>(readStoredView);
  const changeView = (next: ProductionView) => {
    setView(next);
    localStorage.setItem(VIEW_STORAGE_KEY, next);
  };

  const [searchQueryGenerator, setSearchQueryGenerator] = useState("");
  const [searchQueryProducer, setSearchQueryProducer] = useState("");
  const [searchQueryInventory, setSearchQueryInventory] = useState("");

  const sortConfigBuildings: SortConfig<BuildingGroupInstance> = {
    "name": {
      label: "Type",
      sortFn: (a, b) => a.name.localeCompare(b.name),
    },
    "totalCount": {
      label: "Count",
      sortFn: (a, b) => a.totalCount - b.totalCount,
    },
    "process": {
      label: "Process",
      sortFn: (a, b) => a.process.name.localeCompare(b.process.name),
    },
  };

  const [sortStateGenerator, setSortStateGenerator] = useState<SortState<BuildingGroupInstance>>({
    field: "name",
    direction: "ascending",
  });

  const [sortStateProducer, setSortStateProducer] = useState<SortState<BuildingGroupInstance>>({
    field: "name",
    direction: "ascending",
  });

  const [sortStateInventory, setSortStateInventory] = useState<SortState<InventoryEntry>>({
    field: "resource",
    direction: "ascending",
  });

  const sortConfigInventory: SortConfig<InventoryEntry> = {
    "resource": {
      label: "Name",
      sortFn: (a, b) => a.resource.localeCompare(b.resource),
    },
    "amount": {
      label: "Amount",
      sortFn: (a, b) => a.amount - b.amount,
    },
  };

  const generators = filterAndSort(constructedGenerators, {
    query: searchQueryGenerator,
    filters: [
      (building) => building.name,
      (building) => building.process.name,
      (building) => building.process.inputs.map((input) => input.resource).join(" "),
      (building) => building.process.outputs.map((output) => output.resource).join(" "),
    ],
    sortFn: selectSortFn(sortConfigBuildings, sortStateGenerator),
  });

  const producers = filterAndSort(constructedProducers, {
    query: searchQueryProducer,
    filters: [
      (building) => building.name,
      (building) => building.process.name,
      (building) => building.process.inputs.map((input) => input.resource).join(" "),
      (building) => building.process.outputs.map((output) => output.resource).join(" "),
    ],
    sortFn: selectSortFn(sortConfigBuildings, sortStateProducer),
  });

  const inventory = filterAndSort(rawInventory, {
    query: searchQueryInventory,
    filters: [
      (entry) => entry.resource,
    ],
    sortFn: selectSortFn(sortConfigInventory, sortStateInventory),
  });

  const buildingSections = (
    <>
      <AccordionItem value="power-generators">
        <AccordionTrigger className="tabular-nums">Power Generators ({constructedGenerators.length})</AccordionTrigger>
        <AccordionContent>
          <BuildingList
            availableBuildings={availableGenerators}
            builtBuildings={constructedGenerators}
            filteredBuildings={generators}
            searchQuery={searchQueryGenerator}
            onSearchQueryChange={setSearchQueryGenerator}
            sortState={sortStateGenerator}
            onSortStateChange={setSortStateGenerator}
            sortConfig={sortConfigBuildings}
            emptyBuiltMessage="No power generators built."
            emptySearchMessage="No power generators match the search query."
          />
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="production-buildings">
        <AccordionTrigger className="tabular-nums">Production Buildings ({constructedProducers.length})</AccordionTrigger>
        <AccordionContent>
          <BuildingList
            availableBuildings={availableProducers}
            builtBuildings={constructedProducers}
            filteredBuildings={producers}
            searchQuery={searchQueryProducer}
            onSearchQueryChange={setSearchQueryProducer}
            sortState={sortStateProducer}
            onSortStateChange={setSortStateProducer}
            sortConfig={sortConfigBuildings}
            emptyBuiltMessage="No production buildings built."
            emptySearchMessage="No production buildings match the search query."
          />
        </AccordionContent>
      </AccordionItem>
    </>
  );

  const inventoryList = (
    <InventoryList
      inventory={inventory}
      searchQueryInventory={searchQueryInventory}
      setSearchQueryInventory={setSearchQueryInventory}
      sortStateInventory={sortStateInventory}
      setSortStateInventory={setSortStateInventory}
      sortConfigInventory={sortConfigInventory}
    />
  );

  const viewToggle = (
    <Tabs value={view} onValueChange={(value) => changeView(value as ProductionView)} className="py-1.5">
      <TabsList>
        <TabsTrigger value="list" className="px-2.5"><ListIcon />List</TabsTrigger>
        <TabsTrigger value="graph" className="px-2.5"><GraphIcon />Graph</TabsTrigger>
      </TabsList>
    </Tabs>
  );

  const graphView = (
    <div className="flex flex-col h-full gap-2 pb-4">
      {viewToggle}
      <ProductionGraph className="flex-1 min-h-0" />
    </div>
  );

  if (layout === "desktop") {
    return (
      <SplitLayout
        main={view === "graph" ? graphView : (
          <>
            {viewToggle}
            <Accordion multiple defaultValue={["power-generators", "production-buildings"]}>
              {buildingSections}
            </Accordion>
          </>
        )}
        aside={
          <>
            <SectionHeading className="tabular-nums">Inventory ({inventory.length})</SectionHeading>
            {inventoryList}
          </>
        }
      />
    );
  }

  if (view === "graph") return graphView;

  return (
    <>
    {viewToggle}
    <Accordion multiple defaultValue={["power-generators", "production-buildings", "inventory"]}>
      {buildingSections}
      <AccordionItem value="inventory">
        <AccordionTrigger className="tabular-nums">Inventory ({inventory.length})</AccordionTrigger>
        <AccordionContent>
          {inventoryList}
        </AccordionContent>
      </AccordionItem>
    </Accordion>
    </>
  );
};