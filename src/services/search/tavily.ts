import type { SearchOptions, SearchProvider, SearchResponse, SearchResult } from './types';
import { asArray, asNumber, asRecord, asString } from '../llm/shared';

export interface TavilyConfig {
  apiKey: string;
  baseUrl?: string;
}

export interface TavilyRequest {
  url: string;
  headers: Record<string, string>;
  body: Record<string, unknown>;
}

export function buildTavilyRequest(config: TavilyConfig, query: string, maxResults = 5): TavilyRequest {
  const base = (config.baseUrl ?? 'https://api.tavily.com').replace(/\/+$/, '');
  return {
    url: `${base}/search`,
    headers: { 'Content-Type': 'application/json' },
    body: {
      api_key: config.apiKey,
      query,
      max_results: Math.max(1, Math.min(10, Math.floor(maxResults))),
      include_answer: true,
      search_depth: 'basic',
    },
  };
}

/** Defensively normalizes a Tavily payload into our SearchResponse. */
export function parseTavilyResponse(value: unknown): SearchResponse {
  const root = asRecord(value);
  if (!root) return { answer: null, results: [] };
  const answer = asString(root.answer) ?? null;
  const results: SearchResult[] = asArray(root.results)
    .map((raw) => asRecord(raw))
    .filter((r): r is Record<string, unknown> => r !== null)
    .map((r) => ({
      title: asString(r.title) ?? '',
      url: asString(r.url) ?? '',
      content: asString(r.content) ?? '',
      score: asNumber(r.score) ?? null,
    }))
    .filter((r) => r.url.length > 0);
  return { answer, results };
}

export interface TavilyProviderDeps {
  fetchImpl?: typeof fetch;
}

export class TavilySearchProvider implements SearchProvider {
  readonly name = 'tavily';
  private readonly fetchImpl: typeof fetch;
  private readonly baseUrl?: string;
  private readonly apiKey: string;

  constructor(config: TavilyConfig, deps: TavilyProviderDeps = {}) {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl;
    this.fetchImpl = deps.fetchImpl ?? globalThis.fetch.bind(globalThis);
  }

  async search(query: string, options: SearchOptions = {}, signal?: AbortSignal): Promise<SearchResponse> {
    if (!this.apiKey.trim()) throw new Error('未配置 Tavily API Key');
    const built = buildTavilyRequest({ apiKey: this.apiKey, baseUrl: this.baseUrl }, query, options.maxResults ?? 5);
    const response = await this.fetchImpl(built.url, {
      method: 'POST',
      headers: built.headers,
      body: JSON.stringify(built.body),
      signal,
    });
    if (!response.ok) throw new Error(`Tavily 返回 HTTP ${response.status}`);
    const json: unknown = await response.json();
    return parseTavilyResponse(json);
  }
}
