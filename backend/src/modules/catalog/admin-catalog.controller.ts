import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { AdminProductsService } from "./admin-products.service";
import { BrandsService } from "./brands.service";
import { CategoriesService } from "./categories.service";
import {
  AdminProductsQueryDto,
  CreateBrandDto,
  CreateCategoryDto,
  CreateProductDto,
  UpdateBrandDto,
  UpdateCategoryDto,
  UpdateProductDto,
} from "./dto/admin-catalog.dto";

const uuid = new ParseUUIDPipe();

@ApiTags("admin-catalog")
@ApiCookieAuth("kb_session")
@Controller("admin/products")
export class AdminProductsController {
  constructor(private readonly products: AdminProductsService) {}

  @Get()
  @RequirePermissions("products:read")
  list(@Query() q: AdminProductsQueryDto) {
    return this.products.list(q);
  }

  @Get(":id")
  @RequirePermissions("products:read")
  get(@Param("id", uuid) id: string) {
    return this.products.get(id);
  }

  @Post()
  @RequirePermissions("products:write")
  @ApiOperation({ summary: "Create a product (always DRAFT) with variants, images and attributes" })
  create(@Body() dto: CreateProductDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.create(dto, user, req);
  }

  @Patch(":id")
  @RequirePermissions("products:write")
  @ApiOperation({
    summary: "Update a product. `variants`, `images`, `attributes` replace the whole set when given; omitted variants are deactivated",
  })
  update(@Param("id", uuid) id: string, @Body() dto: UpdateProductDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.update(id, dto, user, req);
  }

  @Post(":id/publish")
  @HttpCode(200)
  @RequirePermissions("products:publish")
  publish(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.setStatus(id, "ACTIVE", user, req);
  }

  @Post(":id/unpublish")
  @HttpCode(200)
  @RequirePermissions("products:publish")
  unpublish(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.setStatus(id, "DRAFT", user, req);
  }

  @Post(":id/archive")
  @HttpCode(200)
  @RequirePermissions("products:publish")
  archive(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.setStatus(id, "ARCHIVED", user, req);
  }

  @Post(":id/restore")
  @HttpCode(200)
  @RequirePermissions("products:write")
  restore(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.restore(id, user, req);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("products:write")
  @ApiOperation({ summary: "Soft delete (deletedAt + ARCHIVED); order history keeps its snapshots" })
  async remove(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.products.softDelete(id, user, req);
  }
}

@ApiTags("admin-catalog")
@ApiCookieAuth("kb_session")
@Controller("admin/categories")
export class AdminCategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermissions("products:read")
  list() {
    return this.categories.adminList();
  }

  @Get(":id")
  @RequirePermissions("products:read")
  get(@Param("id", uuid) id: string) {
    return this.categories.adminGet(id);
  }

  @Post()
  @RequirePermissions("categories:write")
  create(@Body() dto: CreateCategoryDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.categories.create(dto, user, req);
  }

  @Patch(":id")
  @RequirePermissions("categories:write")
  @ApiOperation({ summary: "Update; moving under itself or a descendant is rejected (no cycles)" })
  update(@Param("id", uuid) id: string, @Body() dto: UpdateCategoryDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.categories.update(id, dto, user, req);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("categories:write")
  async remove(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.categories.remove(id, user, req);
  }
}

@ApiTags("admin-catalog")
@ApiCookieAuth("kb_session")
@Controller("admin/brands")
export class AdminBrandsController {
  constructor(private readonly brands: BrandsService) {}

  @Get()
  @RequirePermissions("products:read")
  list() {
    return this.brands.adminList();
  }

  @Get(":id")
  @RequirePermissions("products:read")
  get(@Param("id", uuid) id: string) {
    return this.brands.adminGet(id);
  }

  @Post()
  @RequirePermissions("categories:write")
  create(@Body() dto: CreateBrandDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.brands.create(dto, user, req);
  }

  @Patch(":id")
  @RequirePermissions("categories:write")
  update(@Param("id", uuid) id: string, @Body() dto: UpdateBrandDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.brands.update(id, dto, user, req);
  }

  @Delete(":id")
  @HttpCode(204)
  @RequirePermissions("categories:write")
  async remove(@Param("id", uuid) id: string, @CurrentUser() user: AuthenticatedUser, @Req() req: Request): Promise<void> {
    await this.brands.remove(id, user, req);
  }
}
