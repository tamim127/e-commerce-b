import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, ValidateIf } from "class-validator";
import { COD_ADVANCE_MODES, FESTIVAL_THEMES } from "../settings.registry";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Empty string clears a value; validators below only run for non-empty strings. */
const nonEmpty = (_: object, v: unknown) => v !== "" && v !== undefined && v !== null;
const URL_OPTS = { protocols: ["https", "http"], require_protocol: true };
const URL_MSG = "সঠিক লিংক দিন (https:// দিয়ে শুরু)।";
const MAX_MSG = "লেখাটি অনেক বড়।";
const HTTPS_OPTS = { protocols: ["https"], require_protocol: true };
const HTTPS_MSG = "সঠিক https:// লিংক দিন।";
const INT_MSG = "শূন্য বা তার বেশি পূর্ণসংখ্যা দিন।";
const DAYS_MSG = "০ থেকে ৬০ দিনের মধ্যে দিন।";
/** Present (not undefined): null is then rejected by the type validator (non-nullable settings). */
const present = (_: object, v: unknown) => v !== undefined;
/** WhatsApp: keep digits only (spaces, hyphens and a leading + are dropped). */
const digitsOnly = ({ value }: { value: unknown }) => (typeof value === "string" ? value.replace(/[\s-]/g, "").replace(/^\+/, "") : value);
/** Store wallet number: a Bangladeshi mobile number, 11 digits (12 for Rocket, which adds a check digit). */
const WALLET_NUMBER = /^01[3-9][0-9]{8,9}$/;
const WALLET_NUMBER_MSG = "সঠিক মোবাইল নম্বর দিন, যেমন 01712345678।";
const upper = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toUpperCase() : value);

/** Partial update: only the keys present are changed. Unknown keys are rejected by the global ValidationPipe. */
export class UpdateSettingsDto {
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80, { message: MAX_MSG }) storeName?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80, { message: MAX_MSG }) storeNameEn?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(160, { message: MAX_MSG }) tagline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsEmail({}, { message: "সঠিক ইমেইল ঠিকানা দিন।" })
  @MaxLength(160, { message: MAX_MSG })
  contactEmail?: string;

  @ApiPropertyOptional({ description: "Hotline or mobile number; digits, spaces, + and - only" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(/^\+?[0-9][0-9 -]{5,18}$/, { message: "সঠিক ফোন নম্বর দিন।" })
  contactPhone?: string;

  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(120, { message: MAX_MSG }) supportHours?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(300, { message: MAX_MSG }) address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsUrl(URL_OPTS, { message: URL_MSG })
  @MaxLength(300)
  socialFacebook?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsUrl(URL_OPTS, { message: URL_MSG })
  @MaxLength(300)
  socialInstagram?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsUrl(URL_OPTS, { message: URL_MSG })
  @MaxLength(300)
  socialYoutube?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsUrl(URL_OPTS, { message: URL_MSG })
  @MaxLength(300)
  socialTiktok?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsUrl(URL_OPTS, { message: URL_MSG })
  @MaxLength(300)
  socialLinkedin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(70, { message: "শিরোনাম ৭০ অক্ষরের মধ্যে রাখুন।" })
  seoDefaultTitle?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(200, { message: "বিবরণ ২০০ অক্ষরের মধ্যে রাখুন।" })
  seoDefaultDescription?: string;

  @ApiPropertyOptional({ description: "Absolute URL or a /media/... path from the media library" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(/^(https?:\/\/\S+|\/media\/\S+)$/, { message: "সঠিক ছবির লিংক দিন।" })
  @MaxLength(500)
  seoOgImageUrl?: string;

  // ───────────── features v2 (engineering/FEATURES_V2.md) ─────────────

  @ApiPropertyOptional({ nullable: true, description: "Taka; null or 0 hides the free-delivery bar" })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt({ message: INT_MSG })
  @Min(0, { message: INT_MSG })
  @Max(1_000_000, { message: "অনেক বড় অঙ্ক।" })
  freeDeliveryThreshold?: number | null;

  @ApiPropertyOptional() @ValidateIf(present) @IsBoolean({ message: "হ্যাঁ/না দিন।" }) welcomeOfferEnabled?: boolean;

  @ApiPropertyOptional({ description: "Coupon code shown in the welcome popup (A-Z, 0-9, _ and -); empty disables the popup" })
  @IsOptional()
  @Transform(upper)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(/^[A-Z0-9_-]{3,40}$/, { message: "কোডে ৩-৪০টি ইংরেজি বড় হাতের অক্ষর, সংখ্যা, _ বা - দিন।" })
  welcomeOfferCouponCode?: string;

  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80, { message: MAX_MSG }) welcomeOfferHeadline?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(240, { message: MAX_MSG }) welcomeOfferBody?: string;

  @ApiPropertyOptional({ description: "Messenger link, https only (e.g. https://m.me/yourpage)" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @IsUrl(HTTPS_OPTS, { message: HTTPS_MSG })
  @MaxLength(300)
  chatMessengerUrl?: string;

  @ApiPropertyOptional({ description: "WhatsApp number with country code, digits only (e.g. 8801712345678)" })
  @IsOptional()
  @Transform(digitsOnly)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(/^[1-9][0-9]{9,14}$/, { message: "দেশের কোডসহ নম্বর দিন, যেমন 8801712345678।" })
  chatWhatsappNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(/^\+?[0-9][0-9 -]{5,18}$/, { message: "সঠিক ফোন নম্বর দিন।" })
  chatPhone?: string;

  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsInt({ message: DAYS_MSG })
  @Min(0, { message: DAYS_MSG })
  @Max(60, { message: DAYS_MSG })
  deliveryInsideDhakaMinDays?: number;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsInt({ message: DAYS_MSG })
  @Min(0, { message: DAYS_MSG })
  @Max(60, { message: DAYS_MSG })
  deliveryInsideDhakaMaxDays?: number;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsInt({ message: DAYS_MSG })
  @Min(0, { message: DAYS_MSG })
  @Max(60, { message: DAYS_MSG })
  deliveryOutsideDhakaMinDays?: number;
  @ApiPropertyOptional()
  @ValidateIf(present)
  @IsInt({ message: DAYS_MSG })
  @Min(0, { message: DAYS_MSG })
  @Max(60, { message: DAYS_MSG })
  deliveryOutsideDhakaMaxDays?: number;

  @ApiPropertyOptional({ description: "Store bKash number customers send money to (11-12 digits); empty turns the wallet off" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(WALLET_NUMBER, { message: WALLET_NUMBER_MSG })
  walletBkashNumber?: string;

  @ApiPropertyOptional({ description: "Store Nagad number customers send money to; empty turns the wallet off" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(WALLET_NUMBER, { message: WALLET_NUMBER_MSG })
  walletNagadNumber?: string;

  @ApiPropertyOptional({ description: "Store Rocket number customers send money to; empty turns the wallet off" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @ValidateIf(nonEmpty)
  @Matches(WALLET_NUMBER, { message: WALLET_NUMBER_MSG })
  walletRocketNumber?: string;

  @ApiPropertyOptional({
    enum: COD_ADVANCE_MODES,
    description: "delivery = cash on delivery orders pay the delivery charge in advance by wallet send money",
  })
  @ValidateIf(present)
  @IsIn(COD_ADVANCE_MODES as unknown as string[], { message: "তালিকা থেকে বেছে নিন।" })
  codAdvanceMode?: (typeof COD_ADVANCE_MODES)[number];

  @ApiPropertyOptional({ enum: FESTIVAL_THEMES })
  @ValidateIf(present)
  @IsIn(FESTIVAL_THEMES as unknown as string[], { message: "তালিকা থেকে থিম বেছে নিন।" })
  festivalTheme?: (typeof FESTIVAL_THEMES)[number];

  @ApiPropertyOptional({ description: "Taka; a first order above this gets the HIGH_VALUE_NEW_CUSTOMER risk flag (A05)" })
  @ValidateIf(present)
  @IsInt({ message: INT_MSG })
  @Min(0, { message: INT_MSG })
  @Max(10_000_000, { message: "অনেক বড় অঙ্ক।" })
  highValueOrderThreshold?: number;

  @ApiPropertyOptional({ description: "Default low-stock threshold for new products (A04) and the dashboard" })
  @ValidateIf(present)
  @IsInt({ message: INT_MSG })
  @Min(0, { message: INT_MSG })
  @Max(100_000, { message: "অনেক বড় অঙ্ক।" })
  lowStockThreshold?: number;

  @ApiPropertyOptional({
    description:
      "Open unconfirmed orders one phone number may hold at once (1-50, default 3); more are refused with 429 ORDER_LIMIT_REACHED",
  })
  @ValidateIf(present)
  @IsInt({ message: "১ থেকে ৫০ এর মধ্যে পূর্ণসংখ্যা দিন।" })
  @Min(1, { message: "১ থেকে ৫০ এর মধ্যে পূর্ণসংখ্যা দিন।" })
  @Max(50, { message: "১ থেকে ৫০ এর মধ্যে পূর্ণসংখ্যা দিন।" })
  orderMaxOpenPerPhone?: number;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "COD auto-cancel: cancel COD orders that staff never moved past CONFIRMED after this many hours (1-720). null = off (default). " +
      "Cancelled orders release their stock and coupon use.",
  })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt({ message: "১ থেকে ৭২০ ঘণ্টার মধ্যে দিন।" })
  @Min(1, { message: "১ থেকে ৭২০ ঘণ্টার মধ্যে দিন।" })
  @Max(720, { message: "১ থেকে ৭২০ ঘণ্টার মধ্যে দিন।" })
  codAutoCancelHours?: number | null;
}
