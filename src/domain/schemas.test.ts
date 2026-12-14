import { describe, expect, it } from 'vitest';
import {
  ActionSchema,
  AppSettingsSchema,
  CreateActionArgsSchema,
  CreateSprintArgsSchema,
  DeleteEntityArgsSchema,
  formatZodError,
  MilestoneSchema,
  SnapshotSchema,
  SNAPSHOT_SCHEMA_VERSION,
} from './schemas';
import { createDefaultSettings, newAction, newMilestone } from './factories';

describe('entity schemas', () => {
  it('accept factory-produced entities', () => {
    expect(ActionSchema.safeParse(newAction({ title: 'x' })).success).toBe(true);
    expect(MilestoneSchema.safeParse(newMilestone({ title: 'm' })).success).toBe(true);
    expect(AppSettingsSchema.safeParse(createDefaultSettings()).success).toBe(true);
  });
  it('reject invalid fields', () => {
    expect(ActionSchema.safeParse({ ...newAction({ title: 'x' }), priority: 'mega' }).success).toBe(false);
    expect(ActionSchema.safeParse({ ...newAction({ title: 'x' }), dueDate: '2026-02-30' }).success).toBe(false);
    expect(ActionSchema.safeParse({ ...newAction({ title: '' }) }).success).toBe(false);
    expect(ActionSchema.safeParse({ ...newAction({ title: 'x' }), awardedExp: -1 }).success).toBe(false);
  });
});

describe('SnapshotSchema', () => {
  const valid = {
    app: 'LevelDay',
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    exportedAt: 1,
    includesSecrets: false,
    data: {
      milestones: [newMilestone({ title: 'm' })],
      sprints: [],
      actions: [newAction({ title: 'a' })],
      focusSessions: [],
      attributes: [],
      achievements: [],
      aiConversations: [],
      settings: [createDefaultSettings()],
    },
  };
  it('accepts a valid snapshot', () => {
    expect(SnapshotSchema.safeParse(valid).success).toBe(true);
  });
  it('rejects wrong version or app', () => {
    expect(SnapshotSchema.safeParse({ ...valid, schemaVersion: 99 }).success).toBe(false);
    expect(SnapshotSchema.safeParse({ ...valid, app: 'Other' }).success).toBe(false);
  });
  it('rejects missing tables', () => {
    const { actions: _a, ...rest } = valid.data;
    expect(SnapshotSchema.safeParse({ ...valid, data: rest }).success).toBe(false);
  });
});

describe('coach tool arg schemas', () => {
  it('validate create action', () => {
    expect(CreateActionArgsSchema.safeParse({ title: 'Read', priority: 'high', estimatedMinutes: 30 }).success).toBe(true);
    expect(CreateActionArgsSchema.safeParse({ title: '' }).success).toBe(false);
    expect(CreateActionArgsSchema.safeParse({ title: 'a', plannedDate: 'tomorrow' }).success).toBe(false);
  });
  it('sprint requires milestoneId', () => {
    expect(CreateSprintArgsSchema.safeParse({ title: 's' }).success).toBe(false);
  });
  it('delete requires valid entity type', () => {
    expect(DeleteEntityArgsSchema.safeParse({ entityType: 'user', id: '1' }).success).toBe(false);
  });
  it('formatZodError is readable and truncates', () => {
    const r = ActionSchema.safeParse({});
    expect(r.success).toBe(false);
    if (!r.success) {
      const msg = formatZodError(r.error, 2);
      expect(msg).toContain('id');
      expect(msg).toMatch(/等共 \d+ 处问题/);
    }
  });
});
