import { describe, expect, it } from 'vitest';
import { createPlatformService, detectPlatform } from './platformService';

describe('detectPlatform 环境分发', () => {
  it('普通浏览器默认判定为 web', () => {
    expect(detectPlatform({})).toBe('web');
  });

  it('存在 Tauri 注入对象判定为 tauri', () => {
    expect(detectPlatform({ __TAURI_INTERNALS__: {} })).toBe('tauri');
    expect(detectPlatform({ __TAURI__: {} })).toBe('tauri');
  });

  it('Capacitor 原生平台判定为 capacitor', () => {
    expect(detectPlatform({ Capacitor: { isNativePlatform: () => true } })).toBe('capacitor');
  });

  it('Capacitor 非原生（浏览器模拟）归为 web', () => {
    expect(detectPlatform({ Capacitor: { isNativePlatform: () => false } })).toBe('web');
  });
});

describe('createPlatformService', () => {
  it('暴露对应的 platform 标识', () => {
    expect(createPlatformService('web').platform).toBe('web');
    expect(createPlatformService('tauri').platform).toBe('tauri');
    expect(createPlatformService('capacitor').platform).toBe('capacitor');
  });
});
