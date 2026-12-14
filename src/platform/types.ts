// src/platform/types.ts
// 跨平台隔离层接口定义：屏蔽 Web / Tauri / Capacitor 的 API 差异。
export type RuntimePlatform = 'web' | 'tauri' | 'capacitor';

export interface NotifyOptions {
  title: string;
  body: string;
}

export interface PlatformService {
  readonly platform: RuntimePlatform;
  /** 发送系统通知（跨三端统一） */
  notify(options: NotifyOptions): Promise<void>;
  /** 导出文本文件（下载 / 保存对话框 / 分享） */
  exportFile(filename: string, content: string, mimeType?: string): Promise<void>;
  /** 选择并读取一个文本文件；用户取消返回 null */
  importFile(accept?: string): Promise<string | null>;
}

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
}

export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  text: string;
}

export interface HttpService {
  /** 发出请求并读取完整文本响应（非流式） */
  request(url: string, options?: HttpRequestOptions): Promise<HttpResponse>;
  /** 返回原始 Response，供 SSE 流式解析使用 */
  fetch(url: string, options?: HttpRequestOptions): Promise<Response>;
}
