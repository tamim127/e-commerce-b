import { Body, Controller, Get, HttpCode, Post, Query, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { AdjustInventoryDto, InventoryListQueryDto, MovementsQueryDto } from "./dto/inventory.dto";
import { InventoryService } from "./inventory.service";

@ApiTags("admin-inventory")
@ApiCookieAuth("kb_session")
@Controller("admin/inventory")
export class AdminInventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @RequirePermissions("inventory:read")
  @ApiOperation({ summary: "Stock units (products without variants and active variants); lowStock=true for the low-stock list" })
  list(@Query() q: InventoryListQueryDto) {
    return this.inventory.list(q);
  }

  @Get("low-stock")
  @RequirePermissions("inventory:read")
  lowStock(@Query() q: InventoryListQueryDto) {
    return this.inventory.list({ ...q, lowStock: true });
  }

  @Get("movements")
  @RequirePermissions("inventory:read")
  movements(@Query() q: MovementsQueryDto) {
    return this.inventory.movements(q);
  }

  @Post("adjust")
  @HttpCode(201)
  @RequirePermissions("inventory:write")
  @ApiOperation({ summary: "Adjust stock by delta or set an absolute count; writes a ledger movement and an audit row" })
  adjust(@Body() dto: AdjustInventoryDto, @CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.inventory.adjust(dto, user, req);
  }
}
