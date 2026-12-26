import { Injectable } from "@nestjs/common";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { AuditService } from "@/modules/audit/audit.service";
import type { AuditContext } from "../admin-dashboard/audit-context";
import { PaymentsService } from "../payments/payments.service";
import { RevalidateTags, StorefrontRevalidateService } from "../promotions/storefront-revalidate.service";
import {
  DAY_RANGES,
  SETTING_DEFINITIONS,
  SETTING_KEYS,
  coerceSettingValue,
  defaultSettings,
  isSettingKey,
  toPublicSiteInfo,
  type BusinessSettings,
  type PublicSiteInfo,
  type SettingKey,
  type SettingValue,
} from "./settings.registry";
import type { UpdateSettingsDto } from "./dto/update-settings.dto";

export interface SettingsResponse {
  settings: BusinessSettings;
  updatedAt: string | null;
}

/** A null setting (feature off) is stored as JSON null. */
const toJson = (v: SettingValue): Prisma.InputJsonValue | typeof Prisma.JsonNull => (v === null ? Prisma.JsonNull : v);

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly revalidate: StorefrontRevalidateService,
    private readonly payments: PaymentsService,
  ) {}

  async getAll(): Promise<SettingsResponse> {
    const rows = await this.prisma.businessSetting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
    const settings = defaultSettings();
    let updatedAt: Date | null = null;
    for (const row of rows) {
      if (!isSettingKey(row.key)) continue;
      settings[row.key] = coerceSettingValue(row.key, row.value);
      if (!updatedAt || row.updatedAt > updatedAt) updatedAt = row.updatedAt;
    }
    return { settings, updatedAt: updatedAt ? updatedAt.toISOString() : null };
  }

  async getPublic(): Promise<PublicSiteInfo> {
    return toPublicSiteInfo((await this.getAll()).settings);
  }

  /** Applies a partial update. Only keys whose value actually changes are written and audited. */
  async update(dto: UpdateSettingsDto, ctx: AuditContext): Promise<SettingsResponse> {
    const current = (await this.getAll()).settings;
    const changes: { key: SettingKey; from: SettingValue; to: SettingValue }[] = [];
    for (const [key, value] of Object.entries(dto) as [string, SettingValue | undefined][]) {
      if (value === undefined || !isSettingKey(key)) continue;
      if (current[key] !== value) changes.push({ key, from: current[key], to: value });
    }
    // Cross-field rule on the merged result: delivery estimate minimum <= maximum.
    const next: BusinessSettings = { ...current, ...Object.fromEntries(changes.map((c) => [c.key, c.to])) };
    const fieldErrors: Record<string, string> = {};
    for (const [minKey, maxKey] of DAY_RANGES) {
      if ((next[minKey] as number) > (next[maxKey] as number)) fieldErrors[maxKey] = "সর্বোচ্চ দিন সর্বনিম্ন দিনের চেয়ে কম হতে পারে না।";
    }
    if (Object.keys(fieldErrors).length)
      throw new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।", { fieldErrors });
    if (changes.length > 0) {
      await this.prisma.$transaction(
        changes.map((c) =>
          this.prisma.businessSetting.upsert({
            where: { key: c.key },
            create: { key: c.key, value: toJson(c.to), isPublic: SETTING_DEFINITIONS[c.key].public, updatedById: ctx.actorId },
            update: { value: toJson(c.to), isPublic: SETTING_DEFINITIONS[c.key].public, updatedById: ctx.actorId },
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
      // Contact details, delivery estimates, wallet numbers and offers show on the storefront: drop its cached copy and the cached wallet numbers now.
      this.payments.invalidateWalletCache();
      this.revalidate.notify([RevalidateTags.content], "settings.update");
    }
    return this.getAll();
  }
}
