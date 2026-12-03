import { useGameStore } from "@/context/game";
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
                {building.name}
              </DropdownMenuSubTrigger>
              <DropdownMenuPortal>
                <DropdownMenuSubContent className="w-90">
                  <DropdownMenuLabel>
                    Select Process
                  </DropdownMenuLabel>
                  {building.processOptions.map((processName) => (
                    <DropdownMenuItem
                      key={processName}
                      onClick={() => store.mutate(game => game.addBuilding(building.name, processName, 1))}
                    >
                      <ProcessCard process={store.getGame().data.processes[processName]} />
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
