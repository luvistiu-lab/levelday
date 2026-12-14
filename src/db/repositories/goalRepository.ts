/** 里程碑 & 冲刺 repositories with cascading soft-delete. */
import { db } from '../database';
import { EntityRepository, NotFoundError, type EntityPatch } from './baseRepository';
import { newMilestone, newSprint } from '../../domain/factories';
import type { LinkItem, Milestone, ReviewEntry, Sprint } from '../../domain/types';
import { uuid } from '../../utils/id';

export type GoalKind = 'milestone' | 'sprint';

class MilestoneRepository extends EntityRepository<Milestone> {
  constructor() {
    super(() => db.milestones, '里程碑');
  }

  async create(input: Parameters<typeof newMilestone>[0], now = Date.now()): Promise<Milestone> {
    return this.insert(newMilestone({ ...input, title: input.title.trim() }, now));
  }

  /** Soft-deletes the milestone, its sprints, and detaches those sprints' actions. */
  async remove(id: string, now = Date.now()): Promise<void> {
    await db.transaction('rw', db.milestones, db.sprints, db.actions, async () => {
      await this.softDelete(id, now);
      const sprints = await sprintRepository.listBy('milestoneId', id);
      for (const s of sprints) await sprintRepository.remove(s.id, now);
    });
  }
}

class SprintRepository extends EntityRepository<Sprint> {
  constructor() {
    super(() => db.sprints, '冲刺');
  }

  /** A Sprint must belong to an existing (non-deleted) Milestone. */
  async create(input: Parameters<typeof newSprint>[0], now = Date.now()): Promise<Sprint> {
    return db.transaction('rw', db.milestones, db.sprints, async () => {
      const parent = await milestoneRepository.get(input.milestoneId);
      if (!parent) throw new NotFoundError('里程碑', input.milestoneId);
      return this.insert(newSprint({ ...input, title: input.title.trim() }, now));
    });
  }

  async update(id: string, patch: EntityPatch<Sprint>, now = Date.now()): Promise<Sprint> {
    return db.transaction('rw', db.milestones, db.sprints, async () => {
      if (patch.milestoneId !== undefined) {
        const parent = await milestoneRepository.get(patch.milestoneId);
        if (!parent) throw new NotFoundError('里程碑', patch.milestoneId);
      }
      return super.update(id, patch, now);
    });
  }

  /** Soft-deletes the sprint; its actions survive as independent actions. */
  async remove(id: string, now = Date.now()): Promise<void> {
    await db.transaction('rw', db.sprints, db.actions, async () => {
      await this.softDelete(id, now);
      const actions = await db.actions.where('sprintId').equals(id).toArray();
      for (const a of actions) {
        if (a.deletedAt === null) await db.actions.put({ ...a, sprintId: null, updatedAt: now });
      }
    });
  }
}

export const milestoneRepository = new MilestoneRepository();
export const sprintRepository = new SprintRepository();

function goalRepo(kind: GoalKind): EntityRepository<Milestone> | EntityRepository<Sprint> {
  return kind === 'milestone' ? milestoneRepository : sprintRepository;
}

/* ---------- detail-page helpers shared by both goal kinds ---------- */

export async function addGoalLink(kind: GoalKind, id: string, link: Omit<LinkItem, 'id'>): Promise<void> {
  const repo = goalRepo(kind);
  const goal = await repo.getOrThrow(id);
  await repo.update(id, { links: [...goal.links, { ...link, id: uuid() }] });
}

export async function removeGoalLink(kind: GoalKind, id: string, linkId: string): Promise<void> {
  const repo = goalRepo(kind);
  const goal = await repo.getOrThrow(id);
  await repo.update(id, { links: goal.links.filter((l) => l.id !== linkId) });
}

export async function addGoalReview(kind: GoalKind, id: string, content: string, now = Date.now()): Promise<void> {
  const repo = goalRepo(kind);
  const goal = await repo.getOrThrow(id);
  const entry: ReviewEntry = { id: uuid(), content, createdAt: now };
  await repo.update(id, { reviews: [entry, ...goal.reviews] }, now);
}

export async function removeGoalReview(kind: GoalKind, id: string, reviewId: string): Promise<void> {
  const repo = goalRepo(kind);
  const goal = await repo.getOrThrow(id);
  await repo.update(id, { reviews: goal.reviews.filter((r) => r.id !== reviewId) });
}

export async function updateGoalNotes(kind: GoalKind, id: string, notes: string): Promise<void> {
  await goalRepo(kind).update(id, { notes });
}
