/** Pluggable 日程 view registry. A view = id + title + order + component. */
import type { ComponentType } from 'react';
import type { Action, Attribute, Milestone, Sprint } from '@/domain/types';

export interface ScheduleViewProps {
  actions: Action[];
  sprints: Sprint[];
  milestones: Milestone[];
  attributes: Attribute[];
}

export interface ScheduleViewDefinition {
  id: string;
  title: string;
  order: number;
  component: ComponentType<ScheduleViewProps>;
}

export class ScheduleViewRegistry {
  private readonly views = new Map<string, ScheduleViewDefinition>();

  register(definition: ScheduleViewDefinition): void {
    if (this.views.has(definition.id)) {
      throw new Error(`日程视图已存在：${definition.id}`);
    }
    this.views.set(definition.id, definition);
  }

  unregister(id: string): void {
    this.views.delete(id);
  }

  get(id: string): ScheduleViewDefinition | undefined {
    return this.views.get(id);
  }

  /** Ordered by `order`, then id for stability. */
  list(): ScheduleViewDefinition[] {
    return [...this.views.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  }
}

export const scheduleViewRegistry = new ScheduleViewRegistry();
