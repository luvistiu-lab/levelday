import { describe, expect, it } from 'vitest';
import { formatClock } from './format';

describe('formatClock', () => {
  it('formats sub-hour durations as m:ss', () => {
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(599_000)).toBe('9:59');
  });

  it('formats hour+ durations as h:mm:ss', () => {
    expect(formatClock(3_661_000)).toBe('1:01:01');
  });

  it('clamps negatives to zero', () => {
    expect(formatClock(-5000)).toBe('0:00');
  });
});
