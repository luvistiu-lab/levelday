import { describe, expect, it } from 'vitest';
import { pointsAttr, radarPoint, radarPolygon } from './radar';

describe('radar geometry', () => {
  it('places index 0 straight up and index 1 to the right for 4 axes', () => {
    const top = radarPoint(0, 4, 100, 0, 0);
    expect(top.x).toBeCloseTo(0, 5);
    expect(top.y).toBeCloseTo(-100, 5);
    const right = radarPoint(1, 4, 100, 0, 0);
    expect(right.x).toBeCloseTo(100, 5);
    expect(right.y).toBeCloseTo(0, 5);
  });

  it('clamps values into the 0..1 radius range', () => {
    const poly = radarPolygon([2, -1, 0.5], 100, 100, 100);
    expect(poly).toHaveLength(3);
    expect(poly[0].x).toBeCloseTo(100, 5);
    expect(poly[1].x).toBeCloseTo(100, 5);
    expect(poly[1].y).toBeCloseTo(100, 5);
  });

  it('serializes points to an SVG attribute string', () => {
    expect(pointsAttr([{ x: 1, y: 2 }, { x: 3, y: 4 }])).toBe('1.00,2.00 3.00,4.00');
  });
});
