export interface SearchResult {
  title: string;
  url: string;
  content: string;
  score: number | null;
}

export interface SearchResponse {
  answer: string | null;
  results: SearchResult[];
}

export interface SearchOptions {
  maxResults?: number;
}

export interface SearchProvider {
  readonly name: string;
  search(query: string, options?: SearchOptions, signal?: AbortSignal): Promise<SearchResponse>;
}
