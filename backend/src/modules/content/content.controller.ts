import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public, RequirePermissions } from "@/common/contracts";
import { cacheKey, PublicCacheService } from "@/common/public-cache.service";
import { Audit, type AuditContext } from "../admin-dashboard/audit-context";
import {
  CreateBannerDto,
  CreateHomeSectionDto,
  CreatePageDto,
  PageListQueryDto,
  ReorderDto,
  UpdateBannerDto,
  UpdateHomeSectionDto,
  UpdatePageDto,
} from "./dto/content.dto";
import { ContentService } from "./content.service";

@ApiTags("content")
@Controller("content")
export class PublicContentController {
  constructor(
    private readonly content: ContentService,
    private readonly cache: PublicCacheService,
  ) {}

  @Get("home")
  @Public()
  @ApiOperation({
    summary: "Live hero banners and enabled home sections (products are resolved by the storefront from each section's config)",
  })
  home() {
    return this.cache.wrap("content:home", ["content"], 30_000, () => this.content.getPublicHome());
  }

  @Get("pages/:slug")
  @Public()
  @ApiOperation({ summary: "A published page / policy by slug (404 when missing or unpublished)" })
  page(@Param("slug") slug: string) {
    const key = cacheKey("content:page", slug, 200);
    const load = () => this.content.getPublishedPage(slug);
    return key ? this.cache.wrap(key, ["content"], 60_000, load) : load();
  }
}

@ApiTags("admin: content")
@Controller("admin/content")
export class AdminContentController {
  constructor(private readonly content: ContentService) {}

  // Pages
  @Get("pages")
  @RequirePermissions("content:write")
  listPages(@Query() q: PageListQueryDto) {
    return this.content.listPages(q);
  }

  @Get("pages/:id")
  @RequirePermissions("content:write")
  getPage(@Param("id", ParseUUIDPipe) id: string) {
    return this.content.getPage(id);
  }

  @Post("pages")
  @RequirePermissions("content:write")
  createPage(@Body() dto: CreatePageDto, @Audit() ctx: AuditContext) {
    return this.content.createPage(dto, ctx);
  }

  @Patch("pages/:id")
  @RequirePermissions("content:write")
  updatePage(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdatePageDto, @Audit() ctx: AuditContext) {
    return this.content.updatePage(id, dto, ctx);
  }

  @Delete("pages/:id")
  @HttpCode(204)
  @RequirePermissions("content:write")
  deletePage(@Param("id", ParseUUIDPipe) id: string, @Audit() ctx: AuditContext) {
    return this.content.deletePage(id, ctx);
  }

  // Hero banners
  @Get("banners")
  @RequirePermissions("content:write")
  listBanners() {
    return this.content.listBanners();
  }

  @Put("banners/order")
  @RequirePermissions("content:write")
  reorderBanners(@Body() dto: ReorderDto, @Audit() ctx: AuditContext) {
    return this.content.reorderBanners(dto.ids, ctx);
  }

  @Get("banners/:id")
  @RequirePermissions("content:write")
  getBanner(@Param("id", ParseUUIDPipe) id: string) {
    return this.content.getBanner(id);
  }

  @Post("banners")
  @RequirePermissions("content:write")
  createBanner(@Body() dto: CreateBannerDto, @Audit() ctx: AuditContext) {
    return this.content.createBanner(dto, ctx);
  }

  @Patch("banners/:id")
  @RequirePermissions("content:write")
  updateBanner(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateBannerDto, @Audit() ctx: AuditContext) {
    return this.content.updateBanner(id, dto, ctx);
  }

  @Delete("banners/:id")
  @HttpCode(204)
  @RequirePermissions("content:write")
  deleteBanner(@Param("id", ParseUUIDPipe) id: string, @Audit() ctx: AuditContext) {
    return this.content.deleteBanner(id, ctx);
  }

  // Home sections
  @Get("home-sections")
  @RequirePermissions("content:write")
  listSections() {
    return this.content.listSections();
  }

  @Put("home-sections/order")
  @RequirePermissions("content:write")
  reorderSections(@Body() dto: ReorderDto, @Audit() ctx: AuditContext) {
    return this.content.reorderSections(dto.ids, ctx);
  }

  @Post("home-sections/defaults")
  @RequirePermissions("content:write")
  @ApiOperation({ summary: "Add the built-in storefront blocks missing from the home layout (idempotent)" })
  ensureDefaultSections(@Audit() ctx: AuditContext) {
    return this.content.ensureDefaultSections(ctx);
  }

  @Get("home-sections/:id")
  @RequirePermissions("content:write")
  getSection(@Param("id", ParseUUIDPipe) id: string) {
    return this.content.getSection(id);
  }

  @Post("home-sections")
  @RequirePermissions("content:write")
  createSection(@Body() dto: CreateHomeSectionDto, @Audit() ctx: AuditContext) {
    return this.content.createSection(dto, ctx);
  }

  @Patch("home-sections/:id")
  @RequirePermissions("content:write")
  updateSection(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateHomeSectionDto, @Audit() ctx: AuditContext) {
    return this.content.updateSection(id, dto, ctx);
  }

  @Delete("home-sections/:id")
  @HttpCode(204)
  @RequirePermissions("content:write")
  deleteSection(@Param("id", ParseUUIDPipe) id: string, @Audit() ctx: AuditContext) {
    return this.content.deleteSection(id, ctx);
  }
}
