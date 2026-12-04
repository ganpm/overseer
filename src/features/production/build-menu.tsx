import { useState } from "react";
import { useGameStore } from "@/context/game-store";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group";
import {
  Hammer as BuildIcon,
  Search as SearchIcon,
  ChevronLeft as BackIcon,
  ChevronRight as NextIcon,
} from "lucide-react";
import { ProcessCard } from "@/features/production/process-card";
import { useMoney } from "@/hooks/game";
import { useMediaQuery } from "@/hooks/use-media-query";
import { formatMoney } from "@/lib/format";
import { filterAndSort } from "@/lib/filter-sort";
import { cn } from "@/lib/utils";

export interface AvailableBuilding {
  name: string;
  processOptions: string[];
}

export interface BuildMenuProps {
  availableBuildings: AvailableBuilding[];
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}

/** Dialog for constructing a building: pick the building, then the process it runs. */
export function BuildMenu({ availableBuildings, label = "Build", variant }: BuildMenuProps) {
  const store = useGameStore();
  const money = useMoney();
  const game = store.getGame();
  const isDesktop = useMediaQuery("(min-width: 768px)");

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedName, setSelectedName] = useState<string | null>(null);

  const resourcesOf = (building: AvailableBuilding, key: "inputs" | "outputs") =>
    building.processOptions
      .flatMap((processName) => game.data.processes[processName]?.[key] ?? [])
      .map((entry) => entry.resource)
      .join(" ");

  const buildings = filterAndSort(availableBuildings, {
    query,
    filters: [
      (building) => building.name,
      (building) => building.processOptions.join(" "),
      (building) => resourcesOf(building, "inputs"),
      (building) => resourcesOf(building, "outputs"),
    ],
  });

  const costs = new Map(buildings.map((building) => [building.name, game.buildingCost(building.name, 1)]));

  // On desktop the right pane always shows something: fall back to the first match.
  const selected =
    buildings.find((building) => building.name === selectedName) ??
    (isDesktop ? buildings[0] : undefined);

  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery("");
      setSelectedName(null);
    }
  };

  const build = (buildingName: string, processName: string) => {
    store.mutate((game) => game.addBuilding(buildingName, processName, 1));
    changeOpen(false);
  };

  const buildingList = buildings.length === 0 ? (
    <p className="text-center text-muted-foreground py-6">
      No buildings match the search query.
    </p>
  ) : (
    <ul className="flex flex-col gap-1">
      {buildings.map((building) => {
        const cost = costs.get(building.name) ?? 0;
        const isSelected = isDesktop && selected?.name === building.name;
        return (
          <li key={building.name}>
            <button
              type="button"
              onClick={() => setSelectedName(building.name)}
              aria-current={isSelected || undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-3 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                isDesktop ? "py-2" : "py-3",
                isSelected && "bg-accent text-accent-foreground",
              )}
            >
              <span className="flex-1 min-w-0 truncate font-medium">{building.name}</span>
              <span
                className={cn(
                  "shrink-0 text-xs tabular-nums",
                  cost <= money ? "text-muted-foreground" : "text-destructive",
                )}
              >
                {formatMoney(cost)}
              </span>
              {!isDesktop && <NextIcon className="size-4 shrink-0 text-muted-foreground" />}
            </button>
          </li>
        );
      })}
    </ul>
  );

  const processList = selected && (() => {
    const cost = costs.get(selected.name) ?? 0;
    const affordable = cost <= money;
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-medium">{selected.name}</span>
          <span className={cn("text-xs tabular-nums", affordable ? "text-muted-foreground" : "text-destructive")}>
            {formatMoney(cost)} each
          </span>
        </div>
        <span className="text-xs text-muted-foreground">Select a process to build</span>
        {selected.processOptions.map((processName) => (
          <button
            key={processName}
            type="button"
            disabled={!affordable}
            onClick={() => build(selected.name, processName)}
            aria-label={`Build ${selected.name} (${processName}) for ${formatMoney(cost)}`}
            className="flex flex-col gap-1 rounded-md text-left outline-none hover:ring-1 hover:ring-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:ring-0"
          >
            <span className="px-1 text-xs font-medium">{processName}</span>
            <ProcessCard process={game.data.processes[processName]} />
          </button>
        ))}
      </div>
    );
  })();

  const search = (
    <InputGroup>
      <InputGroupInput
        placeholder="Search buildings, processes, resources..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <InputGroupAddon>
        <SearchIcon />
      </InputGroupAddon>
    </InputGroup>
  );

  const showProcessesOnMobile = !isDesktop && selected !== undefined;

  return (
    <>
      <Button variant={variant} onClick={() => changeOpen(true)}>
        <BuildIcon /> {label}
      </Button>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent
          className={cn(
            "flex flex-col",
            isDesktop
              ? "sm:max-w-3xl h-[min(85dvh,40rem)]"
              : "h-[90dvh] max-w-[calc(100%-1rem)]",
          )}
        >
          <DialogHeader className="pr-8">
            {showProcessesOnMobile ? (
              <Button
                variant="ghost"
                size="sm"
                className="self-start -ml-2"
                onClick={() => setSelectedName(null)}
              >
                <BackIcon /> Buildings
              </Button>
            ) : (
              <DialogTitle>{label}</DialogTitle>
            )}
            <span className="text-xs text-muted-foreground tabular-nums">
              Available funds: <span className="text-foreground">{formatMoney(money)}</span>
            </span>
          </DialogHeader>

          {!showProcessesOnMobile && search}

          {isDesktop ? (
            <div className="flex flex-1 min-h-0 gap-4">
              <div className="w-64 shrink-0 overflow-y-auto pr-1">{buildingList}</div>
              <div className="flex-1 min-w-0 overflow-y-auto pr-1">
                {processList ?? (
                  <p className="text-center text-muted-foreground py-6">Select a building.</p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto">
              {showProcessesOnMobile ? processList : buildingList}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
