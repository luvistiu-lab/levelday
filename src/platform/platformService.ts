// src/platform/platformService.ts
// 统一封装系统通知与文件导出/导入；按运行环境分发到 Web / Tauri / Capacitor 实现。
import type { NotifyOptions, PlatformService, RuntimePlatform } from './types';

interface PlatformScope {
  __TAURI_INTERNALS__?: unknown;
  __TAURI__?: unknown;
  Capacitor?: { isNativePlatform?: () => boolean };
}

/** 检测运行环境（纯函数，便于单测） */
export function detectPlatform(scope: PlatformScope = globalThis as unknown as PlatformScope): RuntimePlatform {
  if (scope.__TAURI_INTERNALS__ !== undefined || scope.__TAURI__ !== undefined) return 'tauri';
  if (scope.Capacitor?.isNativePlatform?.() === true) return 'capacitor';
  return 'web';
}

async function webNotify({ title, body }: NotifyOptions): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  const N = window.Notification;
  if (N.permission === 'default') {
    try {
      await N.requestPermission();
    } catch {
      /* 用户拒绝授权则静默放弃 */
    }
  }
  if (N.permission === 'granted') {
    new N(title, { body });
  }
}

function webDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

function webPickFile(accept?: string): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null);
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsText(file);
    };
    input.click();
  });
}

export function createPlatformService(platform: RuntimePlatform = detectPlatform()): PlatformService {
  return {
    platform,

    async notify(options: NotifyOptions): Promise<void> {
      if (platform === 'web') {
        await webNotify(options);
        return;
      }
      if (platform === 'tauri') {
        const notif = await import('@tauri-apps/plugin-notification');
        if (!(await notif.isPermissionGranted())) await notif.requestPermission();
        void notif.sendNotification({ title: options.title, body: options.body });
        return;
      }
      const { LocalNotifications } = await import('@capacitor/local-notifications');
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') await LocalNotifications.requestPermissions();
      await LocalNotifications.schedule({
        notifications: [
          {
            id: Math.floor(Date.now() / 1000) % 2147483647,
            title: options.title,
            body: options.body,
          },
        ],
      });
    },

    async exportFile(filename: string, content: string, mimeType = 'text/plain'): Promise<void> {
      if (platform === 'web') {
        webDownload(filename, content, mimeType);
        return;
      }
      if (platform === 'tauri') {
        const { save } = await import('@tauri-apps/plugin-dialog');
        const { writeTextFile } = await import('@tauri-apps/plugin-fs');
        const path = await save({ defaultPath: filename });
        if (path) await writeTextFile(path, content);
        return;
      }
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');
      const written = await Filesystem.writeFile({
        path: filename,
        data: content,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({ title: filename, url: written.uri });
    },

    async importFile(accept?: string): Promise<string | null> {
      if (platform === 'web') return webPickFile(accept);
      if (platform === 'tauri') {
        const { open } = await import('@tauri-apps/plugin-dialog');
        const { readTextFile } = await import('@tauri-apps/plugin-fs');
        const selected = await open({ multiple: false, directory: false });
        if (typeof selected !== 'string') return null;
        return readTextFile(selected);
      }
      // Capacitor 端暂不支持通用文件选择导入；设置中心以剪贴板/分享方式兜底
      return null;
    },
  };
}
