import type { SearchOptions, SearchProvider, SearchResponse } from './types';
import { TavilySearchProvider, type TavilyConfig } from './tavily';

export type { SearchProvider, SearchResponse, SearchResult } from './types';
export { buildTavilyRequest, parseTavilyResponse, TavilySearchProvider } from './tavily';

export interface SearchServiceConfig extends TavilyConfig {
  provider: 'tavily';
  maxResults?: number;
}

/** Builds the configured search provider, or null when disabled / unconfigured. */
export function createSearchProvider(config: SearchServiceConfig | null): SearchProvider | null {
  if (!config || config.provider !== 'tavily' || !config.apiKey.trim()) return null;
  return new TavilySearchProvider(config);
}

/** Convenience wrapper that returns an empty result set instead of throwing. */
export async function safeSearch(
  provider: SearchProvider | null,
  query: string,
  options?: SearchOptions,
): Promise<SearchResponse> {
  if (!provider) return { answer: null, results: [] };
  try {
    return await provider.search(query, options);
  } catch {
    return { answer: null, results: [] };
  }
}
