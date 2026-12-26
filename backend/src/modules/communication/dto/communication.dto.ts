import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsDateString, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from "class-validator";
import { PageQueryDto } from "../../admin-dashboard/admin-common";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);
const lower = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim().toLowerCase() : value);
const nonEmpty = (_: object, v: unknown) => v !== "" && v !== undefined && v !== null;

export const CONTACT_STATUSES = ["NEW", "IN_PROGRESS", "RESOLVED", "SPAM"] as const;
export type ContactStatusValue = (typeof CONTACT_STATUSES)[number];
export const NEWSLETTER_STATUSES = ["PENDING", "CONFIRMED", "UNSUBSCRIBED"] as const;
export type NewsletterStatusValue = (typeof NEWSLETTER_STATUSES)[number];

/** `website` is a honeypot: hidden from people, filled by bots. A non-empty value is accepted (202) and dropped. */
export class ContactDto {
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: "নাম লিখুন।" })
  @MaxLength(120, { message: "নাম ১২০ অক্ষরের মধ্যে রাখুন।" })
  name: string;
  @ApiProperty() @Transform(lower) @IsEmail({}, { message: "সঠিক ইমেইল ঠিকানা লিখুন।" }) @MaxLength(254) email: string;

  @ApiPropertyOptional({ description: "Bangladeshi mobile 01XXXXXXXXX" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.replace(/[\s-]/g, "").replace(/^\+?880/, "0") : value))
  @ValidateIf(nonEmpty)
  @Matches(/^01[3-9]\d{8}$/, { message: "সঠিক মোবাইল নম্বর লিখুন (০১XXXXXXXXX)।" })
  phone?: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(2, { message: "বিষয় লিখুন।" })
  @MaxLength(200, { message: "বিষয় ২০০ অক্ষরের মধ্যে রাখুন।" })
  subject: string;
  @ApiProperty()
  @Transform(trim)
  @IsString()
  @MinLength(10, { message: "বার্তাটি অন্তত ১০ অক্ষরের হতে হবে।" })
  @MaxLength(5000, { message: "বার্তাটি ৫০০০ অক্ষরের মধ্যে রাখুন।" })
  message: string;
  @ApiPropertyOptional({ description: "Honeypot. Leave empty." }) @IsOptional() @IsString() @MaxLength(500) website?: string;
}

export class NewsletterDto {
  @ApiProperty() @Transform(lower) @IsEmail({}, { message: "সঠিক ইমেইল ঠিকানা লিখুন।" }) @MaxLength(254) email: string;
  @ApiPropertyOptional({ description: "Where the form was shown, e.g. footer" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(80)
  source?: string;
  @ApiPropertyOptional({ description: "Honeypot. Leave empty." }) @IsOptional() @IsString() @MaxLength(500) website?: string;
}

export class TokenDto {
  @ApiProperty() @IsString() @MinLength(20) @MaxLength(200) token: string;
}

export class ContactListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: CONTACT_STATUSES }) @IsOptional() @IsIn(CONTACT_STATUSES as unknown as string[]) status?: ContactStatusValue;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

export class UpdateContactDto {
  @ApiPropertyOptional({ enum: CONTACT_STATUSES })
  @IsOptional()
  @IsIn(CONTACT_STATUSES as unknown as string[], { message: "অবস্থা বেছে নিন।" })
  status?: ContactStatusValue;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000, { message: "নোট ২০০০ অক্ষরের মধ্যে রাখুন।" }) internalNote?: string;
}

export class SubscriberListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: NEWSLETTER_STATUSES })
  @IsOptional()
  @IsIn(NEWSLETTER_STATUSES as unknown as string[])
  status?: NewsletterStatusValue;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) q?: string;
}
