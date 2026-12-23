import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from "class-validator";
import { ToNumber, Trim } from "../../../common/transforms";

export class CreateReviewDto {
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @Trim() @IsString() @MaxLength(160) title?: string;
  @Trim() @IsString() @MinLength(10, { message: "রিভিউ অন্তত ১০ অক্ষরের হতে হবে" }) @MaxLength(4000) comment!: string;
}

export class ReviewsQueryDto {
  @IsOptional() @IsIn(["newest", "highest", "lowest"]) sort?: "newest" | "highest" | "lowest";
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(50) pageSize?: number;
}

export const REVIEW_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export class AdminReviewsQueryDto {
  @IsOptional() @IsIn(REVIEW_STATUSES) status?: (typeof REVIEW_STATUSES)[number];
  @IsOptional() @IsUUID() productId?: string;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(5) rating?: number;
  @IsOptional() @Trim() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}

export class ModerateReviewDto {
  @IsIn(REVIEW_STATUSES) status!: (typeof REVIEW_STATUSES)[number];
  @IsOptional() @Trim() @IsString() @MaxLength(500) moderationNote?: string;
}
