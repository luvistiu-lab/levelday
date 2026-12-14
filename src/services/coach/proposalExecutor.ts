import { z } from 'zod';
import type { ProposalCard } from '@/domain/types';
import { actionRepository } from '@/db/repositories/actionRepository';
import { milestoneRepository, sprintRepository, updateGoalNotes } from '@/db/repositories/goalRepository';
import { WRITE_TOOL_SCHEMAS } from './tools';

export interface ApplyResult {
  applied: number;
  skipped: number;
  failures: Array<{ id: string; error: string }>;
}

function getSchema(toolName: string): z.ZodTypeAny | null {
  return WRITE_TOOL_SCHEMAS[toolName] ?? null;
}

const TOOL_BY_KIND: Record<string, string> = {
  create_milestone: 'propose_create_milestone',
  create_sprint: 'propose_create_sprint',
  create_action: 'propose_create_action',
  update_action: 'propose_update_action',
  update_goal: 'propose_update_goal',
  delete_entity: 'propose_delete_entity',
};

async function applyOne(card: ProposalCard): Promise<void> {
  const toolName = TOOL_BY_KIND[card.kind];
  const schema = getSchema(toolName);
  if (!schema) throw new Error(`未知提案类型：${card.kind}`);
  const data = schema.parse(card.payload);

  switch (card.kind) {
    case 'create_milestone': {
      const input = z.object({ title: z.string(), description: z.string().optional(), dueDate: z.string().nullable().optional() }).parse(data);
      await milestoneRepository.create(input);
      return;
    }
    case 'create_sprint': {
      const input = z
        .object({ title: z.string(), milestoneId: z.string(), description: z.string().optional(), dueDate: z.string().nullable().optional() })
        .parse(data);
      await sprintRepository.create(input);
      return;
    }
    case 'create_action': {
      const input = z
        .object({
          title: z.string(),
          sprintId: z.string().nullable().optional(),
          attributeId: z.string().nullable().optional(),
          priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
          estimatedMinutes: z.number().int().positive().nullable().optional(),
          plannedDate: z.string().nullable().optional(),
          dueDate: z.string().nullable().optional(),
        })
        .parse(data);
      await actionRepository.create(input);
      return;
    }
    case 'update_action': {
      const input = z
        .object({
          id: z.string(),
          patch: z.object({
            title: z.string().optional(),
            priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
            estimatedMinutes: z.number().int().positive().nullable().optional(),
            plannedDate: z.string().nullable().optional(),
            dueDate: z.string().nullable().optional(),
            status: z.enum(['todo', 'in_progress', 'done']).optional(),
          }),
        })
        .parse(data);
      await actionRepository.update(input.id, input.patch);
      return;
    }
    case 'update_goal': {
      const input = z
        .object({
          kind: z.enum(['milestone', 'sprint']),
          id: z.string(),
          title: z.string().optional(),
          description: z.string().optional(),
          notes: z.string().optional(),
          dueDate: z.string().nullable().optional(),
        })
        .parse(data);
      const repo = input.kind === 'milestone' ? milestoneRepository : sprintRepository;
      const patch: Record<string, unknown> = {};
      if (input.title !== undefined) patch.title = input.title;
      if (input.description !== undefined) patch.description = input.description;
      if (input.dueDate !== undefined) patch.dueDate = input.dueDate;
      if (Object.keys(patch).length > 0) await repo.update(input.id, patch);
      if (input.notes !== undefined) await updateGoalNotes(input.kind, input.id, input.notes);
      return;
    }
    case 'delete_entity': {
      const input = z.object({ kind: z.enum(['milestone', 'sprint', 'action']), id: z.string() }).parse(data);
      if (input.kind === 'milestone') await milestoneRepository.remove(input.id);
      else if (input.kind === 'sprint') await sprintRepository.remove(input.id);
      else await actionRepository.remove(input.id);
      return;
    }
    default:
      throw new Error(`未知提案类型：${String(card.kind)}`);
  }
}

/** Applies selected, pending proposal cards; unselected ones are skipped, failures recorded. */
export async function applyProposals(cards: ProposalCard[]): Promise<ApplyResult> {
  const result: ApplyResult = { applied: 0, skipped: 0, failures: [] };
  for (const card of cards) {
    if (!card.selected || card.status !== 'pending') {
      result.skipped += 1;
      continue;
    }
    try {
      await applyOne(card);
      card.status = 'accepted';
      result.applied += 1;
    } catch (error) {
      card.status = 'failed';
      card.error = error instanceof Error ? error.message : '写入失败';
      result.failures.push({ id: card.id, error: card.error });
    }
  }
  return result;
}
