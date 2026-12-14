import { pointsAttr, radarPoint, radarPolygon } from './radar';

export interface RadarAxis {
  label: string;
  value: number;
}

interface RadarChartProps {
  items: RadarAxis[];
  size?: number;
}

/** Pure-SVG spider chart; values are normalized internally to the max. */
export function RadarChart({ items, size = 240 }: RadarChartProps) {
  if (items.length < 3) {
    return <p className="text-sm text-muted-foreground">至少需要 3 个维度才能绘制雷达图</p>;
  }
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 34;
  const max = Math.max(1, ...items.map((i) => i.value));
  const normalized = items.map((i) => i.value / max);

  const rings = [0.25, 0.5, 0.75, 1];
  const polygon = radarPolygon(normalized, radius, cx, cy);
  const ringsGrid = rings.map((r) => pointsAttr(radarPolygon(items.map(() => r), radius, cx, cy)));

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto block" role="img" aria-label="能力雷达图">
      {ringsGrid.map((points, i) => (
        <polygon key={i} points={points} fill="none" stroke="currentColor" className="text-border" strokeWidth={1} />
      ))}
      {items.map((item, index) => {
        const axis = radarPoint(index, items.length, radius, cx, cy);
        const label = radarPoint(index, items.length, radius + 18, cx, cy);
        return (
          <g key={item.label}>
            <line x1={cx} y1={cy} x2={axis.x} y2={axis.y} stroke="currentColor" className="text-border" strokeWidth={1} />
            <text
              x={label.x}
              y={label.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {item.label}
            </text>
          </g>
        );
      })}
      <polygon points={pointsAttr(polygon)} className="fill-primary/30 stroke-primary" strokeWidth={2} />
      {polygon.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={2.5} className="fill-primary" />
      ))}
    </svg>
  );
}
