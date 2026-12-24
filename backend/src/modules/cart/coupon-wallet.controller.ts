import { Controller, Get, Header, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, OptionalAuth, type AuthenticatedUser } from "../../common/contracts";
import { CouponWalletService } from "./coupon-wallet.service";

/** Coupon wallet of the signed-in customer (Features v2 #15). */
@ApiTags("coupons")
@ApiCookieAuth("kb_session")
@Controller("me")
export class MeCouponsController {
  constructor(private readonly wallet: CouponWalletService) {}

  @Get("coupons")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Public coupons with applicability and estimated discount against the current cart" })
  list(@Req() req: Request, @CurrentUser() user: AuthenticatedUser) {
    return this.wallet.wallet(req, user);
  }
}

/** Best coupon for the current cart, for guests and signed-in customers (Features v2 #15). */
@ApiTags("cart")
@ApiCookieAuth("kb_session")
@Controller("cart")
export class CartBestCouponController {
  constructor(private readonly wallet: CouponWalletService) {}

  @OptionalAuth()
  @Get("coupons/best")
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "The applicable coupon with the largest discount for the cart (code null when none)" })
  best(@Req() req: Request) {
    return this.wallet.best(req);
  }
}
