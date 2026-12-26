import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsDate, IsIn, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength } from "class-validator";
import { PageQueryDto } from "../../../common/pagination";
import { Trim } from "../../../common/transforms";
import { PaymentProofDto, ToBdPhone } from "../../checkout/dto/checkout.dto";
import { ORDER_STATUSES } from "../domain/order-state-machine";
import { BD_PHONE } from "../domain/security";
import { PAYMENT_STATUSES } from "../../payments/domain/payment-state-machine";
import { PAYMENT_PROVIDER_CODES } from "../../payments/providers/payment-provider";

export class TrackOrderDto {
  @ApiProperty({ example: "KB-261223-7QK2M9" })
  @Trim()
  @IsString({ message: "অর্ডার নম্বর লিখুন" })
  @MinLength(4, { message: "অর্ডার নম্বর লিখুন" })
  @MaxLength(32, { message: "অর্ডার নম্বর সঠিক নয়" })
  orderNumber!: string;

  @ApiProperty({ example: "01712345678" })
  @ToBdPhone()
  @IsString({ message: "সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)" })
  @Matches(BD_PHONE, { message: "সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)" })
  phone!: string;
}

export class CancelOrderDto {
  @ApiPropertyOptional({ example: "ভুল পণ্য অর্ডার করেছি" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class InitiatePaymentDto {
  @ApiProperty({ example: "KB-261223-7QK2M9" })
  @Trim()
  @IsString()
  @MinLength(4)
  @MaxLength(32)
  orderNumber!: string;
}

export class SubmitProofDto extends PaymentProofDto {
  @ApiProperty({ example: "KB-261223-7QK2M9" })
  @Trim()
  @IsString()
  @MinLength(4)
  @MaxLength(32)
  orderNumber!: string;
}

export class MyOrdersQueryDto extends PageQueryDto {}

export class AdminOrderListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ORDER_STATUSES })
  @IsOptional()
  @IsIn(ORDER_STATUSES)
  status?: (typeof ORDER_STATUSES)[number];

  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  paymentStatus?: (typeof PAYMENT_STATUSES)[number];

  @ApiPropertyOptional({ enum: ["SUBMITTED"], description: "Only orders with a send-money proof waiting for staff" })
  @IsOptional()
  @IsIn(["SUBMITTED"])
  proof?: "SUBMITTED";

  @ApiPropertyOptional({ description: "Order number, customer name, email or phone" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: "ISO date-time (inclusive)" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({ description: "ISO date-time (inclusive)" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;

  @ApiPropertyOptional({ enum: ["placedAt", "-placedAt", "grandTotal", "-grandTotal"] })
  @IsOptional()
  @IsIn(["placedAt", "-placedAt", "grandTotal", "-grandTotal"])
  declare sort?: "placedAt" | "-placedAt" | "grandTotal" | "-grandTotal";
}

export class AdminOrderStatusDto {
  @ApiProperty({ enum: ORDER_STATUSES })
  @IsIn(ORDER_STATUSES, { message: "অবস্থা সঠিক নয়" })
  status!: (typeof ORDER_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ description: "RETURNED only: put the items back into stock", default: false })
  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}

export class AdminRefundDto {
  @ApiProperty({ description: "Taka, > 0, at most paid minus already refunded" })
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false }, { message: "টাকার পরিমাণ সঠিক নয়" })
  @Min(0.01, { message: "টাকার পরিমাণ ০ এর বেশি হতে হবে" })
  amount!: number;

  @ApiProperty()
  @Trim()
  @IsString({ message: "কারণ লিখুন" })
  @MinLength(3, { message: "কারণ লিখুন" })
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({ description: "Defaults to the paid payment of the order" })
  @IsOptional()
  @IsUUID()
  paymentId?: string;
}

export class AdminPaymentListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PAYMENT_STATUSES)
  status?: (typeof PAYMENT_STATUSES)[number];

  @ApiPropertyOptional({ enum: PAYMENT_PROVIDER_CODES })
  @IsOptional()
  @IsIn(PAYMENT_PROVIDER_CODES)
  provider?: (typeof PAYMENT_PROVIDER_CODES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(32)
  orderNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}
