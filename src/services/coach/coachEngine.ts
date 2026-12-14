import { uuid } from '@/utils/id';
import type { CoachMessage, ProposalCard, SearchMode } from '@/domain/types';
import type { LLMProvider, LLMStreamEvent, LLMMessage } from '@/services/llm/types';
import type { SearchProvider } from '@/services/search/types';
import { safeSearch } from '@/services/search';
import { db } from '@/db/database';
import { milestoneRepository, sprintRepository } from '@/db/repositories/goalRepository';
import { actionRepository } from '@/db/repositories/actionRepository';
import { formatZodError } from '@/domain/schemas';
import { todayString } from '@/utils/date';
import { classifyTool, TOOL_DEFINITIONS, WRITE_TOOL_KIND, WRITE_TOOL_SCHEMAS, queryActionsArgs, webSearchArgs } from './tools';

export interface CoachEngineDeps {
  provider: LLMProvider;
  searchProvider?: SearchProvider | null;
  now?: () => number;
}

export interface ToolLogEntry {
  name: string;
  ok: boolean;
  kind: 'read' | 'write' | 'unknown';
  error?: string;
}

export interface CoachTurnResult {
  text: string;
  proposals: ProposalCard[];
  toolLog: ToolLogEntry[];
}

export interface RunTurnInput {
  history: CoachMessage[];
  userText: string;
  mode?: SearchMode;
  maxSteps?: number;
}

export function buildSystemPrompt(now: number = Date.now()): string {
  return [
    '你是 LevelDay 的目标导师，帮助用户把大目标拆成可执行的里程碑 → 冲刺 → 行动。',
    `今天是 ${todayString(now)}。`,
    '原则：',
    '1. 只读工具（query_*、get_flow_analytics、web_search）可自行调用获取上下文，直接根据结果继续推理。',
    '2. 任何创建/修改/删除都必须调用 propose_* 工具生成提案，由用户在界面确认后才会真正写入。绝不要声称已经写入。',
    '3. 拆解目标时遵循「里程碑 → 冲刺 → 行动」，行动要具体、可在一次专注内推进。',
    '4. 用简体中文，简洁，给出可执行的结构而非空泛鼓励。',
  ].join('\n');
}

/** Builds a ProposalCard from a validated write tool call; returns an error string on bad args. */
export function buildProposalCard(
  toolName: string,
  toolCallId: string,
  rawArgs: Record<string, unknown>,
): { ok: true; card: ProposalCard } | { ok: false; error: string } {
  const kind = WRITE_TOOL_KIND[toolName];
  if (!kind) return { ok: false, error: `未知写入工具：${toolName}` };
  const schema = WRITE_TOOL_SCHEMAS[toolName];
  if (!schema) return { ok: false, error: `缺少参数校验：${toolName}` };
  const parsed = schema.safeParse(rawArgs);
  if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
  return {
    ok: true,
    card: {
      id: uuid(),
      toolCallId,
      kind,
      payload: parsed.data as Record<string, unknown>,
      selected: true,
      status: 'pending',
    },
  };
}

/** Executes a read-only tool and returns its structured result. */
export async function executeReadTool(
  name: string,
  rawArgs: Record<string, unknown>,
  deps: { searchProvider?: SearchProvider | null } = {},
): Promise<unknown> {
  switch (name) {
    case 'query_milestones':
      return milestoneRepository.list();
    case 'query_sprints':
      return sprintRepository.list();
    case 'query_actions': {
      const args = queryActionsArgs.parse(rawArgs);
      const rows = await actionRepository.list();
      let filtered = rows;
      if (args.status) filtered = filtered.filter((a) => a.status === args.status);
      if (args.sprintId) filtered = filtered.filter((a) => a.sprintId === args.sprintId);
      return args.limit ? filtered.slice(0, args.limit) : filtered;
    }
    case 'get_flow_analytics':
      return getFlowAnalytics();
    case 'web_search': {
      const args = webSearchArgs.parse(rawArgs);
      return safeSearch(deps.searchProvider ?? null, args.query, { maxResults: args.maxResults ?? 5 });
    }
    default:
      throw new Error(`未知只读工具：${name}`);
  }
}

export async function getFlowAnalytics(): Promise<{
  totalSessions: number;
  completedSessions: number;
  abandonedSessions: number;
  effectiveSeconds: number;
  interruptionTags: Array<{ tag: string; count: number }>;
}> {
  const sessions = await db.focusSessions.filter((s) => s.deletedAt === null).toArray();
  const tagCounts = new Map<string, number>();
  let effectiveSeconds = 0;
  let completed = 0;
  let abandoned = 0;
  for (const s of sessions) {
    effectiveSeconds += s.effectiveSeconds;
    if (s.status === 'completed') completed += 1;
    if (s.status === 'abandoned') {
      abandoned += 1;
      for (const tag of s.interruptionTags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  return {
    totalSessions: sessions.length,
    completedSessions: completed,
    abandonedSessions: abandoned,
    effectiveSeconds,
    interruptionTags: [...tagCounts.entries()]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count),
  };
}

function toLLMMessage(message: CoachMessage): LLMMessage {
  return {
    role: message.role,
    content: message.content,
    toolCallId: message.toolCallId,
    toolName: message.toolName,
    toolCalls: message.toolCalls,
  };
}

/** Read/write-separated tool-calling engine. */
export class CoachEngine {
  private readonly provider: LLMProvider;
  private readonly searchProvider: SearchProvider | null;
  private readonly now: () => number;

  constructor(deps: CoachEngineDeps) {
    this.provider = deps.provider;
    this.searchProvider = deps.searchProvider ?? null;
    this.now = deps.now ?? (() => Date.now());
  }

  async run(input: RunTurnInput): Promise<CoachTurnResult> {
    const maxSteps = input.maxSteps ?? 6;
    const messages: LLMMessage[] = [
      { role: 'system', content: buildSystemPrompt(this.now()) },
      ...input.history.map(toLLMMessage),
    ];

    if (input.mode === 'force' && this.searchProvider) {
      const result = await safeSearch(this.searchProvider, input.userText, { maxResults: 5 });
      messages.push({ role: 'system', content: `联网检索结果（供参考）：${JSON.stringify(result)}` });
    }
    messages.push({ role: 'user', content: input.userText });

    const proposals: ProposalCard[] = [];
    const toolLog: ToolLogEntry[] = [];
    let text = '';

    for (let step = 0; step < maxSteps; step++) {
      const events: LLMStreamEvent[] = [];
      for await (const event of this.provider.stream({ messages, tools: TOOL_DEFINITIONS })) {
        events.push(event);
        if (event.type === 'error') break;
      }
      const stepText = events.map((e) => (e.type === 'text' ? e.text : '')).join('');
      text += stepText;
      const calls = events.filter((e): e is Extract<LLMStreamEvent, { type: 'tool_call' }> => e.type === 'tool_call');
      const errored = events.find((e) => e.type === 'error');
      if (errored && errored.type === 'error') {
        toolLog.push({ name: 'llm', ok: false, kind: 'unknown', error: errored.error });
        break;
      }
      if (calls.length === 0) break;

      messages.push({ role: 'assistant', content: stepText, toolCalls: calls.map((c) => c.toolCall) });

      for (const call of calls) {
        const kind = classifyTool(call.toolCall.name);
        try {
          if (kind === 'read') {
            const result = await executeReadTool(call.toolCall.name, call.toolCall.arguments, {
              searchProvider: this.searchProvider,
            });
            toolLog.push({ name: call.toolCall.name, ok: true, kind });
            messages.push({
              role: 'tool',
              content: JSON.stringify(result),
              toolCallId: call.toolCall.id,
              toolName: call.toolCall.name,
            });
          } else if (kind === 'write') {
            const built = buildProposalCard(call.toolCall.name, call.toolCall.id, call.toolCall.arguments);
            if (built.ok) {
              proposals.push(built.card);
              toolLog.push({ name: call.toolCall.name, ok: true, kind });
              messages.push({
                role: 'tool',
                content: '已生成提案，等待用户在界面确认后写入。',
                toolCallId: call.toolCall.id,
                toolName: call.toolCall.name,
              });
            } else {
              toolLog.push({ name: call.toolCall.name, ok: false, kind, error: built.error });
              messages.push({
                role: 'tool',
                content: `参数校验失败：${built.error}`,
                toolCallId: call.toolCall.id,
                toolName: call.toolCall.name,
              });
            }
          } else {
            toolLog.push({ name: call.toolCall.name, ok: false, kind: 'unknown' });
            messages.push({
              role: 'tool',
              content: '未知工具。',
              toolCallId: call.toolCall.id,
              toolName: call.toolCall.name,
            });
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : '工具执行失败';
          toolLog.push({ name: call.toolCall.name, ok: false, kind, error: message });
          messages.push({
            role: 'tool',
            content: `工具执行失败：${message}`,
            toolCallId: call.toolCall.id,
            toolName: call.toolCall.name,
          });
        }
      }
    }

    return { text, proposals, toolLog };
  }
}
