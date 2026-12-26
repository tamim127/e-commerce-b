import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, Res } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request, Response } from "express";
import { OptionalAuth } from "../../common/contracts";
import { CartAddThrottle, CouponThrottle } from "../../common/throttle";
import { ApplyCouponDto } from "../promotions/dto/promotions.dto";
import { CartService } from "./cart.service";
import { AddCartItemDto, UpdateCartItemDto } from "./dto/cart.dto";

/** Guest carts use the httpOnly `kb_cart` cookie; signed-in users get their own cart. Prices are always computed here. */
@ApiTags("cart")
@ApiCookieAuth("kb_session")
@Controller("cart")
export class CartController {
  constructor(private readonly cart: CartService) {}

  @OptionalAuth()
  @Get()
  @Header("Cache-Control", "no-store")
  get(@Req() req: Request) {
    return this.cart.get(req);
  }

  @OptionalAuth()
  @CartAddThrottle()
  @Post("items")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Add a product (or increase its quantity); quantity is capped by stock and the per-line maximum" })
  add(@Req() req: Request, @Res({ passthrough: true }) res: Response, @Body() dto: AddCartItemDto) {
    return this.cart.addItem(req, res, dto);
  }

  @OptionalAuth()
  @Patch("items/:itemId")
  @Header("Cache-Control", "no-store")
  update(@Req() req: Request, @Param("itemId", new ParseUUIDPipe()) itemId: string, @Body() dto: UpdateCartItemDto) {
    return this.cart.updateItem(req, itemId, dto);
  }

  @OptionalAuth()
  @Delete("items/:itemId")
  @Header("Cache-Control", "no-store")
  remove(@Req() req: Request, @Param("itemId", new ParseUUIDPipe()) itemId: string) {
    return this.cart.removeItem(req, itemId);
  }

  @OptionalAuth()
  @Delete()
  @Header("Cache-Control", "no-store")
  clear(@Req() req: Request) {
    return this.cart.clearForRequest(req);
  }

  @Post("merge")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Merge the guest cart (kb_cart cookie) into the signed-in user's cart; login does this automatically" })
  merge(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.cart.mergeForRequest(req, res);
  }

  @OptionalAuth()
  @CouponThrottle()
  @Post("coupon")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  applyCoupon(@Req() req: Request, @Body() dto: ApplyCouponDto) {
    return this.cart.applyCoupon(req, dto.code);
  }

  @OptionalAuth()
  @Delete("coupon")
  @Header("Cache-Control", "no-store")
  removeCoupon(@Req() req: Request) {
    return this.cart.removeCoupon(req);
  }
}
