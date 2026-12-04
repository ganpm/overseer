import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ChevronDown as DescendingIcon,
  ChevronUp as AscendingIcon,
  ListSortDescending as SortIcon,
} from "lucide-react";
import {
  entries,
  type Field,
  type SortConfig,
  type SortDirection,
  type SortState,
} from "@/lib/sort";

export type { SortConfig, SortDirection, SortState };

export interface SortControllerProps<T> {
  sortState: SortState<T>;
  onChange: (next: SortState<T>) => void;
  config: SortConfig<T>;
}

export function SortController<T>({
  sortState,
  onChange,
  config,
}: SortControllerProps<T>) {

  const sortDirectionIcon: Record<SortDirection, React.JSX.Element> = {
    ascending: <AscendingIcon />,
    descending: <DescendingIcon />,
  };

  const toggleDirection: Record<SortDirection, SortDirection> = {
    ascending: "descending",
    descending: "ascending",
  };

  return (
    <div className="flex gap-2">
      <Button
        variant="outline"
        onClick={() => {
          onChange({
            ...sortState,
            direction: toggleDirection[sortState.direction],
          })
        }}
      >
        {sortDirectionIcon[sortState.direction]}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          <SortIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Sort by</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sortState.field} onValueChange={(e) => {
              onChange({
                field: e as Field<T>,
                direction: sortState.direction,
              })
            }}>
              {entries(config).map(([value, option]) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {option?.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}