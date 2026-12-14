/**
 * Progression (EXP / level / streak / achievements) transactional helpers.
 * All functions must be called inside a Dexie transaction that includes
 * PROGRESSION_TABLES (they open nested transactions themselves for safety).
 */
import { db } from '../database';
import {
  computeExpChange,
  evaluateAchievements,
  levelFromExp,
  recordActivity,
  type GrowthStats,
} from '../../domain/gamification';
import { isMilestoneComplete, isSprintComplete } from '../../domain/progress';
import { createDefaultSettings } from '../../domain/factories';
import { SETTINGS_ID } from '../../domain/types';
import { todayString } from '../../utils/date';
import { uuid } from '../../utils/id';

export const PROGRESSION_TABLES = [
  db.settings,
  db.attributes,
  db.achievements,
  db.actions,
  db.sprints,
  db.milestones,
  db.focusSessions,
];

export interface ExpResult {
  delta: number;
  totalExp: number;
  levelBefore: number;
  levelAfter: number;
  leveledUp: boolean;
  newAchievements: string[];
}

/**
 * Apply an EXP delta to profile and (optionally) an attribute, clamping at 0.
 * `markActive` records streak activity for today.
 */
export async function applyExp(
  delta: number,
  attributeId: string | null,
  options: { now?: number; markActive?: boolean } = {},
): Promise<Omit<ExpResult, 'newAchievements'>> {
  const now = options.now ?? Date.now();
  return db.transaction('rw', db.settings, db.attributes, async () => {
    const settings = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings(now);
    let attrExp: number | null = null;
    const attribute = attributeId ? await db.attributes.get(attributeId) : undefined;
    if (attribute) attrExp = attribute.exp;
    const change = computeExpChange(settings.profile.totalExp, attrExp, delta);
    const streak = options.markActive
      ? recordActivity(settings.profile.streak, todayString(now))
      : settings.profile.streak;
    await db.settings.put({
      ...settings,
      profile: { totalExp: change.totalExp, streak },
      updatedAt: now,
    });
    if (attribute && change.attributeExp !== null) {
      await db.attributes.put({ ...attribute, exp: change.attributeExp, updatedAt: now });
    }
    return {
      delta,
      totalExp: change.totalExp,
      levelBefore: change.levelBefore,
      levelAfter: change.levelAfter,
      leveledUp: change.leveledUp,
    };
  });
}

export async function computeGrowthStats(): Promise<GrowthStats> {
  const [actions, sprints, milestones, sessions, settings] = await Promise.all([
    db.actions.filter((a) => a.deletedAt === null).toArray(),
    db.sprints.filter((s) => s.deletedAt === null).toArray(),
    db.milestones.filter((m) => m.deletedAt === null).toArray(),
    db.focusSessions.filter((f) => f.deletedAt === null).toArray(),
    db.settings.get(SETTINGS_ID),
  ]);
  const effective = sessions.filter((s) => s.effectiveSeconds > 0);
  return {
    completedActions: actions.filter((a) => a.status === 'done').length,
    completedFlows: effective.length,
    totalFocusSeconds: effective.reduce((sum, s) => sum + s.effectiveSeconds, 0),
    bestStreak: settings?.profile.streak.best ?? 0,
    completedSprints: sprints.filter((s) => isSprintComplete(s.id, actions)).length,
    completedMilestones: milestones.filter((m) => isMilestoneComplete(m.id, sprints, actions)).length,
    level: levelFromExp(settings?.profile.totalExp ?? 0).level,
  };
}

/** Evaluates and persists newly unlocked achievements; returns their badge ids. */
export async function unlockAchievements(now = Date.now()): Promise<string[]> {
  return db.transaction('rw', PROGRESSION_TABLES, async () => {
    const stats = await computeGrowthStats();
    const unlocked = await db.achievements.toArray();
    const fresh = evaluateAchievements(
      stats,
      new Set(unlocked.map((a) => a.badgeId)),
    );
    for (const badgeId of fresh) {
      await db.achievements.add({
        id: uuid(),
        badgeId,
        unlockedAt: now,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    }
    return fresh;
  });
}
