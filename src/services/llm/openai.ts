import type {
  BuiltRequest,
  LLMRequest,
  LLMStreamEvent,
  LLMToolCall,
  LLMToolDefinition,
  StreamParser,
} from './types';
import { asArray, asRecord, asString, parseJsonObject } from './shared';

/** OpenAI-compatible chat completion request. */
export function buildOpenAIRequest(
  config: { baseUrl: string; apiKey: string; model: string },
  request: LLMRequest,
): BuiltRequest {
  const url = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const messages = request.messages.map((m) => {
    if (m.role === 'tool') {
      return { role: 'tool', tool_call_id: m.toolCallId ?? '', content: m.content };
    }
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
      return {
        role: 'assistant',
        content: m.content,
        tool_calls: m.toolCalls.map((call) => ({
          id: call.id,
          type: 'function',
          function: { name: call.name, arguments: JSON.stringify(call.arguments) },
        })),
      };
    }
    return { role: m.role, content: m.content };
  });
  return {
    url,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: {
      model: config.model,
      stream: true,
      temperature: request.temperature ?? 0.7,
      messages,
      ...(request.tools && request.tools.length > 0
        ? { tools: request.tools.map(toOpenAITool), tool_choice: 'auto' }
        : {}),
    },
  };
}

function toOpenAITool(tool: LLMToolDefinition) {
  return { type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.parameters } };
}

/** Parses OpenAI SSE deltas, assembling streamed tool calls by index. */
export class OpenAIParser implements StreamParser {
  private readonly pending = new Map<number, { id: string; name: string; args: string }>();
  private finished = false;

  push(data: string): LLMStreamEvent[] {
    if (data.trim() === '[DONE]') {
      this.finished = true;
      // The stream terminates here, so flush any assembled tool calls before done.
      return [...this.pendingEvents(), { type: 'done' }];
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      return [{ type: 'error', error: '无法解析的流式分片' }];
    }
    const root = asRecord(parsed);
    if (!root) return [{ type: 'error', error: '空的流式分片' }];
    const err = asRecord(root.error);
    if (err) return [{ type: 'error', error: asString(err.message) ?? '上游返回错误' }];

    const events: LLMStreamEvent[] = [];
    const choice = asRecord(asArray(root.choices)[0]);
    const delta = choice ? asRecord(choice.delta) : null;
    if (delta) {
      const text = asString(delta.content);
      if (text) events.push({ type: 'text', text });
      for (const raw of asArray(delta.tool_calls)) {
        const tc = asRecord(raw);
        if (!tc) continue;
        const index = typeof tc.index === 'number' ? tc.index : 0;
        const current = this.pending.get(index) ?? { id: '', name: '', args: '' };
        const id = asString(tc.id);
        if (id) current.id = id;
        const fn = asRecord(tc.function);
        if (fn) {
          const name = asString(fn.name);
          const args = asString(fn.arguments);
          if (name) current.name += name;
          if (args) current.args += args;
        }
        this.pending.set(index, current);
      }
    }
    return events;
  }

  finish(): LLMStreamEvent[] {
    if (this.finished) return [];
    return this.pendingEvents();
  }

  private pendingEvents(): LLMStreamEvent[] {
    const events: LLMStreamEvent[] = [];
    for (const [index, call] of this.pending) {
      events.push({ type: 'tool_call', toolCall: toToolCall(call.id, call.name, call.args, index) });
    }
    return events;
  }
}

function toToolCall(id: string, name: string, args: string, index: number): LLMToolCall {
  return { id: id || `call_${index}`, name, arguments: parseJsonObject(args) };
}
