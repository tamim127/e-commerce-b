import { Body, Controller, HttpCode, Post, Req } from "@nestjs/common";
import { ApiHeader, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, OptionalAuth, type AuthenticatedUser } from "../../common/contracts";
import { hashRequest, IdempotencyService, requireIdempotencyKey } from "../../common/idempotency.service";
import { InitiatePaymentDto, SubmitProofDto } from "./dto/orders.dto";
import { ORDER_TOKEN_HEADER, orderTokenFrom } from "./order-access";
import { OrdersService } from "./orders.service";

/** `POST /payments/initiate` lives in the orders module because it needs order access checks (avoids a module cycle). */
@ApiTags("payments")
@Controller("payments")
export class OrderPaymentsController {
  constructor(
    private readonly orders: OrdersService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post("proof")
  @HttpCode(200)
  @OptionalAuth()
  @ApiHeader({ name: ORDER_TOKEN_HEADER, required: false })
  @ApiOperation({ summary: "Send a new bKash/Nagad/Rocket send-money proof (TrxID) for an order whose earlier proof staff rejected" })
  submitProof(@Body() dto: SubmitProofDto, @Req() req: Request, @CurrentUser() user?: AuthenticatedUser) {
    return this.orders.submitPaymentProof(dto, user, orderTokenFrom(req));
  }

  @Post("initiate")
  @HttpCode(200)
  @OptionalAuth()
  @ApiHeader({ name: "Idempotency-Key", required: true })
  @ApiHeader({ name: ORDER_TOKEN_HEADER, required: false })
  @ApiOperation({ summary: "Start or retry the provider flow for an order awaiting payment -> { provider, status, redirectUrl? }" })
  initiate(@Body() dto: InitiatePaymentDto, @Req() req: Request, @CurrentUser() user?: AuthenticatedUser) {
    const key = requireIdempotencyKey(req);
    const hash = hashRequest({ body: dto, userId: user?.id ?? null });
    return this.idempotency.execute(
      key,
      "POST /payments/initiate",
      hash,
      () => this.orders.initiatePayment(dto.orderNumber, user, orderTokenFrom(req)),
      {
        userId: user?.id ?? null,
        responseStatus: 200,
      },
    );
  }
}
