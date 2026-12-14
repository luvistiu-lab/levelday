import type { LLMProtocol } from '@/domain/types';

export type LLMRole = 'system' | 'user' | 'assistant' | 'tool';

export interface LLMToolCall {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
}

export interface LLMMessage {
  role: LLMRole;
  content: string;
  toolCallId?: string;
  toolName?: string;
  toolCalls?: LLMToolCall[];
}

export interface LLMToolDefinition {
  name: string;
  description: string;
  /** JSON Schema object for the tool arguments. */
  parameters: Record<string, unknown>;
}

export interface LLMRequest {
  messages: LLMMessage[];
  tools?: LLMToolDefinition[];
  temperature?: number;
  maxTokens?: number;
}

export type LLMStreamEvent =
  | { type: 'text'; text: string }
  | { type: 'tool_call'; toolCall: LLMToolCall }
  | { type: 'done' }
  | { type: 'error'; error: string };

export interface LLMProviderConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface LLMProvider {
  readonly protocol: LLMProtocol;
  stream(request: LLMRequest, signal?: AbortSignal): AsyncIterable<LLMStreamEvent>;
}

export interface StreamParser {
  push(data: string): LLMStreamEvent[];
  finish(): LLMStreamEvent[];
}

export interface BuiltRequest {
  url: string;
  headers: Record<string, string>;
  body: unknown;
}
