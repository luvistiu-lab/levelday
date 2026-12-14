import { describe, expect, it, vi } from 'vitest';
import { buildTavilyRequest, parseTavilyResponse, TavilySearchProvider } from './tavily';

describe('Tavily adapter', () => {
  it('builds a search request with the api key in the body', () => {
    const built = buildTavilyRequest({ apiKey: 'tv-key' }, 'level day 心流', 8);
    expect(built.url).toBe('https://api.tavily.com/search');
    expect(built.body.api_key).toBe('tv-key');
    expect(built.body.query).toBe('level day 心流');
    expect(built.body.max_results).toBe(8);
  });

  it('clamps max_results into 1..10', () => {
    expect(buildTavilyRequest({ apiKey: 'k' }, 'q', 99).body.max_results).toBe(10);
    expect(buildTavilyRequest({ apiKey: 'k' }, 'q', 0).body.max_results).toBe(1);
  });

  it('normalizes a payload defensively', () => {
    const parsed = parseTavilyResponse({
      answer: '概要',
      results: [
        { title: 'A', url: 'https://a', content: 'x', score: 0.9 },
        { title: 'no-url', content: 'y' },
      ],
    });
    expect(parsed.answer).toBe('概要');
    expect(parsed.results).toHaveLength(1);
    expect(parsed.results[0]).toEqual({ title: 'A', url: 'https://a', content: 'x', score: 0.9 });
  });

  it('returns an empty result for malformed input', () => {
    expect(parseTavilyResponse(null)).toEqual({ answer: null, results: [] });
  });

  it('throws on HTTP failure', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    const provider = new TavilySearchProvider({ apiKey: 'k' }, { fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(provider.search('q')).rejects.toThrow('HTTP 429');
  });

  it('throws when the api key is missing', async () => {
    const provider = new TavilySearchProvider({ apiKey: '  ' });
    await expect(provider.search('q')).rejects.toThrow('未配置 Tavily API Key');
  });
});
