import { Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Put } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser, type AuthenticatedUser } from "../../common/contracts";
import { WishlistService } from "./wishlist.service";

@ApiTags("wishlist")
@ApiCookieAuth("kb_session")
@Controller("me/wishlist")
export class WishlistController {
  constructor(private readonly wishlist: WishlistService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.wishlist.list(user.id);
  }

  @Put(":productId")
  @HttpCode(200)
  @ApiOperation({ summary: "Add a product (idempotent)" })
  add(@CurrentUser() user: AuthenticatedUser, @Param("productId", new ParseUUIDPipe()) productId: string) {
    return this.wishlist.add(user.id, productId);
  }

  @Delete(":productId")
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("productId", new ParseUUIDPipe()) productId: string): Promise<void> {
    await this.wishlist.remove(user.id, productId);
  }
}
