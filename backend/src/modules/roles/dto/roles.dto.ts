import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsOptional, IsString, Length, Matches, MaxLength } from "class-validator";
import { Trim } from "../../auth/phone.util";

export class CreateRoleDto {
  @ApiProperty({ example: "warehouse", description: "lowercase letters, digits and underscores" })
  @Trim()
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,39}$/, { message: "রোলের নাম ছোট হাতের ইংরেজি অক্ষর, সংখ্যা ও _ দিয়ে ২–৪০ অক্ষরের হতে হবে" })
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiProperty({ type: [String], example: ["orders:read"] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  permissions: string[];
}

export class UpdateRoleDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(200)
  description?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @Length(1, 60, { each: true })
  permissions?: string[];
}
