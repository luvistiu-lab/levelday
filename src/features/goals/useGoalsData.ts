import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import type { Action, Attribute, Milestone, Sprint } from '@/domain/types';

export interface GoalsData {
  milestones: Milestone[];
  sprints: Sprint[];
  actions: Action[];
  attributes: Attribute[];
}

/** Live snapshot of all non-deleted 目标-related entities. */
export function useGoalsData(): GoalsData | undefined {
  return useLiveQuery(async () => {
    const [milestones, sprints, actions, attributes] = await Promise.all([
      db.milestones.filter((m) => m.deletedAt === null).toArray(),
      db.sprints.filter((s) => s.deletedAt === null).toArray(),
      db.actions.filter((a) => a.deletedAt === null).toArray(),
      db.attributes.filter((a) => a.deletedAt === null).toArray(),
    ]);
    return { milestones, sprints, actions, attributes };
  }, []);
}
