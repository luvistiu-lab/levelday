import type { LLMProtocol } from '@/domain/types';
import type { BuiltRequest, LLMProvider, LLMRequest, LLMStreamEvent, StreamParser } from './types';
import { SSEDecoder } from './shared';
import { buildOpenAIRequest, OpenAIParser } from './openai';
import { buildGeminiRequest, GeminiParser } from './gemini';
import { buildAnthropicRequest, AnthropicParser } from './anthropic';

export type { LLMProvider, LLMRequest, LLMStreamEvent, LLMToolCall, LLMToolDefinition, LLMMessage } from './types';
export { buildOpenAIRequest, OpenAIParser } from './openai';
export { buildGeminiRequest, GeminiParser } from './gemini';
export { buildAnthropicRequest, AnthropicParser } from './anthropic';

interface AdapterSpec {
  build(config: { baseUrl: string; apiKey: string; model: string }, request: LLMRequest): BuiltRequest;
  createParser(): StreamParser;
}

const ADAPTERS: Record<LLMProtocol, AdapterSpec> = {
  openai: { build: buildOpenAIRequest, createParser: () => new OpenAIParser() },
  gemini: { build: buildGeminiRequest, createParser: () => new GeminiParser() },
  anthropic: { build: buildAnthropicRequest, createParser: () => new AnthropicParser() },
};

export interface LLMProviderDeps {
  fetchImpl?: typeof fetch;
}

class StreamingLLMProvider implements LLMProvider {
  constructor(
    readonly protocol: LLMProtocol,
    private readonly config: { baseUrl: string; apiKey: string; model: string },
    private readonly spec: AdapterSpec,
    private readonly fetchImpl: typeof fetch,
  ) {}

  async *stream(request: LLMRequest, signal?: AbortSignal): AsyncIterable<LLMStreamEvent> {
    const built = this.spec.build(this.config, request);
    let response: Response;
    try {
      response = await this.fetchImpl(built.url, {
        method: 'POST',
        headers: built.headers,
        body: JSON.stringify(built.body),
        signal,
      });
    } catch (error) {
      yield { type: 'error', error: error instanceof Error ? error.message : '网络请求失败' };
      return;
    }
    if (!response.ok) {
      yield { type: 'error', error: `上游返回 HTTP ${response.status}` };
      return;
    }
    if (!response.body) {
      yield { type: 'error', error: '响应不包含可读流' };
      return;
    }

    const parser = this.spec.createParser();
    const decoder = new SSEDecoder();
    const reader = response.body.getReader();
    const textDecoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const payload of decoder.push(textDecoder.decode(value, { stream: true }))) {
          for (const event of parser.push(payload)) {
            yield event;
            if (event.type === 'done') return;
          }
        }
      }
      for (const payload of decoder.flush()) {
        for (const event of parser.push(payload)) {
          yield event;
          if (event.type === 'done') return;
        }
      }
      for (const event of parser.finish()) yield event;
    } catch (error) {
      yield { type: 'error', error: error instanceof Error ? error.message : '流式读取中断' };
    } finally {
      reader.releaseLock();
    }
  }
}

/** Create the concrete provider for a saved preset. */
export function createLLMProvider(
  preset: { protocol: LLMProtocol; baseUrl: string; apiKey: string; model: string },
  deps: LLMProviderDeps = {},
): LLMProvider {
  const spec = ADAPTERS[preset.protocol];
  const fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  return new StreamingLLMProvider(
    preset.protocol,
    { baseUrl: preset.baseUrl, apiKey: preset.apiKey, model: preset.model },
    spec,
    fetchImpl,
  );
}
