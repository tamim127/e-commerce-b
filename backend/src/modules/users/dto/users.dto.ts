import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ArrayMaxSize,
  IsArray,
} from "class-validator";
import { MSG } from "../../auth/dto/auth.dto";
import { BD_PHONE, LowerTrim, NormalizePhone, Trim } from "../../auth/phone.util";

const nameLen = { message: (a: { value?: unknown }) => (String(a.value ?? "").length > 80 ? MSG.fullNameLong : MSG.fullName) };

export class UpdateProfileDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString({ message: MSG.fullName })
  @Length(2, 80, nameLen)
  fullName?: string;

  @ApiPropertyOptional({ description: "Changing the email marks it unverified and sends a new verification email" })
  @IsOptional()
  @LowerTrim()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.email })
  email?: string;

  @ApiPropertyOptional({ writeOnly: true, description: "Required when `email` changes (re-authentication); ignored otherwise" })
  @IsOptional()
  @IsString({ message: "বর্তমান পাসওয়ার্ড লিখুন" })
  @MaxLength(128, { message: "বর্তমান পাসওয়ার্ড লিখুন" })
  currentPassword?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @NormalizePhone()
  @IsString({ message: MSG.phone })
  @Matches(BD_PHONE, { message: MSG.phone })
  phone?: string;
}

/** Same rules as `addressSchema` in src/lib/checkout.ts, plus label and isDefault. */
export class AddressDto {
  @ApiPropertyOptional({ example: "বাসা", description: "Defaults to 'ঠিকানা'" })
  @IsOptional()
  @Trim()
  @IsString({ message: "লেবেল লিখুন" })
  @Length(1, 40, { message: "লেবেল ১–৪০ অক্ষরের হতে হবে" })
  label?: string;

  @ApiProperty()
  @Trim()
  @IsString({ message: MSG.fullName })
  @Length(2, 80, nameLen)
  fullName: string;

  @ApiProperty({ example: "01712345678" })
  @NormalizePhone()
  @IsString({ message: MSG.phone })
  @Matches(BD_PHONE, { message: MSG.phone })
  phone: string;

  @ApiProperty()
  @Trim()
  @IsString({ message: "বিভাগ বেছে নিন" })
  @Length(1, 60, { message: "বিভাগ বেছে নিন" })
  division: string;

  @ApiProperty()
  @Trim()
  @IsString({ message: "জেলা বেছে নিন" })
  @Length(1, 60, { message: "জেলা বেছে নিন" })
  district: string;

  @ApiProperty()
  @Trim()
  @IsString({ message: "উপজেলা/থানা বেছে নিন" })
  @Length(1, 60, { message: "উপজেলা/থানা বেছে নিন" })
  upazila: string;

  @ApiProperty()
  @Trim()
  @IsString({ message: "সম্পূর্ণ ঠিকানা লিখুন (এলাকা, রাস্তা, বাড়ি নম্বর)" })
  @MinLength(10, { message: "সম্পূর্ণ ঠিকানা লিখুন (এলাকা, রাস্তা, বাড়ি নম্বর)" })
  @MaxLength(200, { message: "ঠিকানাটি অনেক লম্বা" })
  addressLine: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class UpdateAddressDto {
  @IsOptional() @Trim() @IsString() @Length(1, 40, { message: "লেবেল ১–৪০ অক্ষরের হতে হবে" }) label?: string;
  @IsOptional() @Trim() @IsString({ message: MSG.fullName }) @Length(2, 80, nameLen) fullName?: string;
  @IsOptional() @NormalizePhone() @IsString({ message: MSG.phone }) @Matches(BD_PHONE, { message: MSG.phone }) phone?: string;
  @IsOptional() @Trim() @IsString() @Length(1, 60, { message: "বিভাগ বেছে নিন" }) division?: string;
  @IsOptional() @Trim() @IsString() @Length(1, 60, { message: "জেলা বেছে নিন" }) district?: string;
  @IsOptional() @Trim() @IsString() @Length(1, 60, { message: "উপজেলা/থানা বেছে নিন" }) upazila?: string;
  @IsOptional()
  @Trim()
  @IsString()
  @MinLength(10, { message: "সম্পূর্ণ ঠিকানা লিখুন (এলাকা, রাস্তা, বাড়ি নম্বর)" })
  @MaxLength(200, { message: "ঠিকানাটি অনেক লম্বা" })
  addressLine?: string;
  @IsOptional() @IsBoolean() isDefault?: boolean;
}

export class PageQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class CustomerListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ description: "Search in name, email or phone" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;
  @ApiPropertyOptional({ enum: ["ACTIVE", "SUSPENDED"] })
  @IsOptional()
  @IsIn(["ACTIVE", "SUSPENDED"])
  status?: "ACTIVE" | "SUSPENDED";
  @ApiPropertyOptional({ enum: ["createdAt", "-createdAt", "fullName", "-fullName", "email", "-email"] })
  @IsOptional()
  @IsIn(["createdAt", "-createdAt", "fullName", "-fullName", "email", "-email"])
  sort?: string;
}

export class UpdateUserStatusDto {
  @ApiProperty({ enum: ["ACTIVE", "SUSPENDED"] })
  @IsIn(["ACTIVE", "SUSPENDED"], { message: "স্ট্যাটাস সঠিক নয়" })
  status: "ACTIVE" | "SUSPENDED";

  @ApiPropertyOptional({ description: "Reason, stored in the audit log" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AssignRolesDto {
  @ApiProperty({ type: [String], description: "Role ids (UUID). Replaces the user's roles." })
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID("all", { each: true })
  roleIds: string[];
}
