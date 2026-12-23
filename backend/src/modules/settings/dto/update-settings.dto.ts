import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsString, IsUrl, Matches, MaxLength, ValidateIf } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
/** Empty string clears a value; validators below only run for non-empty strings. */
const nonEmpty = (_: object, v: unknown) => v !== "" && v !== undefined && v !== null;
const URL_OPTS = { protocols: ["https", "http"], require_protocol: true };
const URL_MSG = "সঠিক লিংক দিন (https:// দিয়ে শুরু)।";
const MAX_MSG = "লেখাটি অনেক বড়।";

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
}
