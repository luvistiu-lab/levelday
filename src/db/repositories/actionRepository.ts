/** 行动 repository: CRUD + completion with exact EXP grant / rollback. */
import { db } from '../database';
import { EntityRepository, NotFoundError, type EntityPatch } from './baseRepository';
import { applyExp, PROGRESSION_TABLES, unlockAchievements, type ExpResult } from './progressionRepository';
import { newAction } from '../../domain/factories';
import { calculateActionExp } from '../../domain/gamification';
import type { Action, ActionStatus } from '../../domain/types';

export interface CompletionResult extends ExpResult {
  action: Action;
}

class ActionRepository extends EntityRepository<Action> {
  constructor() {
    super(() => db.actions, '行动');
  }

  private async assertRefs(sprintId: string | null | undefined, attributeId: string | null | undefined) {
    if (sprintId) {
      const s = await db.sprints.get(sprintId);
      if (!s || s.deletedAt !== null) throw new NotFoundError('冲刺', sprintId);
    }
    if (attributeId) {
      const a = await db.attributes.get(attributeId);
      if (!a || a.deletedAt !== null) throw new NotFoundError('能力维度', attributeId);
    }
  }

  async create(input: Parameters<typeof newAction>[0], now = Date.now()): Promise<Action> {
    return db.transaction('rw', db.actions, db.sprints, db.attributes, async () => {
      await this.assertRefs(input.sprintId, input.attributeId);
      const status = input.status === 'done' ? 'todo' : input.status;
      // New actions never start as done: completion must go through `complete` for EXP.
      return this.insert(newAction({ ...input, title: input.title.trim(), status }, now));
    });
  }

  /** Generic field update. Status changes to/from `done` are routed through complete/uncomplete. */
  async update(id: string, patch: EntityPatch<Action>, now = Date.now()): Promise<Action> {
    return db.transaction('rw', [...PROGRESSION_TABLES], async () => {
      const { status, awardedExp: _a, awardedAttributeId: _b, completedAt: _c, ...rest } = patch;
      await this.assertRefs(rest.sprintId, rest.attributeId);
      let current = await super.update(id, rest, now);
      if (status && status !== current.status) {
        current = (await this.setStatus(id, status, now)).action;
      }
      return current;
    });
  }

  async setStatus(id: string, status: ActionStatus, now = Date.now()): Promise<{ action: Action; exp: ExpResult | null }> {
    return db.transaction('rw', [...PROGRESSION_TABLES], async () => {
      const current = await this.getOrThrow(id);
      if (status === current.status) return { action: current, exp: null };
      if (status === 'done') {
        const r = await this.complete(id, now);
        return { action: r.action, exp: r };
      }
      if (current.status === 'done') {
        const r = await this.uncomplete(id, status, now);
        return { action: r.action, exp: r };
      }
      return { action: await super.update(id, { status }, now), exp: null };
    });
  }

  /** Marks done and grants EXP to profile and bound attribute. Idempotent. */
  async complete(id: string, now = Date.now()): Promise<CompletionResult> {
    return db.transaction('rw', [...PROGRESSION_TABLES], async () => {
      const action = await this.getOrThrow(id);
      if (action.status === 'done') {
        return {
          action,
          delta: 0,
          totalExp: 0,
          levelBefore: 0,
          levelAfter: 0,
          leveledUp: false,
          newAchievements: [],
        };
      }
      const exp = calculateActionExp(action);
      const attr = action.attributeId ? await db.attributes.get(action.attributeId) : undefined;
      const attributeId = attr && attr.deletedAt === null ? attr.id : null;
      const next: Action = {
        ...action,
        status: 'done',
        completedAt: now,
        awardedExp: exp,
        awardedAttributeId: attributeId,
        updatedAt: now,
      };
      await db.actions.put(next);
      const r = await applyExp(exp, attributeId, { now, markActive: true });
      const newAchievements = await unlockAchievements(now);
      return { action: next, ...r, newAchievements };
    });
  }

  /** Reverts completion, deducting exactly the awarded EXP from profile and attribute (floor 0). */
  async uncomplete(id: string, nextStatus: Exclude<ActionStatus, 'done'> = 'todo', now = Date.now()): Promise<CompletionResult> {
    return db.transaction('rw', [...PROGRESSION_TABLES], async () => {
      const action = await this.getOrThrow(id);
      if (action.status !== 'done') {
        return { action, delta: 0, totalExp: 0, levelBefore: 0, levelAfter: 0, leveledUp: false, newAchievements: [] };
      }
      const delta = -action.awardedExp;
      const r = await applyExp(delta, action.awardedAttributeId, { now });
      const next: Action = {
        ...action,
        status: nextStatus,
        completedAt: null,
        awardedExp: 0,
        awardedAttributeId: null,
        updatedAt: now,
      };
      await db.actions.put(next);
      return { action: next, ...r, newAchievements: [] };
    });
  }

  async toggleFocus(id: string, now = Date.now()): Promise<Action> {
    const a = await this.getOrThrow(id);
    return super.update(id, { isFocus: !a.isFocus }, now);
  }

  /** Soft delete. Earned EXP is kept (no punishment, deleting is just tidying up). */
  async remove(id: string, now = Date.now()): Promise<void> {
    await this.softDelete(id, now);
  }
}

export const actionRepository = new ActionRepository();
