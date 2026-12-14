import { describe, expect, it } from 'vitest';
import { buildAnthropicRequest, AnthropicParser } from './anthropic';
import { buildGeminiRequest, GeminiParser } from './gemini';
import { buildOpenAIRequest, OpenAIParser } from './openai';
import { SSEDecoder } from './shared';
import type { LLMRequest } from './types';

const config = { baseUrl: 'https://api.test/v1', apiKey: 'sk-test', model: 'test-model' };

const request: LLMRequest = {
  messages: [
    { role: 'system', content: '你是导师' },
    { role: 'user', content: '拆解目标' },
  ],
  tools: [{ name: 'query_actions', description: '查询行动', parameters: { type: 'object', properties: {} } }],
};

function sse(events: unknown[]): string {
  return events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
}

function collect(parser: { push(d: string): unknown[]; finish(): unknown[] }, raw: string) {
  const decoder = new SSEDecoder();
  const out: unknown[] = [];
  for (const payload of decoder.push(raw)) out.push(...parser.push(payload));
  out.push(...parser.finish());
  return out;
}

describe('OpenAI adapter', () => {
  it('builds a chat completions request with bearer auth and tools', () => {
    const built = buildOpenAIRequest(config, request);
    expect(built.url).toBe('https://api.test/v1/chat/completions');
    expect(built.headers.Authorization).toBe('Bearer sk-test');
    const body = built.body as { model: string; messages: unknown[]; tools: unknown[] };
    expect(body.model).toBe('test-model');
    expect(body.messages).toHaveLength(2);
    expect(body.tools).toHaveLength(1);
  });

  it('maps assistant tool calls and tool results back into the wire format', () => {
    const built = buildOpenAIRequest(config, {
      messages: [
        { role: 'assistant', content: '', toolCalls: [{ id: 'c1', name: 'query_actions', arguments: { a: 1 } }] },
        { role: 'tool', content: '[]', toolCallId: 'c1', toolName: 'query_actions' },
      ],
    });
    const body = built.body as { messages: Array<Record<string, unknown>> };
    expect(body.messages[0].tool_calls).toBeDefined();
    expect(body.messages[1].role).toBe('tool');
    expect(body.messages[1].tool_call_id).toBe('c1');
  });

  it('parses text deltas and assembles streamed tool calls', () => {
    const raw = sse([
      { choices: [{ delta: { content: '好的' } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'query_actions', arguments: '{"sta' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'tus":"todo"}' } }] } }] },
      '[DONE]',
    ]);
    const events = collect(new OpenAIParser(), raw);
    const text = events.filter((e) => (e as { type: string }).type === 'text');
    expect(text).toHaveLength(1);
    const calls = events.filter((e) => (e as { type: string }).type === 'tool_call') as Array<{
      toolCall: { name: string; arguments: Record<string, unknown> };
    }>;
    expect(calls).toHaveLength(1);
    expect(calls[0].toolCall.name).toBe('query_actions');
    expect(calls[0].toolCall.arguments).toEqual({ status: 'todo' });
  });

  it('degrades gracefully on malformed chunks', () => {
    const events = new OpenAIParser().push('not-json');
    expect(events[0]).toMatchObject({ type: 'error' });
  });
});

describe('Gemini adapter', () => {
  it('builds streamGenerateContent url and body', () => {
    const built = buildGeminiRequest(config, request);
    expect(built.url).toContain(':streamGenerateContent');
    expect(built.url).toContain('key=sk-test');
    const body = built.body as { contents: unknown[]; systemInstruction: unknown; tools: unknown[] };
    expect(body.contents).toHaveLength(1);
    expect(body.systemInstruction).toBeDefined();
    expect(body.tools).toHaveLength(1);
  });

  it('parses text and functionCall parts', () => {
    const raw = sse([
      { candidates: [{ content: { parts: [{ text: '建议' }] } }] },
      { candidates: [{ content: { parts: [{ functionCall: { name: 'query_actions', args: { status: 'todo' } } }] } }] },
    ]);
    const events = collect(new GeminiParser(), raw);
    const text = events.filter((e) => (e as { type: string }).type === 'text');
    expect(text).toHaveLength(1);
    const calls = events.filter((e) => (e as { type: string }).type === 'tool_call') as Array<{
      toolCall: { name: string; arguments: Record<string, unknown> };
    }>;
    expect(calls[0].toolCall.name).toBe('query_actions');
    expect(calls[0].toolCall.arguments).toEqual({ status: 'todo' });
  });

  it('surfaces prompt blocking as an error', () => {
    const events = new GeminiParser().push(JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } }));
    expect(events[0]).toMatchObject({ type: 'error' });
  });
});

describe('Anthropic adapter', () => {
  it('builds messages request with api-key and version headers', () => {
    const built = buildAnthropicRequest(config, request);
    expect(built.url).toBe('https://api.test/v1/messages');
    expect(built.headers['x-api-key']).toBe('sk-test');
    expect(built.headers['anthropic-version']).toBe('2023-06-01');
    const body = built.body as { system: string; messages: unknown[]; tools: unknown[] };
    expect(body.system).toBe('你是导师');
    expect(body.messages).toHaveLength(1);
    expect(body.tools).toHaveLength(1);
  });

  it('parses text deltas and assembles tool_use input_json_delta', () => {
    const raw = sse([
      { type: 'content_block_start', content_block: { type: 'text' } },
      { type: 'content_block_delta', delta: { type: 'text_delta', text: '先看' } },
      { type: 'content_block_stop' },
      { type: 'content_block_start', content_block: { type: 'tool_use', id: 'tu_1', name: 'query_actions' } },
      { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '{"status":' } },
      { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: '"todo"}' } },
      { type: 'content_block_stop' },
      { type: 'message_stop' },
    ]);
    const events = collect(new AnthropicParser(), raw);
    const text = events.filter((e) => (e as { type: string }).type === 'text');
    expect(text).toHaveLength(1);
    const calls = events.filter((e) => (e as { type: string }).type === 'tool_call') as Array<{
      toolCall: { id: string; name: string; arguments: Record<string, unknown> };
    }>;
    expect(calls).toHaveLength(1);
    expect(calls[0].toolCall).toMatchObject({ id: 'tu_1', name: 'query_actions', arguments: { status: 'todo' } });
    expect(events.some((e) => (e as { type: string }).type === 'done')).toBe(true);
  });
});

describe('SSEDecoder', () => {
  it('splits chunks on newlines and only yields data payloads', () => {
    const decoder = new SSEDecoder();
    const first = decoder.push('event: x\ndata: {"a":1}\n\ndata: {"b"');
    expect(first).toEqual(['{"a":1}']);
    const second = decoder.push(':2}\n');
    expect(second).toEqual(['{"b":2}']);
  });
});
