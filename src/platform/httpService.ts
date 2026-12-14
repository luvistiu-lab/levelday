// src/platform/httpService.ts
// 统一 HTTP 请求层：Tauri/Capacitor 走原生能力；Web 直连，可选 CORS Proxy 前缀。
import type { HttpRequestOptions, HttpResponse, HttpService, RuntimePlatform } from './types';

/**
 * 拼接 CORS Proxy URL（纯函数，便于单测）。
 * - 无代理（空/空白）→ 原样返回
 * - 代理含 `{url}` 占位符 → 用 encodeURIComponent(url) 替换
 * - 其余视为前缀式代理 → 前缀 + encodeURIComponent(url)
 */
export function buildProxiedUrl(url: string, proxyPrefix?: string | null): string {
  const prefix = proxyPrefix?.trim();
  if (!prefix) return url;
  if (prefix.includes('{url}')) return prefix.replace('{url}', encodeURIComponent(url));
  return prefix + encodeURIComponent(url);
}

export interface HttpServiceDeps {
  platform: RuntimePlatform;
  /** 注入的 fetch 实现；缺省时按平台解析（Tauri 尝试原生插件，其余用全局 fetch） */
  fetchImpl?: typeof fetch;
  /** Web 端可选 CORS Proxy 前缀提供者 */
  getProxyPrefix?: () => string | null | undefined;
}

async function resolveFetch(deps: HttpServiceDeps): Promise<typeof fetch> {
  if (deps.fetchImpl) return deps.fetchImpl;
  if (deps.platform === 'tauri') {
    try {
      const mod = await import('@tauri-apps/plugin-http');
      return mod.fetch as unknown as typeof fetch;
    } catch {
      /* 插件不可用则退回全局 fetch */
    }
  }
  return globalThis.fetch.bind(globalThis);
}

export function createHttpService(deps: HttpServiceDeps): HttpService {
  const doFetch = async (url: string, options: HttpRequestOptions = {}): Promise<Response> => {
    // 仅 Web 端需要 CORS Proxy；原生端无跨域限制
    const proxy = deps.platform === 'web' ? deps.getProxyPrefix?.() : null;
    const finalUrl = buildProxiedUrl(url, proxy);
    const fetchFn = await resolveFetch(deps);
    return fetchFn(finalUrl, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
    });
  };

  return {
    async request(url: string, options: HttpRequestOptions = {}): Promise<HttpResponse> {
      const res = await doFetch(url, options);
      const headers: Record<string, string> = {};
      res.headers.forEach((value, key) => {
        headers[key] = value;
      });
      const text = await res.text();
      return { status: res.status, ok: res.ok, headers, text };
    },
    fetch: doFetch,
  };
}
