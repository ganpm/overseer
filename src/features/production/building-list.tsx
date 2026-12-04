import type { BuildingGroupInstance } from "pkg/overseer";
import { useGameStore } from "@/context/game-store";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  SortController,
  type SortState,
  type SortConfig,
} from "@/components/sort-controller";
import { Search } from "lucide-react";
import { BuildingCard } from "@/features/production/building-card";
import { BuildMenu, type AvailableBuilding } from "@/features/production/build-menu";

export interface BuildingListProps {
  availableBuildings: AvailableBuilding[];
  builtBuildings: BuildingGroupInstance[];
  filteredBuildings: BuildingGroupInstance[];
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  sortState: SortState<BuildingGroupInstance>;
  onSortStateChange: (next: SortState<BuildingGroupInstance>) => void;
  sortConfig: SortConfig<BuildingGroupInstance>;
  emptyBuiltMessage: string;
  emptySearchMessage: string;
}

export function BuildingList({
  availableBuildings,
  builtBuildings,
  filteredBuildings,
  searchQuery,
  onSearchQueryChange,
  sortState,
  onSortStateChange,
  sortConfig,
  emptyBuiltMessage,
  emptySearchMessage,
}: BuildingListProps) {
  const store = useGameStore();

  return (
    <div className="flex flex-col gap-4 my-2">
      <div className="flex gap-2">
        <BuildMenu availableBuildings={availableBuildings} />
        <InputGroup>
          <InputGroupInput
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
          />
          <InputGroupAddon>
            <Search />
          </InputGroupAddon>
          {searchQuery.trim() !== "" && (
            <InputGroupAddon align="inline-end" className="tabular-nums">{filteredBuildings.length} results</InputGroupAddon>
          )}
        </InputGroup>
        <SortController
          sortState={sortState}
          onChange={onSortStateChange}
          config={sortConfig}
        />
      </div>
      {builtBuildings.length === 0 ? (
        <p className="flex justify-center text-muted-foreground my-5">
          {emptyBuiltMessage}
        </p>
      ) : filteredBuildings.length === 0 ? (
        <p className="flex justify-center text-muted-foreground my-5">
          {emptySearchMessage}
        </p>
      ) : (
        <div className="grid items-start gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,22rem),1fr))]">
          {filteredBuildings.map((buildingGroup) => (
            <BuildingCard
              key={`${buildingGroup.name}-${buildingGroup.process.name}`}
              buildingGroup={buildingGroup}
              changeCount={(count: number) => store.mutate(game => game.addBuilding(buildingGroup.name, buildingGroup.process.name, count))}
              setEnabled={() => store.mutate(game => game.setBuildingEnabled(buildingGroup.name, buildingGroup.process.name, !buildingGroup.enabled))}
            />
          ))}
        </div>
      )}
    </div>
  );
}
