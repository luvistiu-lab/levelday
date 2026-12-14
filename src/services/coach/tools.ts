import { z } from 'zod';
import type { ProposalKind } from '@/domain/types';
import type { LLMToolDefinition } from '@/services/llm/types';

export const READ_TOOL_NAMES = [
  'query_milestones',
  'query_sprints',
  'query_actions',
  'get_flow_analytics',
  'web_search',
] as const;

export type ReadToolName = (typeof READ_TOOL_NAMES)[number];

/** Maps a write-tool name to the proposal kind it produces. */
export const WRITE_TOOL_KIND: Record<string, ProposalKind> = {
  propose_create_milestone: 'create_milestone',
  propose_create_sprint: 'create_sprint',
  propose_create_action: 'create_action',
  propose_update_action: 'update_action',
  propose_update_goal: 'update_goal',
  propose_delete_entity: 'delete_entity',
};

const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式须为 YYYY-MM-DD');
const priority = z.enum(['low', 'medium', 'high', 'urgent']);
const actionStatus = z.enum(['todo', 'in_progress', 'done']);
const entityKind = z.enum(['milestone', 'sprint', 'action']);
const goalKind = z.enum(['milestone', 'sprint']);

export const queryActionsArgs = z.object({
  status: actionStatus.optional(),
  sprintId: z.string().optional(),
  limit: z.number().int().positive().max(200).optional(),
});

export const webSearchArgs = z.object({
  query: z.string().min(1),
  maxResults: z.number().int().positive().max(10).optional(),
});

export const createMilestoneArgs = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  dueDate: dateString.nullable().optional(),
});

export const createSprintArgs = z.object({
  title: z.string().min(1),
  milestoneId: z.string().min(1),
  description: z.string().optional(),
  dueDate: dateString.nullable().optional(),
});

export const createActionArgs = z.object({
  title: z.string().min(1),
  sprintId: z.string().nullable().optional(),
  attributeId: z.string().nullable().optional(),
  priority: priority.optional(),
  estimatedMinutes: z.number().int().positive().max(1440).nullable().optional(),
  plannedDate: dateString.nullable().optional(),
  dueDate: dateString.nullable().optional(),
});

export const updateActionArgs = z.object({
  id: z.string().min(1),
  patch: z.object({
    title: z.string().min(1).optional(),
    priority: priority.optional(),
    estimatedMinutes: z.number().int().positive().max(1440).nullable().optional(),
    plannedDate: dateString.nullable().optional(),
    dueDate: dateString.nullable().optional(),
    status: actionStatus.optional(),
  }),
});

export const updateGoalArgs = z.object({
  kind: goalKind,
  id: z.string().min(1),
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  notes: z.string().optional(),
  dueDate: dateString.nullable().optional(),
});

export const deleteEntityArgs = z.object({
  kind: entityKind,
  id: z.string().min(1),
});

/** Zod schema for every write tool, keyed by tool name. */
export const WRITE_TOOL_SCHEMAS: Record<string, z.ZodTypeAny> = {
  propose_create_milestone: createMilestoneArgs,
  propose_create_sprint: createSprintArgs,
  propose_create_action: createActionArgs,
  propose_update_action: updateActionArgs,
  propose_update_goal: updateGoalArgs,
  propose_delete_entity: deleteEntityArgs,
};

const objectSchema = (properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

/** Tool definitions handed to the LLM (JSON Schema parameters). */
export const TOOL_DEFINITIONS: LLMToolDefinition[] = [
  {
    name: 'query_milestones',
    description: '只读：列出所有里程碑（含进度所需字段）。',
    parameters: objectSchema({}),
  },
  {
    name: 'query_sprints',
    description: '只读：列出冲刺，可按里程碑筛选。',
    parameters: objectSchema({ milestoneId: { type: 'string' } }),
  },
  {
    name: 'query_actions',
    description: '只读：列出行动，可按状态/冲刺筛选。',
    parameters: objectSchema({
      status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
      sprintId: { type: 'string' },
      limit: { type: 'number' },
    }),
  },
  {
    name: 'get_flow_analytics',
    description: '只读：心流专注统计（次数、有效总时长、中断原因分布）。',
    parameters: objectSchema({}),
  },
  {
    name: 'web_search',
    description: '只读：联网检索（仅当需要外部资料时调用）。',
    parameters: objectSchema({ query: { type: 'string' }, maxResults: { type: 'number' } }, ['query']),
  },
  {
    name: 'propose_create_milestone',
    description: '写入提案：创建里程碑。',
    parameters: objectSchema(
      { title: { type: 'string' }, description: { type: 'string' }, dueDate: { type: 'string' } },
      ['title'],
    ),
  },
  {
    name: 'propose_create_sprint',
    description: '写入提案：在指定里程碑下创建冲刺。',
    parameters: objectSchema(
      { title: { type: 'string' }, milestoneId: { type: 'string' }, description: { type: 'string' }, dueDate: { type: 'string' } },
      ['title', 'milestoneId'],
    ),
  },
  {
    name: 'propose_create_action',
    description: '写入提案：创建行动。',
    parameters: objectSchema({
      title: { type: 'string' },
      sprintId: { type: 'string' },
      attributeId: { type: 'string' },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      estimatedMinutes: { type: 'number' },
      plannedDate: { type: 'string' },
      dueDate: { type: 'string' },
    }, ['title']),
  },
  {
    name: 'propose_update_action',
    description: '写入提案：修改行动字段。',
    parameters: objectSchema(
      {
        id: { type: 'string' },
        patch: objectSchema({
          title: { type: 'string' },
          priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
          estimatedMinutes: { type: 'number' },
          plannedDate: { type: 'string' },
          dueDate: { type: 'string' },
          status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
        }),
      },
      ['id', 'patch'],
    ),
  },
  {
    name: 'propose_update_goal',
    description: '写入提案：修改里程碑或冲刺（标题/描述/截止/笔记）。',
    parameters: objectSchema(
      {
        kind: { type: 'string', enum: ['milestone', 'sprint'] },
        id: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        notes: { type: 'string' },
        dueDate: { type: 'string' },
      },
      ['kind', 'id'],
    ),
  },
  {
    name: 'propose_delete_entity',
    description: '写入提案：软删除里程碑/冲刺/行动。',
    parameters: objectSchema({ kind: { type: 'string', enum: ['milestone', 'sprint', 'action'] }, id: { type: 'string' } }, [
      'kind',
      'id',
    ]),
  },
];

export function classifyTool(name: string): 'read' | 'write' | 'unknown' {
  if ((READ_TOOL_NAMES as readonly string[]).includes(name)) return 'read';
  if (name in WRITE_TOOL_KIND) return 'write';
  return 'unknown';
}
