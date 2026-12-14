import { describe, expect, it } from 'vitest';
import { ScheduleViewRegistry, type ScheduleViewDefinition } from './viewRegistry';

function view(id: string, order: number): ScheduleViewDefinition {
  return { id, title: id, order, component: () => null };
}

describe('ScheduleViewRegistry（可插拔视图注册）', () => {
  it('registers and lists views ordered by order then id', () => {
    const registry = new ScheduleViewRegistry();
    registry.register(view('b', 2));
    registry.register(view('a', 1));
    registry.register(view('c', 2));
    expect(registry.list().map((v) => v.id)).toEqual(['a', 'b', 'c']);
  });

  it('rejects duplicate ids', () => {
    const registry = new ScheduleViewRegistry();
    registry.register(view('today', 1));
    expect(() => registry.register(view('today', 2))).toThrow(/已存在/);
  });

  it('unregisters and gets individual views', () => {
    const registry = new ScheduleViewRegistry();
    registry.register(view('today', 1));
    expect(registry.get('today')?.title).toBe('today');
    registry.unregister('today');
    expect(registry.get('today')).toBeUndefined();
    expect(registry.list()).toHaveLength(0);
  });
});
