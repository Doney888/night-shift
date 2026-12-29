type Point = [number, number];
type Edge = { from: string; to: string; via: Point[] };

// Road centerlines in the 1344 × 756 map image.
export const nodes: Record<string, Point> = {
  depot: [1086, 388], exit: [1086, 433], east: [953, 416], west: [695, 322],
  clinicTurn: [274, 300], gate: [254, 418], clinic: [199, 416],
  southEast: [956, 544], southWest: [662, 619], plaza: [624, 427],
  northWest: [122, 184], northHarbor: [434, 193], northRing: [580, 196],
  northEast: [1020, 260], southGate: [399, 521], southMarket: [527, 539],
};

const edges: Edge[] = [
  { from: 'depot', to: 'exit', via: [] },
  { from: 'exit', to: 'east', via: [[1017, 429], [979, 418]] },
  { from: 'east', to: 'west', via: [[876, 386], [803, 360], [758, 340]] },
  { from: 'west', to: 'clinicTurn', via: [[627, 301], [533, 302], [430, 301]] },
  { from: 'clinicTurn', to: 'gate', via: [[262, 332], [254, 378]] },
  { from: 'gate', to: 'clinic', via: [] },
  // Lower bridge and its curved approaches.
  { from: 'east', to: 'southEast', via: [[938, 469]] },
  { from: 'southEast', to: 'southWest', via: [[890, 544], [842, 558]] },
  { from: 'southWest', to: 'plaza', via: [[630, 543]] },
  { from: 'plaza', to: 'gate', via: [[546, 427], [458, 426], [365, 423]] },
  { from: 'plaza', to: 'west', via: [] },
  // Northern loop and streets around the residential blocks.
  { from: 'northWest', to: 'northHarbor', via: [[235, 181], [323, 187]] },
  { from: 'northHarbor', to: 'northRing', via: [[500, 193]] },
  { from: 'northRing', to: 'northEast', via: [[578, 300], [630, 300], [695, 322], [752, 198], [900, 231]] },
  { from: 'northEast', to: 'east', via: [[1004, 293], [974, 350], [952, 383]] },
  { from: 'northWest', to: 'clinicTurn', via: [[109, 241], [153, 270], [214, 286]] },
  { from: 'gate', to: 'southGate', via: [[296, 425], [346, 425], [403, 425], [400, 476]] },
  { from: 'southGate', to: 'southMarket', via: [[426, 533], [477, 535]] },
  { from: 'southMarket', to: 'southWest', via: [[529, 641], [600, 642]] },
  { from: 'southMarket', to: 'plaza', via: [[626, 540]] },
];

function distance(a: Point, b: Point): number { return Math.hypot(b[0] - a[0], b[1] - a[1]); }
function edgeLength(edge: Edge): number {
  const points = [nodes[edge.from], ...edge.via, nodes[edge.to]];
  return points.slice(1).reduce((sum, point, i) => sum + distance(points[i], point), 0);
}
function appendUnique(out: Point[], point: Point) {
  const last = out.at(-1);
  if (!last || last[0] !== point[0] || last[1] !== point[1]) out.push([...point] as Point);
}

/** Return a shortest road route as ordered map-pixel waypoints. */
export function route(from: string, to: string, south = false): Point[] {
  if (!(from in nodes)) throw new Error(`Unknown road node: ${from}`);
  if (!(to in nodes)) throw new Error(`Unknown road node: ${to}`);
  if (from === to) return [[...nodes[from]] as Point];
  // Keep both requested depot/clinic alternatives; south works in either direction.
  if (south && ((from === 'depot' && to === 'clinic') || (from === 'clinic' && to === 'depot'))) {
    const ids = from === 'depot'
      ? ['depot', 'exit', 'east', 'southEast', 'southWest', 'plaza', 'gate', 'clinic']
      : ['clinic', 'gate', 'plaza', 'southWest', 'southEast', 'east', 'exit', 'depot'];
    return routeVia(ids);
  }
  const costs = new Map<string, number>([[from, 0]]);
  const previous = new Map<string, { node: string; edge: Edge }>();
  const open = new Set(Object.keys(nodes));
  while (open.size) {
    let current: string | undefined;
    for (const id of open) if (current === undefined || (costs.get(id) ?? Infinity) < (costs.get(current) ?? Infinity)) current = id;
    if (current === undefined || !Number.isFinite(costs.get(current) ?? Infinity)) break;
    if (current === to) break;
    open.delete(current);
    for (const edge of edges) {
      const next = edge.from === current ? edge.to : edge.to === current ? edge.from : undefined;
      if (next === undefined || !open.has(next)) continue;
      const candidate = costs.get(current)! + edgeLength(edge);
      if (candidate < (costs.get(next) ?? Infinity)) { costs.set(next, candidate); previous.set(next, { node: current, edge }); }
    }
  }
  if (!previous.has(to)) throw new Error(`No road route from ${from} to ${to}`);
  const steps: Edge[] = [];
  for (let cursor = to; cursor !== from;) { const step = previous.get(cursor); if (!step) throw new Error(`No road route from ${from} to ${to}`); steps.unshift(step.edge); cursor = step.node; }
  const points: Point[] = [[...nodes[from]] as Point]; let cursor = from;
  for (const edge of steps) {
    const forward = cursor === edge.from;
    for (const point of forward ? edge.via : [...edge.via].reverse()) appendUnique(points, point);
    cursor = forward ? edge.to : edge.from; appendUnique(points, nodes[cursor]);
  }
  return points;
}

function routeVia(ids: string[]): Point[] {
  const result: Point[] = [];
  for (let i = 0; i < ids.length - 1; i++) {
    const from = ids[i], to = ids[i + 1];
    const edge = edges.find(e => (e.from === from && e.to === to) || (e.from === to && e.to === from));
    if (!edge) throw new Error(`Missing road edge: ${from} -> ${to}`);
    const forward = edge.from === from;
    for (const point of [nodes[from], ...(forward ? edge.via : [...edge.via].reverse()), nodes[to]]) appendUnique(result, point);
  }
  return result;
}

// Closed loops run along mapped streets; first and last points match, with no zero-length steps.
export const traffic: Point[][] = [
  [nodes.northWest, [235, 181], [323, 187], nodes.northHarbor, [500, 193], nodes.northRing, [578, 300], [630, 300], [695, 322], [752, 198], [900, 231], nodes.northEast, [1004, 293], [974, 350], [952, 383], nodes.east, [876, 386], [803, 360], [758, 340], [695, 322], [627, 301], [533, 302], [430, 301], [274, 300], [214, 286], [153, 270], [109, 241], nodes.northWest],
  [nodes.gate, [296, 425], [346, 425], [403, 425], [400, 476], nodes.southGate, [426, 533], [477, 535], nodes.southMarket, [529, 641], [600, 642], nodes.southWest, [630, 543], nodes.plaza, [546, 427], [458, 426], [365, 423], nodes.gate],
];
