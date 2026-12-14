import { describe, expect, it, vi } from 'vitest';
import { buildProxiedUrl, createHttpService } from './httpService';

function fakeResponse(body: string, status = 200): Response {
  const headerMap = new Map<string, string>([['content-type', 'text/plain']]);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: {
      forEach: (cb: (value: string, key: string) => void) => headerMap.forEach((v, k) => cb(v, k)),
    },
    text: async () => body,
  } as unknown as Response;
}

describe('buildProxiedUrl CORS Proxy 拼接', () => {
  it('无代理或空白代理时原样返回', () => {
    expect(buildProxiedUrl('https://api.test/v1')).toBe('https://api.test/v1');
    expect(buildProxiedUrl('https://api.test/v1', '   ')).toBe('https://api.test/v1');
    expect(buildProxiedUrl('https://api.test/v1', null)).toBe('https://api.test/v1');
  });

  it('模板含 {url} 时替换为编码后的 URL', () => {
    const target = 'https://api.test/v1?q=1&b=2';
    expect(buildProxiedUrl(target, 'https://proxy.io/?u={url}')).toBe(
      'https://proxy.io/?u=' + encodeURIComponent(target),
    );
  });

  it('前缀式代理时对整体 URL 编码后拼接', () => {
    const target = 'https://api.test/a b';
    expect(buildProxiedUrl(target, 'https://proxy.io/')).toBe('https://proxy.io/' + encodeURIComponent(target));
  });
});

describe('createHttpService 请求分发', () => {
  it('web 平台对请求 URL 套用代理前缀并解析响应', async () => {
    const calls: string[] = [];
    const fakeFetch = vi.fn(async (url: string) => {
      calls.push(url);
      return fakeResponse('ok');
    });
    const svc = createHttpService({
      platform: 'web',
      fetchImpl: fakeFetch as unknown as typeof fetch,
      getProxyPrefix: () => 'https://proxy.io/?u=',
    });
    const res = await svc.request('https://api.test/v1');
    expect(calls[0]).toBe('https://proxy.io/?u=' + encodeURIComponent('https://api.test/v1'));
    expect(res.status).toBe(200);
    expect(res.ok).toBe(true);
    expect(res.text).toBe('ok');
    expect(res.headers['content-type']).toBe('text/plain');
  });

  it('tauri 平台不套用 web 代理前缀', async () => {
    const calls: string[] = [];
    const fakeFetch = vi.fn(async (url: string) => {
      calls.push(url);
      return fakeResponse('native');
    });
    const svc = createHttpService({
      platform: 'tauri',
      fetchImpl: fakeFetch as unknown as typeof fetch,
      getProxyPrefix: () => 'https://proxy.io/?u=',
    });
    await svc.request('https://api.test/v1');
    expect(calls[0]).toBe('https://api.test/v1');
  });
});
