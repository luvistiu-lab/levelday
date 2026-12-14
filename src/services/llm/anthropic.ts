import type { BuiltRequest, LLMRequest, LLMStreamEvent, LLMToolCall, LLMToolDefinition, StreamParser } from './types';
import { asArray, asRecord, asString, parseJsonObject } from './shared';

/** Anthropic Messages API request (streaming, tool use). */
export function buildAnthropicRequest(
  config: { baseUrl: string; apiKey: string; model: string },
  request: LLMRequest,
): BuiltRequest {
  const trimmed = config.baseUrl.replace(/\/+$/, '') || 'https://api.anthropic.com';
  const base = trimmed.endsWith('/v1') ? trimmed : `${trimmed}/v1`;
  const url = `${base}/messages`;
  const systemParts: string[] = [];
  const messages: Array<{ role: 'user' | 'assistant'; content: unknown }> = [];

  for (const message of request.messages) {
    if (message.role === 'system') {
      systemParts.push(message.content);
      continue;
    }
    if (message.role === 'tool') {
      messages.push({
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: message.toolCallId ?? '', content: message.content }],
      });
      continue;
    }
    if (message.role === 'assistant') {
      const blocks: unknown[] = [];
      if (message.content) blocks.push({ type: 'text', text: message.content });
      for (const call of message.toolCalls ?? []) {
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input: call.arguments });
      }
      messages.push({ role: 'assistant', content: blocks.length > 0 ? blocks : [{ type: 'text', text: '' }] });
      continue;
    }
    messages.push({ role: 'user', content: [{ type: 'text', text: message.content }] });
  }

  return {
    url,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': config.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: {
      model: config.model,
      max_tokens: request.maxTokens ?? 4096,
      stream: true,
      temperature: request.temperature ?? 0.7,
      ...(systemParts.length > 0 ? { system: systemParts.join('\n\n') } : {}),
      messages,
      ...(request.tools && request.tools.length > 0 ? { tools: request.tools.map(toAnthropicTool) } : {}),
    },
  };
}

function toAnthropicTool(tool: LLMToolDefinition) {
  return { name: tool.name, description: tool.description, input_schema: tool.parameters };
}

/** Parses Anthropic SSE events, assembling input_json_delta tool arguments. */
export class AnthropicParser implements StreamParser {
  private current: { id: string; name: string; json: string } | null = null;
  private counter = 0;

  push(data: string): LLMStreamEvent[] {
    let parsed: unknown;
    try {
      parsed = JSON.parse(data);
    } catch {
      return [{ type: 'error', error: '无法解析的流式分片' }];
    }
    const event = asRecord(parsed);
    if (!event) return [{ type: 'error', error: '空的流式分片' }];
    const type = asString(event.type);

    if (type === 'error') {
      const err = asRecord(event.error);
      return [{ type: 'error', error: err ? asString(err.message) ?? '上游返回错误' : '上游返回错误' }];
    }
    if (type === 'message_stop') return [{ type: 'done' }];
    if (type === 'content_block_start') {
      const block = asRecord(event.content_block);
      if (block && asString(block.type) === 'tool_use') {
        this.current = { id: asString(block.id) ?? `anthropic_${this.counter++}`, name: asString(block.name) ?? '', json: '' };
      }
      return [];
    }
    if (type === 'content_block_delta') {
      const delta = asRecord(event.delta);
      if (!delta) return [];
      if (asString(delta.type) === 'text_delta') {
        const text = asString(delta.text);
        return text ? [{ type: 'text', text }] : [];
      }
      if (asString(delta.type) === 'input_json_delta' && this.current) {
        this.current.json += asString(delta.partial_json) ?? '';
      }
      return [];
    }
    if (type === 'content_block_stop') {
      const toolCall = this.flushCurrent();
      return toolCall ? [{ type: 'tool_call', toolCall }] : [];
    }
    return [];
  }

  finish(): LLMStreamEvent[] {
    const toolCall = this.flushCurrent();
    return toolCall ? [{ type: 'tool_call', toolCall }] : [];
  }

  private flushCurrent(): LLMToolCall | null {
    if (!this.current) return null;
    const call: LLMToolCall = {
      id: this.current.id,
      name: this.current.name,
      arguments: parseJsonObject(this.current.json),
    };
    this.current = null;
    return call;
  }
}

/** Some Anthropic implementations split text across multiple `text_delta` events — kept exported for debugging. */
export function collectAnthropicText(data: string): string {
  const event = asRecord(JSON.parse(data) as unknown);
  const delta = event ? asRecord(event.delta) : null;
  const text = delta ? asString(delta.text) : undefined;
  return text ?? '';
}

export const ANTHROPIC_EVENT_TYPES = [
  'message_start',
  'content_block_start',
  'content_block_delta',
  'content_block_stop',
  'message_delta',
  'message_stop',
] as const;

/** Merge ordered text deltas into one assistant string (used by the engine). */
export function joinText(events: readonly LLMStreamEvent[]): string {
  return events.map((e) => (e.type === 'text' ? e.text : '')).join('');
}

/** Utility: count tool calls in a batch of events. */
export function countToolCalls(events: readonly LLMStreamEvent[]): number {
  return events.reduce((n, e) => (e.type === 'tool_call' ? n + 1 : n), 0);
}

export function firstToolName(events: readonly LLMStreamEvent[]): string | undefined {
  for (const e of asArray(events)) {
    const ev = asRecord(e);
    if (ev && asString(ev.type) === 'tool_call') {
      const call = asRecord(ev.toolCall);
      if (call) return asString(call.name);
    }
  }
  return undefined;
}
