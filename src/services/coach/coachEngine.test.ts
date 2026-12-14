import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/db/database';
import { actionRepository } from '@/db/repositories/actionRepository';
import { milestoneRepository, sprintRepository } from '@/db/repositories/goalRepository';
import type { LLMProvider, LLMStreamEvent } from '@/services/llm/types';
import { classifyTool } from './tools';
import {
  buildProposalCard,
  CoachEngine,
  executeReadTool,
  type CoachTurnResult,
} from './coachEngine';
import { applyProposals } from './proposalExecutor';

async function clearAll() {
  await Promise.all([
    db.milestones.clear(),
    db.sprints.clear(),
    db.actions.clear(),
    db.focusSessions.clear(),
    db.attributes.clear(),
    db.achievements.clear(),
    db.aiConversations.clear(),
    db.settings.clear(),
  ]);
}

class MockProvider implements LLMProvider {
  readonly protocol = 'openai' as const;
  constructor(private readonly events: LLMStreamEvent[]) {}
  async *stream(): AsyncIterable<LLMStreamEvent> {
    for (const event of this.events) yield event;
  }
}

describe('coach tool classification', () => {
  it('separates read, write and unknown tools', () => {
    expect(classifyTool('query_actions')).toBe('read');
    expect(classifyTool('web_search')).toBe('read');
    expect(classifyTool('propose_create_action')).toBe('write');
    expect(classifyTool('drop_database')).toBe('unknown');
  });
});

describe('buildProposalCard', () => {
  it('validates and builds a pending selected card', () => {
    const built = buildProposalCard('propose_create_action', 'call_1', { title: '写周报', priority: 'high' });
    expect(built.ok).toBe(true);
    if (built.ok) {
      expect(built.card).toMatchObject({ kind: 'create_action', status: 'pending', selected: true, toolCallId: 'call_1' });
    }
  });

  it('rejects invalid arguments without building a card', () => {
    const built = buildProposalCard('propose_create_action', 'call_2', { priority: 'high' });
    expect(built.ok).toBe(false);
    if (!built.ok) expect(built.error.length).toBeGreaterThan(0);
  });
});

describe('executeReadTool', () => {
  it('queries actions without writing', async () => {
    const a = await actionRepository.create({ title: '任务A' });
    const rows = (await executeReadTool('query_actions', {})) as Array<{ title: string }>;
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toBe('任务A');
    expect(a.id).toBeTruthy();
    expect(await db.actions.count()).toBe(1);
  });

  it('computes flow analytics and interruption tag frequency', async () => {
    const now = Date.now();
    await db.focusSessions.bulkPut([
      { id: 'f1', mode: 'countdown', actionId: null, startedAt: now, endedAt: now + 600000, plannedSeconds: 600, elapsedSeconds: 600, effectiveSeconds: 600, status: 'completed', interruptionTags: [], interruptionNote: '', awardedExp: 20, awardedAttributeId: null, createdAt: now, updatedAt: now, deletedAt: null },
      { id: 'f2', mode: 'countdown', actionId: null, startedAt: now, endedAt: now + 120000, plannedSeconds: 600, elapsedSeconds: 120, effectiveSeconds: 0, status: 'abandoned', interruptionTags: ['手机消息'], interruptionNote: '', awardedExp: 0, awardedAttributeId: null, createdAt: now, updatedAt: now, deletedAt: null },
    ]);
    const analytics = (await executeReadTool('get_flow_analytics', {})) as {
      totalSessions: number;
      completedSessions: number;
      abandonedSessions: number;
      effectiveSeconds: number;
      interruptionTags: Array<{ tag: string; count: number }>;
    };
    expect(analytics).toMatchObject({ totalSessions: 2, completedSessions: 1, abandonedSessions: 1, effectiveSeconds: 600 });
    expect(analytics.interruptionTags[0]).toEqual({ tag: '手机消息', count: 1 });
  });
});

describe('applyProposals', () => {
  it('writes a selected pending card into the database', async () => {
    const built = buildProposalCard('propose_create_action', 'c1', { title: '新行动' });
    if (!built.ok) throw new Error('card build failed');
    const result = await applyProposals([built.card]);
    expect(result.applied).toBe(1);
    expect(built.card.status).toBe('accepted');
    expect(await db.actions.count()).toBe(1);
  });

  it('does not touch the database for unselected proposals', async () => {
    const built = buildProposalCard('propose_create_action', 'c2', { title: '被拒绝' });
    if (!built.ok) throw new Error('card build failed');
    built.card.selected = false;
    const result = await applyProposals([built.card]);
    expect(result.applied).toBe(0);
    expect(result.skipped).toBe(1);
    expect(await db.actions.count()).toBe(0);
  });

  it('creates a sprint under an existing milestone', async () => {
    const milestone = await milestoneRepository.create({ title: '里程碑1' });
    const built = buildProposalCard('propose_create_sprint', 'c3', { title: '冲刺1', milestoneId: milestone.id });
    if (!built.ok) throw new Error('card build failed');
    await applyProposals([built.card]);
    const sprints = await sprintRepository.list();
    expect(sprints).toHaveLength(1);
    expect(sprints[0].milestoneId).toBe(milestone.id);
  });

  it('records failure when payload cannot be applied', async () => {
    const built = buildProposalCard('propose_create_sprint', 'c4', { title: '孤立冲刺', milestoneId: 'missing' });
    if (!built.ok) throw new Error('card build failed');
    const result = await applyProposals([built.card]);
    expect(result.applied).toBe(0);
    expect(result.failures).toHaveLength(1);
    expect(built.card.status).toBe('failed');
  });
});

describe('CoachEngine.run', () => {
  it('intercepts a write tool call into a proposal without writing to the database', async () => {
    const provider = new MockProvider([
      { type: 'text', text: '好的，我来拆解。' },
      { type: 'tool_call', toolCall: { id: 'call_x', name: 'propose_create_action', arguments: { title: '读一章书' } } },
      { type: 'done' },
    ]);
    const engine = new CoachEngine({ provider });
    const result: CoachTurnResult = await engine.run({ history: [], userText: '帮我拆一个目标', mode: 'off', maxSteps: 1 });
    expect(result.text).toContain('好的');
    expect(result.proposals).toHaveLength(1);
    expect(result.proposals[0].kind).toBe('create_action');
    expect(await db.actions.count()).toBe(0);
  });

  it('silently executes a read tool and reports it in the log', async () => {
    await actionRepository.create({ title: '已有行动' });
    const provider = new MockProvider([
      { type: 'tool_call', toolCall: { id: 'call_q', name: 'query_actions', arguments: {} } },
      { type: 'done' },
    ]);
    const engine = new CoachEngine({ provider });
    const result = await engine.run({ history: [], userText: '现在有什么待办', mode: 'off', maxSteps: 1 });
    expect(result.toolLog[0]).toMatchObject({ name: 'query_actions', ok: true, kind: 'read' });
    expect(result.proposals).toHaveLength(0);
  });
});

beforeEach(async () => {
  await clearAll();
});
