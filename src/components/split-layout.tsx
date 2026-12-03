import { cn } from "@/lib/utils";

/**
 * "mobile": single narrow column of collapsible sections.
 * "desktop": full-width layout; each overview decides its own arrangement.
 */
export type OverviewLayout = "mobile" | "desktop";

/** Main content plus a fixed-width side rail, each scrolling independently. */

export interface SplitLayoutProps {
  main: React.ReactNode;
  aside: React.ReactNode;
  className?: string;
}

export function SplitLayout({ main, aside, className }: SplitLayoutProps) {
  return (
    <div className={cn("grid h-full min-h-0 grid-cols-[minmax(0,1fr)_24rem]", className)}>
      <div className="min-h-0 overflow-auto scrollbar-hidden pr-6">
        {main}
      </div>
      <aside className="min-h-0 overflow-auto scrollbar-hidden border-l border-border pl-6">
        {aside}
      </aside>
    </div>
  );
}
