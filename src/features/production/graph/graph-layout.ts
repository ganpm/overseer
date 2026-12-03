import type { BuildingGroupInstance } from "pkg/overseer";

/**
 * Builds and lays out the production graph: one node per constructed building group,
 * plus a single Power Grid node that every generator feeds and every consumer draws from.
 *
 * The layout is a layered (Sugiyama-style) left-to-right arrangement:
 *  1. Cycles are broken with a DFS; back edges are flagged `reversed` (still drawn source → target).
 *  2. Nodes get a column via longest-path layering, then sources are pulled right next to their consumers.
 *  3. Nodes within a column are ordered with barycenter sweeps to reduce link crossings.
 *
 * Only topology goes in here (no live counts), so callers can memoize on `topologyKey`.
 */

export const POWER_GRID_ID = "power-grid";

export interface GraphNodeSpec {
  id: string;
  /** Resources consumed each cycle (natural/infinite inputs with amount 0 are excluded). */
  inputs: string[];
  /** Resources produced each cycle. */
  outputs: string[];
  generatesPower: boolean;
  consumesPower: boolean;
}

export type GraphEdgeKind = "resource" | "power";

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: GraphEdgeKind;
  /** Resources carried by this link (empty for power links). */
  resources: string[];
  /** True when the edge closes a cycle, so it points from a later column back to an earlier one. */
  reversed: boolean;
}

export interface GraphLayout {
  /** Node ids per column, left to right, each column ordered top to bottom. */
  columns: string[][];
  edges: GraphEdge[];
}

export const buildingNodeId = (building: BuildingGroupInstance) =>
  `${building.name}::${building.process.name}`;

const toNodeSpec = (building: BuildingGroupInstance): GraphNodeSpec => ({
  id: buildingNodeId(building),
  inputs: building.process.inputs.filter((input) => input.amount > 0).map((input) => input.resource),
  outputs: building.process.outputs.filter((output) => output.amount > 0).map((output) => output.resource),
  generatesPower: building.process.powerGeneration > 0,
  consumesPower: building.process.powerConsumption > 0,
});

/** Stable string describing the graph's shape; changes only when buildings are added or removed. */
export const topologyKey = (buildings: BuildingGroupInstance[]): string =>
  JSON.stringify(
    buildings
      .map(toNodeSpec)
      .sort((a, b) => a.id.localeCompare(b.id)),
  );

const BARYCENTER_SWEEPS = 8;

let cachedLayout: { key: string; layout: GraphLayout } | null = null;

/**
 * Lays out the constructed buildings, reusing the previous result while the topology is unchanged
 * (the snapshot updates every tick, but buildings are only added or removed by the player).
 */
export function layoutBuildings(buildings: BuildingGroupInstance[]): GraphLayout {
  const key = topologyKey(buildings);
  if (cachedLayout?.key !== key) {
    cachedLayout = { key, layout: computeLayout(JSON.parse(key) as GraphNodeSpec[]) };
  }
  return cachedLayout.layout;
}

export function computeLayout(specs: GraphNodeSpec[]): GraphLayout {
  if (specs.length === 0) return { columns: [], edges: [] };

  // Generators first, then everything else, alphabetically: gives deterministic tie-breaking.
  const ordered = [...specs].sort((a, b) =>
    Number(b.generatesPower) - Number(a.generatesPower) || a.id.localeCompare(b.id),
  );
  const hasPower = ordered.some((spec) => spec.generatesPower || spec.consumesPower);
  const nodeIds = ordered.map((spec) => spec.id);
  if (hasPower) nodeIds.push(POWER_GRID_ID);

  // --- Edges ---------------------------------------------------------------------------------

  const edgeMap = new Map<string, GraphEdge>();
  const addEdge = (source: string, target: string, kind: GraphEdgeKind, resource?: string) => {
    if (source === target) return;
    const id = `${source}->${target}`;
    let edge = edgeMap.get(id);
    if (!edge) {
      edge = { id, source, target, kind, resources: [], reversed: false };
      edgeMap.set(id, edge);
    }
    if (resource && !edge.resources.includes(resource)) edge.resources.push(resource);
  };

  const producersByResource = new Map<string, string[]>();
  for (const spec of ordered) {
    for (const resource of spec.outputs) {
      const producers = producersByResource.get(resource) ?? [];
      producers.push(spec.id);
      producersByResource.set(resource, producers);
    }
  }

  for (const spec of ordered) {
    if (spec.generatesPower) addEdge(spec.id, POWER_GRID_ID, "power");
    for (const resource of spec.inputs) {
      for (const producer of producersByResource.get(resource) ?? []) {
        addEdge(producer, spec.id, "resource", resource);
      }
    }
  }
  for (const spec of ordered) {
    if (spec.consumesPower) addEdge(POWER_GRID_ID, spec.id, "power");
  }

  const edges = [...edgeMap.values()];

  // --- Cycle breaking (DFS) ------------------------------------------------------------------

  const outgoing = new Map<string, GraphEdge[]>(nodeIds.map((id) => [id, []]));
  const inDegree = new Map<string, number>(nodeIds.map((id) => [id, 0]));
  for (const edge of edges) {
    outgoing.get(edge.source)!.push(edge);
    inDegree.set(edge.target, inDegree.get(edge.target)! + 1);
  }

  // 0 = unvisited, 1 = on stack, 2 = done
  const visitState = new Map<string, 0 | 1 | 2>(nodeIds.map((id) => [id, 0]));
  const visit = (id: string) => {
    visitState.set(id, 1);
    for (const edge of outgoing.get(id)!) {
      const state = visitState.get(edge.target);
      if (state === 1) edge.reversed = true;
      else if (state === 0) visit(edge.target);
    }
    visitState.set(id, 2);
  };

  // Start from true sources, then the grid (so fuel-burning generators become the back edges),
  // then whatever is left (pure cycles).
  const roots = [
    ...nodeIds.filter((id) => inDegree.get(id) === 0),
    ...(hasPower ? [POWER_GRID_ID] : []),
    ...nodeIds,
  ];
  for (const id of roots) {
    if (visitState.get(id) === 0) visit(id);
  }

  // --- Layering on the acyclic orientation ---------------------------------------------------

  const predecessors = new Map<string, string[]>(nodeIds.map((id) => [id, []]));
  const successors = new Map<string, string[]>(nodeIds.map((id) => [id, []]));
  for (const edge of edges) {
    const [from, to] = edge.reversed ? [edge.target, edge.source] : [edge.source, edge.target];
    successors.get(from)!.push(to);
    predecessors.get(to)!.push(from);
  }

  // Kahn's algorithm for a topological order.
  const remaining = new Map(nodeIds.map((id) => [id, predecessors.get(id)!.length]));
  const queue = nodeIds.filter((id) => remaining.get(id) === 0);
  const topoOrder: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    topoOrder.push(id);
    for (const next of successors.get(id)!) {
      remaining.set(next, remaining.get(next)! - 1);
      if (remaining.get(next) === 0) queue.push(next);
    }
  }

  const layer = new Map<string, number>();
  for (const id of topoOrder) {
    const preds = predecessors.get(id)!;
    layer.set(id, preds.length === 0 ? 0 : Math.max(...preds.map((p) => layer.get(p)! + 1)));
  }

  // Pull sources right so they sit directly before their nearest consumer instead of all at column 0.
  for (const id of topoOrder) {
    const succs = successors.get(id)!;
    if (predecessors.get(id)!.length === 0 && succs.length > 0) {
      layer.set(id, Math.min(...succs.map((s) => layer.get(s)!)) - 1);
    }
  }

  const columnCount = Math.max(...layer.values()) + 1;
  const columns: string[][] = Array.from({ length: columnCount }, () => []);
  for (const id of nodeIds) columns[layer.get(id)!].push(id);

  // --- Crossing reduction (barycenter) -------------------------------------------------------

  // Columns are vertically centered when drawn, so compare positions relative to each column's center.
  const position = new Map<string, number>();
  const updatePositions = (column: string[]) => {
    column.forEach((id, index) => position.set(id, index - (column.length - 1) / 2));
  };
  columns.forEach(updatePositions);

  const reorder = (column: string[], neighbors: (id: string) => string[]) => {
    const barycenter = new Map<string, number>();
    for (const id of column) {
      const adjacent = neighbors(id);
      barycenter.set(
        id,
        adjacent.length > 0
          ? adjacent.reduce((sum, n) => sum + position.get(n)!, 0) / adjacent.length
          : position.get(id)!,
      );
    }
    column.sort((a, b) => barycenter.get(a)! - barycenter.get(b)!);
    updatePositions(column);
  };

  for (let sweep = 0; sweep < BARYCENTER_SWEEPS; sweep++) {
    if (sweep % 2 === 0) {
      for (let i = 1; i < columns.length; i++) reorder(columns[i], (id) => predecessors.get(id)!);
    } else {
      for (let i = columns.length - 2; i >= 0; i--) reorder(columns[i], (id) => successors.get(id)!);
    }
  }

  return { columns, edges };
}
