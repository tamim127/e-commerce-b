import { Injectable } from "@nestjs/common";
import { PrismaService } from "@/prisma/prisma.service";
import { AuditService } from "@/modules/audit/audit.service";
import type { AuditContext } from "../admin-dashboard/audit-context";
import {
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  coerceSettingValue,
  defaultSettings,
  isSettingKey,
  toPublicSiteInfo,
  type BusinessSettings,
  type PublicSiteInfo,
  type SettingKey,
} from "./settings.registry";
import type { UpdateSettingsDto } from "./dto/update-settings.dto";

export interface SettingsResponse {
  settings: BusinessSettings;
  updatedAt: string | null;
}

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async getAll(): Promise<SettingsResponse> {
    const rows = await this.prisma.businessSetting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
    const settings = defaultSettings() as Record<SettingKey, string>;
    let updatedAt: Date | null = null;
    for (const row of rows) {
      if (!isSettingKey(row.key)) continue;
      settings[row.key] = coerceSettingValue(row.key, row.value);
      if (!updatedAt || row.updatedAt > updatedAt) updatedAt = row.updatedAt;
    }
    return { settings: settings as BusinessSettings, updatedAt: updatedAt ? updatedAt.toISOString() : null };
  }

  async getPublic(): Promise<PublicSiteInfo> {
    return toPublicSiteInfo((await this.getAll()).settings);
  }


  /** Applies a partial update. Only keys whose value actually changes are written and audited. */
  async update(dto: UpdateSettingsDto, ctx: AuditContext): Promise<SettingsResponse> {
    const current = (await this.getAll()).settings as Record<SettingKey, string>;
    const changes: { key: SettingKey; from: string; to: string }[] = [];
    for (const [key, value] of Object.entries(dto)) {
      if (value === undefined || !isSettingKey(key)) continue;
      if (current[key] !== value) changes.push({ key, from: current[key], to: value as string });
    }
    if (changes.length > 0) {
      await this.prisma.$transaction(
        changes.map((c) =>
          this.prisma.businessSetting.upsert({
            where: { key: c.key },
            create: { key: c.key, value: c.to, isPublic: SETTING_DEFINITIONS[c.key].public, updatedById: ctx.actorId },
            update: { value: c.to, isPublic: SETTING_DEFINITIONS[c.key].public, updatedById: ctx.actorId },
          }),
        ),
      );
      await this.audit.record({
        ...ctx,
        action: "settings.update",
        entityType: "BusinessSetting",
        entityId: changes.length === 1 ? changes[0].key : "multiple",
        metadata: { changes },
      });
    }
    return this.getAll();
  }
}
