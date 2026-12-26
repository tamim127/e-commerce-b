import { Body, Controller, Get, Put } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public, RequirePermissions } from "@/common/contracts";
import { PublicCacheService } from "@/common/public-cache.service";
import { Audit, type AuditContext } from "../admin-dashboard/audit-context";
import { UpdateSettingsDto } from "./dto/update-settings.dto";
import { SettingsService } from "./settings.service";

@ApiTags("admin: settings")
@Controller("admin/settings")
export class AdminSettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequirePermissions("settings:write")
  @ApiOperation({ summary: "All whitelisted business settings (empty values mean not configured)" })
  get() {
    return this.settings.getAll();
  }

  @Put()
  @RequirePermissions("settings:write")
  @ApiOperation({ summary: "Partial update of business settings; audited per changed key" })
  update(@Body() dto: UpdateSettingsDto, @Audit() ctx: AuditContext) {
    return this.settings.update(dto, ctx);
  }
}

@ApiTags("content")
@Controller("content")
export class SiteContentController {
  constructor(
    private readonly settings: SettingsService,
    private readonly cache: PublicCacheService,
  ) {}

  @Get("site")
  @Public()
  @ApiOperation({ summary: "Public business info, contact, social links and SEO defaults (null = not configured)" })
  site() {
    return this.cache.wrap("content:site", ["content"], 60_000, () => this.settings.getPublic());
  }
}
