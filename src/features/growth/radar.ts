export interface RadarPoint {
  x: number;
  y: number;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** One vertex at `index` around a circle; index 0 points straight up. */
export function radarPoint(index: number, count: number, radius: number, cx: number, cy: number): RadarPoint {
  const angle = (Math.PI * 2 * index) / Math.max(1, count) - Math.PI / 2;
  return { x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius };
}

/** Polygon vertices for normalized (0..1) values. */
export function radarPolygon(values: readonly number[], radius: number, cx: number, cy: number): RadarPoint[] {
  return values.map((value, index) => radarPoint(index, values.length, radius * clamp01(value), cx, cy));
}

/** Serialize points to an SVG `points` attribute. */
export function pointsAttr(points: readonly RadarPoint[]): string {
  return points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}
