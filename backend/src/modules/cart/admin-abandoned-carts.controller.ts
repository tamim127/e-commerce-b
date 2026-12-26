import { Controller, Get, Header, Query } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { RequirePermissions } from "../../common/contracts";
import { AbandonedCartsService } from "./abandoned-carts.service";
import { AbandonedCartsQueryDto } from "./dto/abandoned-carts.dto";

@ApiTags("admin-carts")
@ApiCookieAuth("kb_session")
@Controller("admin/carts")
export class AdminAbandonedCartsController {
  constructor(private readonly abandoned: AbandonedCartsService) {}

  @Get("abandoned")
  @RequirePermissions("customers:read")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Carts with items left idle for olderThanMinutes (default 60), priced now" })
  list(@Query() q: AbandonedCartsQueryDto) {
    return this.abandoned.list(q);
  }
}
