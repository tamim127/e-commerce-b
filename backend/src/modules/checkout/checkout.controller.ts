import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, OptionalAuth, type AuthenticatedUser } from "../../common/contracts";
import { CheckoutService } from "./checkout.service";
import { CheckoutQuoteDto } from "./dto/checkout.dto";

@ApiTags("checkout")
@Controller("checkout")
export class CheckoutController {
  constructor(private readonly checkout: CheckoutService) {}

  @Post("quote")
  @HttpCode(200)
  @OptionalAuth()
  @ApiOperation({ summary: "Server-computed totals for the current cart (no side effects)" })
  quote(@Body() dto: CheckoutQuoteDto, @Req() req: Request, @CurrentUser() user?: AuthenticatedUser) {
    return this.checkout.quote(
      req,
      {
        shippingMethod: dto.shippingMethodId,
        division: dto.shippingAddress?.division,
        district: dto.shippingAddress?.district,
        couponCode: dto.couponCode,
      },
      user?.id ?? null,
    );
  }
}
