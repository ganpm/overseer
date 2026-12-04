export type SortDirection = "ascending" | "descending";

export type Field<T> = keyof T & string;

export interface SortState<T> {
  field: Field<T>;
  direction: SortDirection;
}

export type SortConfig<T> = Partial<
  Record<
    Field<T>,
    { label: string; sortFn: (a: T, b: T) => number }
  >
>;

export function selectSortFn<T>(
  sortConfig: SortConfig<T>,
  sortState: SortState<T>,
): ((a: T, b: T) => number) | undefined {
  const sortFn = sortConfig[sortState.field]?.sortFn;
  if (!sortFn) return undefined;
  return (a: T, b: T) => {
    const result = sortFn(a, b);
    return sortState.direction === "ascending" ? result : -result;
  };
}

export function entries<T extends object>(
  obj: T
): Array<[keyof T, T[keyof T]]> {
  return Object.entries(obj) as Array<[keyof T, T[keyof T]]>;
}
