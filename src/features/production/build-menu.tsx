import { useGameStore } from "@/context/game-store";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuPortal,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSubContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Hammer as BuildIcon } from "lucide-react";
import { ProcessCard } from "@/features/production/process-card";
import { useMoney } from "@/hooks/game";
import { formatMoney } from "@/lib/format";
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

/** Dropdown for constructing a building: pick the building, then the process it runs. */
export function BuildMenu({ availableBuildings, label = "Build", variant }: BuildMenuProps) {
  const store = useGameStore();
  const money = useMoney();
  const game = store.getGame();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant={variant} />}>
        <BuildIcon /> {label}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            Select Building
          </DropdownMenuLabel>
          {availableBuildings.map((building) => (
            <DropdownMenuSub key={building.name}>
              <DropdownMenuSubTrigger>
                <span className="flex-1">{building.name}</span>
                <span
                  className={cn(
                    "ml-4 text-xs tabular-nums",
                    game.buildingCost(building.name, 1) <= money ? "text-muted-foreground" : "text-destructive",
                  )}
                >
                  {formatMoney(game.buildingCost(building.name, 1))}
                </span>
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent className="w-90">
                  <DropdownMenuLabel>
                    Select Process
                  </DropdownMenuLabel>
                  {building.processOptions.map((processName) => (
                    <DropdownMenuItem
                      key={processName}
                      disabled={game.buildingCost(building.name, 1) > money}
                      onClick={() => store.mutate(game => game.addBuilding(building.name, processName, 1))}
                    >
                      <ProcessCard process={game.data.processes[processName]} />
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuPortal>
            </DropdownMenuSub>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
