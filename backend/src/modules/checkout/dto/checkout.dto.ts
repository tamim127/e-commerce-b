import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import { IsEmail, IsIn, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, MinLength, ValidateNested } from "class-validator";
import { Trim } from "../../../common/transforms";
import { BD_PHONE, normalizeBdPhone } from "../../orders/domain/security";

const PHONE_MSG = "সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)";
export const ToBdPhone = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === "string" ? normalizeBdPhone(value.trim()) : value));

/** Matches the storefront's addressSchema (src/lib/checkout.ts). */
export class AddressDto {
  @ApiProperty({ example: "রহিম উদ্দিন" })
  @Trim()
  @IsString({ message: "পূর্ণ নাম লিখুন" })
  @MinLength(2, { message: "পূর্ণ নাম লিখুন" })
  @MaxLength(80, { message: "নামটি অনেক লম্বা" })
  fullName!: string;

  @ApiProperty({ example: "01712345678" })
  @ToBdPhone()
  @IsString({ message: PHONE_MSG })
  @Matches(BD_PHONE, { message: PHONE_MSG })
  phone!: string;

  @ApiProperty({ example: "ঢাকা" })
  @Trim()
  @IsString({ message: "বিভাগ বেছে নিন" })
  @MinLength(1, { message: "বিভাগ বেছে নিন" })
  @MaxLength(60)
  division!: string;

  @ApiProperty({ example: "ঢাকা" })
  @Trim()
  @IsString({ message: "জেলা বেছে নিন" })
  @MinLength(1, { message: "জেলা বেছে নিন" })
  @MaxLength(60)
  district!: string;

  @ApiProperty({ example: "ধানমন্ডি" })
  @Trim()
  @IsString({ message: "উপজেলা/থানা বেছে নিন" })
  @MinLength(1, { message: "উপজেলা/থানা বেছে নিন" })
  @MaxLength(80)
  upazila!: string;

  @ApiProperty({ example: "বাড়ি ১২, রোড ৫, ধানমন্ডি" })
  @Trim()
  @IsString({ message: "সম্পূর্ণ ঠিকানা লিখুন (এলাকা, রাস্তা, বাড়ি নম্বর)" })
  @MinLength(10, { message: "সম্পূর্ণ ঠিকানা লিখুন (এলাকা, রাস্তা, বাড়ি নম্বর)" })
  @MaxLength(200, { message: "ঠিকানাটি অনেক লম্বা" })
  addressLine!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @Matches(/^\d{4}$/, { message: "পোস্ট কোড ৪ অঙ্কের হতে হবে" })
  postalCode?: string;
}

/** Only the zone matters for a quote; the full address is validated when the order is placed. */
export class QuoteAddressDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(60)
  division?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(60)
  district?: string;
}

export class CheckoutQuoteDto {
  @ApiPropertyOptional({ type: QuoteAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => QuoteAddressDto)
  shippingAddress?: QuoteAddressDto;

  @ApiProperty({ description: "ShippingMethod id (uuid) or code (standard | express | pickup)", example: "standard" })
  @Trim()
  @IsString({ message: "ডেলিভারি পদ্ধতি বেছে নিন" })
  @MaxLength(64)
  shippingMethodId!: string;

  @ApiPropertyOptional({ description: "Overrides the coupon applied to the cart" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(40)
  couponCode?: string;
}

export class CustomerDto {
  @ApiProperty()
  @Trim()
  @IsString({ message: "পূর্ণ নাম লিখুন" })
  @MinLength(2, { message: "পূর্ণ নাম লিখুন" })
  @MaxLength(80, { message: "নামটি অনেক লম্বা" })
  fullName!: string;

  @ApiProperty()
  @ToBdPhone()
  @IsString({ message: PHONE_MSG })
  @Matches(BD_PHONE, { message: PHONE_MSG })
  phone!: string;

  @ApiPropertyOptional({ description: "Required for guests; defaults to the account email for signed-in customers" })
  @IsOptional()
  @Trim()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.toLowerCase() : value))
  @IsEmail({}, { message: "সঠিক ইমেইল ঠিকানা লিখুন" })
  @MaxLength(254)
  email?: string;
}

/**
 * "I sent the money": the customer's wallet number and the wallet's TrxID. Required for bKash/Nagad/Rocket orders and for the
 * delivery-charge advance of a cash-on-delivery order (then `wallet` says which wallet it was sent with). Format checks
 * live in normaliseProofInput so the error keys stay `proof.senderNumber` / `proof.trxId`.
 */
export class PaymentProofDto {
  @ApiPropertyOptional({ enum: ["bkash", "nagad", "rocket"], description: "COD advance only: the wallet the advance was sent with" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.toLowerCase() : value))
  @IsIn(["bkash", "nagad", "rocket"], { message: "ওয়ালেট বেছে নিন" })
  wallet?: "bkash" | "nagad" | "rocket";

  @ApiProperty({ example: "01712345678" })
  @IsString({ message: "আপনার নম্বর লিখুন" })
  @MaxLength(30)
  senderNumber!: string;

  @ApiProperty({ example: "8N7A6D5EE4" })
  @IsString({ message: "TrxID লিখুন" })
  @MaxLength(40)
  trxId!: string;
}

export class CreateOrderDto {
  @ApiProperty({ type: CustomerDto })
  @ValidateNested()
  @Type(() => CustomerDto)
  customer!: CustomerDto;

  @ApiProperty({ type: AddressDto })
  @ValidateNested()
  @Type(() => AddressDto)
  shippingAddress!: AddressDto;

  @ApiPropertyOptional({ type: AddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AddressDto)
  billingAddress?: AddressDto;

  @ApiProperty({ description: "ShippingMethod id (uuid) or code", example: "standard" })
  @Trim()
  @IsString({ message: "ডেলিভারি পদ্ধতি বেছে নিন" })
  @MaxLength(64)
  shippingMethodId!: string;

  @ApiProperty({ description: "cod | sandbox (dev only) | card | bkash | nagad | sslcommerz", example: "cod" })
  @Trim()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.toLowerCase() : value))
  @Matches(/^[a-z]{2,20}$/, { message: "পেমেন্ট পদ্ধতি বেছে নিন" })
  paymentMethod!: string;

  @ApiPropertyOptional({
    type: PaymentProofDto,
    description: "Send-money proof for a bkash/nagad/rocket order, or for the COD delivery-charge advance",
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => PaymentProofDto)
  proof?: PaymentProofDto;

  @ApiPropertyOptional({ description: "Overrides the coupon applied to the cart" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(40)
  couponCode?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({
    description:
      "Total the customer saw (Taka). If it differs from the server total the order is refused with 422 PRICE_CHANGED and the new totals. Never used for pricing.",
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2, allowNaN: false, allowInfinity: false })
  @Min(0)
  expectedTotal?: number;
}
