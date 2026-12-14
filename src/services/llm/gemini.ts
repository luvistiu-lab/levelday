import type { BuiltRequest, LLMRequest, LLMStreamEvent, LLMToolCall, LLMToolDefinition, StreamParser } from './types';
import { asArray, asNumber, asRecord, asString } from './shared';

/** Google Gemini native streamGenerateContent request. */
export function buildGeminiRequest(
  config: { baseUrl: string; apiKey: string; model: string },
  request: LLMRequest,
): BuiltRequest {
  const base = config.baseUrl.replace(/\/+$/, '') || 'https://generativelanguage.googleapis.com';
  const url = `${base}/v1beta/models/${encodeURIComponent(config.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.apiKey)}`;

  const systemParts: string[] = [];
  const contents: Array<{ role: 'user' | 'model'; parts: unknown[] }> = [];
  for (const message of request.messages) {
    if (message.role === 'system') {
      systemParts.push(message.content);
      continue;
    }
    if (message.role === 'tool') {
      contents.push({
        role: 'user',
        parts: [{ functionResponse: { name: message.toolName ?? '', response: { result: message.content } } }],
      });
      continue;
    }
    if (message.role === 'assistant') {
      const parts: unknown[] = [];
      if (message.content) parts.push({ text: message.content });
      for (const call of message.toolCalls ?? []) {
        parts.push({ functionCall: { name: call.name, args: call.arguments } });
      }
      contents.push({ role: 'model', parts });
      continue;
    }
    contents.push({ role: 'user', parts: [{ text: message.content }] });
  }

  return {
    url,
    headers: { 'Content-Type': 'application/json' },
    body: {
      contents,
      ...(systemParts.length > 0 ? { systemInstruction: { parts: [{ text: systemParts.join('\n\n') }] } } : {}),
      ...(request.tools && request.tools.length > 0 ? { tools: [{ functionDeclarations: request.tools.map(toGeminiTool) }] } : {}),
      generationConfig: {
        temperature: request.temperature ?? 0.7,
        ...(request.maxTokens ? { maxOutputTokens: request.maxTokens } : {}),
      },
    },
  };
}

function toGeminiTool(tool: LLMToolDefinition) {
  return { name: tool.name, description: tool.description, parameters: tool.parameters };
}

/** Parses Gemini SSE candidates; functionCall parts arrive whole. */
export class GeminiParser implements StreamParser {
  private counter = 0;

  push(data: string): LLMStreamEvent[] {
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

    const feedback = asRecord(root.promptFeedback);
    if (feedback && asString(feedback.blockReason)) {
      return [{ type: 'error', error: `请求被拦截：${asString(feedback.blockReason)}` }];
    }

    const events: LLMStreamEvent[] = [];
    const candidate = asRecord(asArray(root.candidates)[0]);
    const content = candidate ? asRecord(candidate.content) : null;
    for (const raw of content ? asArray(content.parts) : []) {
      const part = asRecord(raw);
      if (!part) continue;
      const text = asString(part.text);
      if (text) events.push({ type: 'text', text });
      const call = asRecord(part.functionCall);
      if (call) {
        const name = asString(call.name) ?? '';
        const args = asRecord(call.args) ?? {};
        const toolCall: LLMToolCall = { id: `gemini_call_${this.counter++}`, name, arguments: args };
        events.push({ type: 'tool_call', toolCall });
      }
    }
    const finishReason = candidate ? asString(candidate.finishReason) : undefined;
    if (finishReason && events.length === 0) events.push({ type: 'done' });
    return events;
  }

  finish(): LLMStreamEvent[] {
    return [];
  }
}

/** Exposed for callers that need to read usage counters from a raw chunk. */
export function readGeminiUsage(data: string): number | undefined {
  const root = asRecord(JSON.parse(data) as unknown);
  const usage = root ? asRecord(root.usageMetadata) : null;
  return usage ? asNumber(usage.totalTokenCount) : undefined;
}
