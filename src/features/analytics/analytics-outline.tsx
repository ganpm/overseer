import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface OutlineNode {
  id: string;
  label: string;
  children?: OutlineNode[];
}

export interface AnalyticsOutlineProps {
  nodes: OutlineNode[];
  /** The scrolling element that contains the anchored sections. */
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  className?: string;
}

/** How far below the container's top edge a section may start and still count as active. */
const ACTIVE_OFFSET_PX = 32;
/** Fallback for releasing the click lock when the `scrollend` event never fires. */
const CLICK_LOCK_FALLBACK_MS = 1000;

const flatten = (nodes: OutlineNode[]): string[] =>
  nodes.flatMap((node) => [node.id, ...flatten(node.children ?? [])]);

/** Desktop-only quick access tree: clicking an entry scrolls its chart into view. */
export function AnalyticsOutline({ nodes, scrollContainerRef, className }: AnalyticsOutlineProps) {
  const [activeId, setActiveId] = useState<string | null>(nodes[0]?.id ?? null);
  // While a click-initiated smooth scroll runs, keep the clicked entry active
  // instead of flickering through every section it passes.
  const clickLockRef = useRef(false);

  const orderedIds = flatten(nodes);
  const orderedIdsKey = orderedIds.join("|");

  const updateActive = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || clickLockRef.current) return;

    const ids = orderedIdsKey ? orderedIdsKey.split("|") : [];
    const containerTop = container.getBoundingClientRect().top;
    const atBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 2;

    let current: string | null = ids[0] ?? null;
    for (const id of ids) {
      const element = document.getElementById(id);
      if (!element) continue;
      const top = element.getBoundingClientRect().top - containerTop;
      if (top <= ACTIVE_OFFSET_PX) current = id;
      else if (!atBottom) break;
      // At the bottom, later sections can never reach the top: pick the last one in view.
      else if (top < container.clientHeight) current = id;
    }
    setActiveId(current);
  }, [scrollContainerRef, orderedIdsKey]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateActive);
    };

    updateActive();
    container.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      container.removeEventListener("scroll", onScroll);
    };
  }, [scrollContainerRef, updateActive]);

  const scrollTo = (id: string) => {
    const container = scrollContainerRef.current;
    const element = document.getElementById(id);
    if (!container || !element) return;

    setActiveId(id);
    clickLockRef.current = true;
    let fallback = 0;
    const release = () => {
      clickLockRef.current = false;
      window.clearTimeout(fallback);
      container.removeEventListener("scrollend", release);
    };
    container.addEventListener("scrollend", release);
    fallback = window.setTimeout(release, CLICK_LOCK_FALLBACK_MS);

    element.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <nav aria-label="Outline" className={cn("flex flex-col", className)}>
      <h2 className="py-2.5 text-sm font-medium text-foreground">Outline</h2>
      <ul className="flex flex-col gap-1">
        {nodes.map((node) => (
          <li key={node.id}>
            <OutlineButton
              node={node}
              active={activeId === node.id}
              onSelect={scrollTo}
              className="font-medium text-foreground"
            />
            {node.children && node.children.length > 0 && (
              <ul className="ml-2 mt-0.5 mb-1 flex flex-col border-l border-border pl-2">
                {node.children.map((child) => (
                  <li key={child.id}>
                    <OutlineButton
                      node={child}
                      active={activeId === child.id}
                      onSelect={scrollTo}
                      className="text-muted-foreground"
                    />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface OutlineButtonProps {
  node: OutlineNode;
  active: boolean;
  onSelect: (id: string) => void;
  className?: string;
}

function OutlineButton({ node, active, onSelect, className }: OutlineButtonProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(node.id)}
      aria-current={active ? "location" : undefined}
      className={cn(
        "w-full truncate rounded-sm px-2 py-1 text-left text-sm tabular-nums transition-colors",
        "hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
        active && "bg-muted text-foreground font-medium",
      )}
      title={node.label}
    >
      {node.label}
    </button>
  );
}
