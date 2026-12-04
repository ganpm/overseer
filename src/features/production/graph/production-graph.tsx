import { useCallback, useEffect, useRef, useState } from "react";
import type { BuildingGroupInstance } from "pkg/overseer";
import { cn } from "@/lib/utils";
import { useGameStore } from "@/context/game-store";
import { useCatalog, useGameSnapshot } from "@/hooks/game";
import { Button } from "@/components/ui/button";
import {
  ZoomIn as ZoomInIcon,
  ZoomOut as ZoomOutIcon,
  Maximize as FitIcon,
} from "lucide-react";
import { BuildingCard } from "@/features/production/building-card";
import { BuildMenu } from "@/features/production/build-menu";
import { PowerGridNode } from "@/features/production/graph/power-grid-node";
import {
  POWER_GRID_ID,
  buildingNodeId,
  layoutBuildings,
  type GraphEdge,
} from "@/features/production/graph/graph-layout";
import { usePanZoom, type Bounds } from "@/features/production/graph/use-pan-zoom";

const CARD_WIDTH = 352;
const GRID_NODE_WIDTH = 224;
const COLUMN_GAP = 160;
const ROW_GAP = 40;
const ESTIMATED_HEIGHT = 260;
const DOT_SPACING = 24;
const ZOOM_STEP = 1.25;

const EDGE_COLOR = {
  resource: "var(--muted-foreground)",
  power: "var(--warning-foreground)",
} as const;

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
}

interface RoutedEdge extends GraphEdge {
  path: string;
  midpoint: Point;
  active: boolean;
}

/** Spreads n link endpoints evenly along a node's side, keeping clear of the corners. */
const portY = (rect: Rect, index: number, count: number) => {
  const inset = Math.min(24, rect.height / 4);
  return rect.y + inset + ((rect.height - inset * 2) * (index + 1)) / (count + 1);
};

const routeEdge = (from: Point, to: Point): { path: string; midpoint: Point } => {
  const dx = to.x - from.x;
  // Back edges (closing a cycle) bend out further so they read as loops instead of cutting straight across.
  const bend = dx > 0 ? Math.max(48, dx / 2) : Math.max(160, -dx / 3);
  const c1 = { x: from.x + bend, y: from.y };
  const c2 = { x: to.x - bend, y: to.y };
  // Cubic Bézier at t = 0.5
  const midpoint = {
    x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8,
    y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8,
  };
  return {
    path: `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`,
    midpoint,
  };
};

const isRunning = (building: BuildingGroupInstance | undefined) =>
  !!building && building.enabled && building.activeCount > 0;

const isEdgeActive = (edge: GraphEdge, buildings: Map<string, BuildingGroupInstance>) => {
  if (edge.source === POWER_GRID_ID) {
    const consumer = buildings.get(edge.target);
    return isRunning(consumer) && consumer!.process.powerAllocated > 0;
  }
  return isRunning(buildings.get(edge.source));
};

export interface ProductionGraphProps {
  className?: string;
}

/**
 * Read-only, auto-arranged node graph of every constructed building.
 * Resources flow left to right; power flows generators → Power Grid → consumers.
 * The arrangement is recomputed whenever buildings are added or removed.
 */
export function ProductionGraph({ className }: ProductionGraphProps) {
  const store = useGameStore();
  const catalog = useCatalog();
  const snapshot = useGameSnapshot();
  const viewportRef = useRef<HTMLDivElement>(null);
  const { transform, isPanning, zoomBy, fitBounds, handlers } = usePanZoom(viewportRef);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hasFitted, setHasFitted] = useState(false);

  const constructed = snapshot.buildings.filter((building) => building.totalCount > 0);
  const buildingsById = new Map(constructed.map((building) => [buildingNodeId(building), building]));

  // Live counts change every tick; the layout is only recomputed when the set of buildings changes.
  const layout = layoutBuildings(constructed);
  const nodeIds = layout.columns.flat();

  // --- Measure rendered nodes so links attach to real card edges -----------------------------

  const [sizes, setSizes] = useState<Record<string, number>>({});
  const observerRef = useRef<ResizeObserver | null>(null);

  const measureRef = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    if (!observerRef.current) {
      observerRef.current = new ResizeObserver((entries) => {
        setSizes((previous) => {
          let next = previous;
          for (const entry of entries) {
            const target = entry.target as HTMLElement;
            const id = target.dataset.nodeId!;
            // offsetHeight is in layout pixels, unaffected by the zoom transform.
            const height = target.offsetHeight;
            if (previous[id] !== height) {
              if (next === previous) next = { ...previous };
              next[id] = height;
            }
          }
          return next;
        });
      });
    }
    const observer = observerRef.current;
    observer.observe(element);
    return () => observer.unobserve(element);
  }, []);

  useEffect(() => () => {
    observerRef.current?.disconnect();
    observerRef.current = null;
  }, []);

  // --- Geometry ------------------------------------------------------------------------------

  const rects = new Map<string, Rect>();
  layout.columns.forEach((column, columnIndex) => {
    const columnX = columnIndex * (CARD_WIDTH + COLUMN_GAP);
    const heights = column.map((id) => sizes[id] ?? ESTIMATED_HEIGHT);
    const totalHeight = heights.reduce((sum, h) => sum + h, 0) + ROW_GAP * (column.length - 1);
    let y = -totalHeight / 2;
    column.forEach((id, row) => {
      const width = id === POWER_GRID_ID ? GRID_NODE_WIDTH : CARD_WIDTH;
      rects.set(id, { x: columnX + (CARD_WIDTH - width) / 2, y, width, height: heights[row] });
      y += heights[row] + ROW_GAP;
    });
  });

  const centerY = (id: string) => {
    const rect = rects.get(id)!;
    return rect.y + rect.height / 2;
  };

  // Order each node's ports by where the other end sits, so links fan out without crossing at the card.
  const outgoing = new Map<string, GraphEdge[]>();
  const incoming = new Map<string, GraphEdge[]>();
  for (const edge of layout.edges) {
    outgoing.set(edge.source, [...(outgoing.get(edge.source) ?? []), edge]);
    incoming.set(edge.target, [...(incoming.get(edge.target) ?? []), edge]);
  }
  for (const list of outgoing.values()) list.sort((a, b) => centerY(a.target) - centerY(b.target));
  for (const list of incoming.values()) list.sort((a, b) => centerY(a.source) - centerY(b.source));

  const routedEdges: RoutedEdge[] = layout.edges.map((edge) => {
    const sourceRect = rects.get(edge.source)!;
    const targetRect = rects.get(edge.target)!;
    const outList = outgoing.get(edge.source)!;
    const inList = incoming.get(edge.target)!;
    const from = { x: sourceRect.x + sourceRect.width, y: portY(sourceRect, outList.indexOf(edge), outList.length) };
    const to = { x: targetRect.x, y: portY(targetRect, inList.indexOf(edge), inList.length) };
    return { ...edge, ...routeEdge(from, to), active: isEdgeActive(edge, buildingsById) };
  });

  const bounds: Bounds | null = nodeIds.length === 0 ? null : [...rects.values()].reduce<Bounds>(
    (acc, rect) => ({
      minX: Math.min(acc.minX, rect.x),
      minY: Math.min(acc.minY, rect.y),
      maxX: Math.max(acc.maxX, rect.x + rect.width),
      maxY: Math.max(acc.maxY, rect.y + rect.height),
    }),
    { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity },
  );

  const allMeasured = nodeIds.every((id) => sizes[id] !== undefined);

  // Frame the graph once, as soon as every card has a real size. Later regenerations keep the user's view.
  useEffect(() => {
    if (hasFitted || !allMeasured || !bounds) return;
    const frameId = requestAnimationFrame(() => {
      fitBounds(bounds);
      setHasFitted(true);
    });
    return () => cancelAnimationFrame(frameId);
  }, [hasFitted, allMeasured, bounds, fitBounds]);

  const isHighlighted = (edge: GraphEdge) => hoveredId !== null && (edge.source === hoveredId || edge.target === hoveredId);

  const { x, y, k } = transform;
  // Coarsen the dot grid when zoomed far out so it stays a grid instead of turning into a grey fill.
  const dotSpacing = DOT_SPACING * k * (k < 0.4 ? 4 : 1);

  return (
    <div
      ref={viewportRef}
      className={cn(
        "relative overflow-hidden rounded-md border border-border bg-background touch-none select-none",
        isPanning ? "cursor-grabbing" : "cursor-grab",
        className,
      )}
      style={{
        backgroundImage: "radial-gradient(circle, var(--border) 1.5px, transparent 1.5px)",
        backgroundSize: `${dotSpacing}px ${dotSpacing}px`,
        backgroundPosition: `${x}px ${y}px`,
      }}
      {...handlers}
    >
      <div
        className={cn(
          "absolute left-0 top-0 origin-top-left transition-opacity duration-200",
          hasFitted ? "opacity-100" : "opacity-0",
        )}
        style={{ transform: `translate(${x}px, ${y}px) scale(${k})` }}
      >
        <svg className="absolute left-0 top-0 overflow-visible pointer-events-none" width={1} height={1} aria-hidden>
          <defs>
            {(Object.keys(EDGE_COLOR) as (keyof typeof EDGE_COLOR)[]).map((kind) => (
              <marker
                key={kind}
                id={`graph-arrow-${kind}`}
                viewBox="0 0 10 10"
                refX={9}
                refY={5}
                markerWidth={7}
                markerHeight={7}
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill={EDGE_COLOR[kind]} />
              </marker>
            ))}
          </defs>
          {routedEdges.map((edge) => {
            const highlighted = isHighlighted(edge);
            const dimmed = hoveredId !== null && !highlighted;
            return (
              <path
                key={edge.id}
                d={edge.path}
                fill="none"
                stroke={EDGE_COLOR[edge.kind]}
                strokeWidth={highlighted ? 2.5 : 1.5}
                strokeOpacity={dimmed ? 0.12 : highlighted ? 1 : edge.active ? 0.7 : 0.35}
                strokeDasharray={edge.active ? "6 6" : undefined}
                className={edge.active ? "graph-edge-flow" : undefined}
                markerEnd={`url(#graph-arrow-${edge.kind})`}
              />
            );
          })}
          {routedEdges.filter(isHighlighted).map((edge) => (
            <text
              key={`${edge.id}-label`}
              x={edge.midpoint.x}
              y={edge.midpoint.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="graph-edge-label text-xs font-medium"
              fill={EDGE_COLOR[edge.kind]}
            >
              {edge.kind === "power" ? "Power" : edge.resources.join(", ")}
            </text>
          ))}
        </svg>

        {nodeIds.map((id) => {
          const rect = rects.get(id)!;
          const building = buildingsById.get(id);
          return (
            <div
              key={id}
              data-node-id={id}
              ref={measureRef}
              className="absolute"
              style={{ left: rect.x, top: rect.y, width: rect.width }}
              onPointerEnter={() => setHoveredId(id)}
              onPointerLeave={() => setHoveredId((current) => (current === id ? null : current))}
            >
              {id === POWER_GRID_ID ? (
                <PowerGridNode />
              ) : building && (
                <BuildingCard
                  buildingGroup={building}
                  changeCount={(count: number) => store.mutate((game) => game.addBuilding(building.name, building.process.name, count))}
                  setEnabled={() => store.mutate((game) => game.setBuildingEnabled(building.name, building.process.name, !building.enabled))}
                />
              )}
            </div>
          );
        })}
      </div>

      {nodeIds.length === 0 && (
        <p className="absolute inset-0 flex items-center justify-center text-muted-foreground pointer-events-none">
          No buildings built.
        </p>
      )}

      <div className="absolute left-3 top-3 flex gap-2">
        <BuildMenu availableBuildings={catalog.generationBuildings} label="Build Power" />
        <BuildMenu availableBuildings={catalog.productionBuildings} label="Build Production" variant="outline" />
      </div>

      <div className="absolute left-3 bottom-3 flex items-center gap-3 rounded-md border border-border bg-background/80 px-2.5 py-1.5 text-xs text-muted-foreground backdrop-blur-sm pointer-events-none">
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: EDGE_COLOR.resource }} />
          Resource
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full" style={{ background: EDGE_COLOR.power }} />
          Power
        </span>
      </div>

      <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-md border border-border bg-background/80 p-1 backdrop-blur-sm">
        <Button variant="ghost" size="icon-sm" onClick={() => zoomBy(1 / ZOOM_STEP)} aria-label="Zoom out">
          <ZoomOutIcon />
        </Button>
        <span className="w-11 text-center text-xs tabular-nums text-muted-foreground">
          {Math.round(k * 100)}%
        </span>
        <Button variant="ghost" size="icon-sm" onClick={() => zoomBy(ZOOM_STEP)} aria-label="Zoom in">
          <ZoomInIcon />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={() => bounds && fitBounds(bounds)} aria-label="Fit to view">
          <FitIcon />
        </Button>
      </div>
    </div>
  );
}
