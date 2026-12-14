/** Settings (single row) + player profile helpers. */
import { db } from '../database';
import { createDefaultSettings } from '../../domain/factories';
import { SETTINGS_ID, type AppSettings } from '../../domain/types';
import { AppSettingsSchema } from '../../domain/schemas';

export type SettingsPatch = Partial<Omit<AppSettings, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>>;

/** Read-only (safe inside liveQuery): returns stored settings or defaults. */
export async function readSettings(): Promise<AppSettings> {
  const stored = await db.settings.get(SETTINGS_ID);
  if (!stored) return createDefaultSettings(0);
  // Tolerate rows written by older versions: fill missing keys from defaults.
  const merged = { ...createDefaultSettings(stored.createdAt), ...stored };
  const parsed = AppSettingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : merged;
}

/** Ensures the settings row exists. Call once at bootstrap (not inside liveQuery). */
export async function ensureSettings(): Promise<AppSettings> {
  return db.transaction('rw', db.settings, async () => {
    const existing = await db.settings.get(SETTINGS_ID);
    if (existing) return existing;
    const created = createDefaultSettings();
    await db.settings.put(created);
    return created;
  });
}

export async function updateSettings(
  patch: SettingsPatch | ((current: AppSettings) => SettingsPatch),
  now = Date.now(),
): Promise<AppSettings> {
  return db.transaction('rw', db.settings, async () => {
    const current = (await db.settings.get(SETTINGS_ID)) ?? createDefaultSettings(now);
    const resolved = typeof patch === 'function' ? patch(current) : patch;
    const next: AppSettings = { ...current, ...resolved, id: SETTINGS_ID, updatedAt: now };
    await db.settings.put(next);
    return next;
  });
}

export const settingsRepository = { read: readSettings, ensure: ensureSettings, update: updateSettings };
