import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from "class-validator";
import type { Request } from "express";
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { Trim } from "../auth/phone.util";
import { CourierService } from "./courier.service";

const COURIERS = ["REDX", "STEADFAST"] as const;

export class CreateShipmentDto {
  @ApiProperty({ enum: COURIERS })
  @IsIn(COURIERS, { message: "কুরিয়ার বেছে নিন" })
  courier!: (typeof COURIERS)[number];

  @ApiPropertyOptional({ description: "RedX delivery area id (GET /admin/courier/areas)" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  deliveryAreaId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  deliveryArea?: string;

  @ApiPropertyOptional({ description: "Parcel weight in grams" })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "ওজন গ্রামে পূর্ণ সংখ্যা দিন" })
  @Min(50)
  @Max(30_000)
  weightGrams?: number;

  @ApiPropertyOptional({ description: "Instruction for the rider" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(250)
  note?: string;

  @ApiPropertyOptional({ description: "Cash to collect (Taka). Default: total for unpaid COD orders, else 0." })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1_000_000)
  codAmount?: number;
}

export class CancelShipmentDto {
  @ApiProperty()
  @Trim()
  @IsString()
  @MinLength(3, { message: "বাতিলের কারণ লিখুন" })
  @MaxLength(200)
  reason!: string;
}

@ApiTags("admin-courier")
@ApiCookieAuth("kb_session")
@Controller("admin")
export class AdminCourierController {
  constructor(private readonly courier: CourierService) {}

  @Get("courier")
  @RequirePermissions("orders:read")
  @ApiOperation({ summary: "Couriers: configured / may book / sandbox" })
  overview() {
    return this.courier.overview();
  }

  @Get("courier/areas")
  @RequirePermissions("orders:read")
  @ApiOperation({ summary: "RedX delivery areas (cached 6 h)" })
  areas(@Query("courier") courier?: string) {
    return this.courier.areas(courier === "STEADFAST" ? "STEADFAST" : "REDX");
  }

  @Get("orders/:orderNumber/shipments")
  @RequirePermissions("orders:read")
  list(@Param("orderNumber") orderNumber: string) {
    return this.courier.listForOrder(orderNumber);
  }

  @Post("orders/:orderNumber/shipments")
  @HttpCode(201)
  @RequirePermissions("orders:write")
  @ApiOperation({ summary: "Book a courier parcel for the order (order -> PROCESSING)" })
  create(
    @Param("orderNumber") orderNumber: string,
    @Body() dto: CreateShipmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.courier.create(orderNumber, dto, user.id, req);
  }

  @Post("orders/:orderNumber/shipments/refresh")
  @HttpCode(200)
  @RequirePermissions("orders:read")
  @ApiOperation({ summary: "Re-read the active parcel from the courier now" })
  refresh(@Param("orderNumber") orderNumber: string) {
    return this.courier.refresh(orderNumber);
  }

  @Post("orders/:orderNumber/shipments/cancel")
  @HttpCode(200)
  @RequirePermissions("orders:write")
  cancel(
    @Param("orderNumber") orderNumber: string,
    @Body() dto: CancelShipmentDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.courier.cancel(orderNumber, dto.reason, user.id, req);
  }
}

/**
 * Courier callbacks (server to server, no cookies). The secret is checked before anything else, and the payload is
 * only a hint: the parcel is re-read from the courier API.
 * - RedX:      POST /api/v1/courier/webhooks/redx?token=<REDX_WEBHOOK_TOKEN>   (RedX puts credentials in the query)
 * - Steadfast: POST /api/v1/courier/webhooks/steadfast  Authorization: Bearer <STEADFAST_WEBHOOK_TOKEN>
 */
@ApiTags("courier-webhooks")
@Controller("courier/webhooks")
export class CourierWebhooksController {
  constructor(private readonly courier: CourierService) {}

  @Post("redx")
  @Public()
  @HttpCode(200)
  redx(@Query("token") token: string | undefined, @Body() body: unknown) {
    return this.courier.webhook("REDX", typeof token === "string" ? token : undefined, asObject(body));
  }

  @Post("steadfast")
  @Public()
  @HttpCode(200)
  steadfast(@Headers("authorization") auth: string | undefined, @Body() body: unknown) {
    const token = typeof auth === "string" && /^bearer\s+/i.test(auth) ? auth.replace(/^bearer\s+/i, "").trim() : undefined;
    return this.courier.webhook("STEADFAST", token, asObject(body));
  }
}

function asObject(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}
