import { coerceSettingValue, SETTING_DEFINITIONS, type SettingKey, type SettingValue } from "./settings.registry";

/** Minimal Prisma surface (PrismaService or a transaction client). */
interface SettingsDb {
  businessSetting: { findUnique(args: { where: { key: string }; select: { value: true } }): Promise<{ value: unknown } | null> };
}

/** Reads one business setting with the registry's coercion and default (no module dependency on SettingsService). */
export async function readSetting(db: SettingsDb, key: SettingKey): Promise<SettingValue> {
  const row = await db.businessSetting.findUnique({ where: { key }, select: { value: true } });
  return row ? coerceSettingValue(key, row.value) : SETTING_DEFINITIONS[key].defaultValue;
}

/** Integer setting or null (null = feature off / not configured). */
export async function readIntSetting(db: SettingsDb, key: SettingKey): Promise<number | null> {
  const v = await readSetting(db, key);
  return typeof v === "number" ? v : null;
}
