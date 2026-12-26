import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsNotEmpty, IsString, Length, Matches, MaxLength, registerDecorator, type ValidationOptions } from "class-validator";
import { passwordPolicyError, PASSWORD_MAX } from "../password.util";
import { BD_PHONE, LowerTrim, NormalizePhone, Trim } from "../phone.util";

export const MSG = {
  email: "সঠিক ইমেইল ঠিকানা লিখুন",
  fullName: "পূর্ণ নাম লিখুন",
  fullNameLong: "নামটি অনেক লম্বা",
  phone: "সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)",
  passwordRequired: "পাসওয়ার্ড লিখুন",
  token: "লিংকটি সঠিক নয়",
} as const;

/** Storefront register-form password rule (8+, letter+digit, no surrounding spaces). */
export function IsPolicyPassword(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "isPolicyPassword",
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => passwordPolicyError(value) === null,
        defaultMessage: (args) => passwordPolicyError(args?.value) ?? "পাসওয়ার্ড সঠিক নয়",
      },
    });
}

export class RegisterDto {
  @ApiProperty({ example: "রহিম উদ্দিন" })
  @Trim()
  @IsString({ message: MSG.fullName })
  @Length(2, 80, { message: (a) => (String(a.value ?? "").length > 80 ? MSG.fullNameLong : MSG.fullName) })
  fullName: string;

  @ApiProperty({ example: "rahim@example.test" })
  @LowerTrim()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.email })
  email: string;

  @ApiProperty({ example: "01712345678", description: "Normalised to 01XXXXXXXXX (Bengali digits and +880 accepted)" })
  @NormalizePhone()
  @IsString({ message: MSG.phone })
  @Matches(BD_PHONE, { message: MSG.phone })
  phone: string;

  @ApiProperty({ minLength: 8, maxLength: PASSWORD_MAX, writeOnly: true })
  @IsPolicyPassword()
  password: string;
}

export class LoginDto {
  @ApiProperty({ example: "rahim@example.test" })
  @LowerTrim()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.email })
  email: string;

  @ApiProperty({ writeOnly: true })
  @IsString({ message: MSG.passwordRequired })
  @IsNotEmpty({ message: MSG.passwordRequired })
  @MaxLength(PASSWORD_MAX, { message: MSG.passwordRequired })
  password: string;
}

export class TokenDto {
  @ApiProperty()
  @IsString({ message: MSG.token })
  @Matches(/^[A-Za-z0-9_-]{20,200}$/, { message: MSG.token })
  token: string;
}

export class PasswordResetRequestDto {
  @ApiProperty({ example: "rahim@example.test" })
  @LowerTrim()
  @IsEmail({}, { message: MSG.email })
  @MaxLength(254, { message: MSG.email })
  email: string;
}

export class PasswordResetConfirmDto extends TokenDto {
  @ApiProperty({ writeOnly: true })
  @IsPolicyPassword()
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty({ writeOnly: true })
  @IsString({ message: MSG.passwordRequired })
  @IsNotEmpty({ message: MSG.passwordRequired })
  @MaxLength(PASSWORD_MAX, { message: MSG.passwordRequired })
  currentPassword: string;

  @ApiProperty({ writeOnly: true })
  @IsPolicyPassword()
  newPassword: string;
}
