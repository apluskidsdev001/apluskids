type Point = { x: number; y: number };
type Ring = Point[];
type Cell = Point & { half: number; distance: number; maximum: number };
export type MapRegion = { code: string; name: string; path: string };
export type PreparedMapRegion = MapRegion & {
  bounds: { x: number; y: number; width: number; height: number };
  label: Point & { radius: number };
};

function ringsFromPath(path: string): Ring[] {
  // The checked-in map generator emits polygon paths using M, L and Z only.
  if (/[^MLZ\d\s.,+\-]/.test(path)) throw new Error("Unsupported map boundary geometry.");
  const rings = path.split("M").filter(Boolean).map(part => {
    const numbers = part.match(/[-+]?\d*\.?\d+/g)?.map(Number) ?? [];
    if (numbers.length < 6 || numbers.length % 2) throw new Error("Invalid map boundary geometry.");
    return Array.from({ length: numbers.length / 2 }, (_, index) => ({ x: numbers[index * 2], y: numbers[index * 2 + 1] }));
  });
  if (!rings.length) throw new Error("Map boundary is empty.");
  return rings;
}

function distanceToBoundary(point: Point, rings: Ring[]) {
  let inside = false;
  let distanceSquared = Infinity;
  for (const ring of rings) {
    for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index++) {
      const a = ring[index], b = ring[previous];
      if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
      const dx = b.x - a.x, dy = b.y - a.y;
      const denominator = dx * dx + dy * dy;
      const t = denominator ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / denominator)) : 0;
      const edgeX = a.x + t * dx, edgeY = a.y + t * dy;
      distanceSquared = Math.min(distanceSquared, (point.x - edgeX) ** 2 + (point.y - edgeY) ** 2);
    }
  }
  return (inside ? 1 : -1) * Math.sqrt(distanceSquared);
}

export function pointIsInRegion(point: Point, path: string) {
  return distanceToBoundary(point, ringsFromPath(path)) >= 0;
}

export function prepareMapRegion(region: MapRegion): PreparedMapRegion {
  const rings = ringsFromPath(region.path);
  const points = rings.flat();
  const x = Math.min(...points.map(point => point.x)), y = Math.min(...points.map(point => point.y));
  const width = Math.max(...points.map(point => point.x)) - x;
  const height = Math.max(...points.map(point => point.y)) - y;
  if (!width || !height) throw new Error("Map boundary has no area.");
  const cell = (cx: number, cy: number, half: number): Cell => {
    const distance = distanceToBoundary({ x: cx, y: cy }, rings);
    return { x: cx, y: cy, half, distance, maximum: distance + half * Math.SQRT2 };
  };
  let best = cell(x + width / 2, y + height / 2, 0);
  const size = Math.min(width, height);
  const cells: Cell[] = [];
  for (let cx = x; cx < x + width; cx += size) {
    for (let cy = y; cy < y + height; cy += size) cells.push(cell(cx + size / 2, cy + size / 2, size / 2));
  }
  // Search for an interior label position, including coastal regions and islands.
  while (cells.length) {
    cells.sort((a, b) => a.maximum - b.maximum);
    const current = cells.pop()!;
    if (current.distance > best.distance) best = current;
    if (current.maximum - best.distance <= 0.25) continue;
    const half = current.half / 2;
    for (const dx of [-half, half]) for (const dy of [-half, half]) cells.push(cell(current.x + dx, current.y + dy, half));
  }
  return { ...region, bounds: { x, y, width, height }, label: { x: best.x, y: best.y, radius: Math.max(0, best.distance) } };
}

export function regionPreviewViewBox(region: PreparedMapRegion) {
  const { x, y, width, height } = region.bounds;
  const padding = Math.max(3, Math.min(width, height) * 0.12);
  return `${x - padding} ${y - padding} ${width + padding * 2} ${height + padding * 2}`;
}

export function compactRegionCount(value: number) {
  return value < 1000 ? String(value) : new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}
