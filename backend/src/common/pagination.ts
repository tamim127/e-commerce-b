import { HttpStatus } from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { AppError, type Page } from "./contracts";
import { DEFAULT_MESSAGES, ErrorCode } from "./error-codes";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/**
 * Base query DTO for list endpoints. Extend it and add filters:
 * `class ProductListQuery extends PageQueryDto { @IsOptional() @IsString() q?: string }`.
 */
export class PageQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "পৃষ্ঠা নম্বর পূর্ণসংখ্যা হতে হবে।" })
  @Min(1, { message: "পৃষ্ঠা নম্বর ১ বা তার বেশি হতে হবে।" })
  page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "প্রতি পৃষ্ঠার সংখ্যা পূর্ণসংখ্যা হতে হবে।" })
  @Min(1, { message: "প্রতি পৃষ্ঠায় অন্তত ১টি থাকতে হবে।" })
  @Max(MAX_PAGE_SIZE, { message: `প্রতি পৃষ্ঠায় সর্বোচ্চ ${MAX_PAGE_SIZE}টি দেখানো যায়।` })
  pageSize: number = DEFAULT_PAGE_SIZE;

  @ApiPropertyOptional({ description: "`field` (ascending) or `-field` (descending); allowed fields are listed per endpoint" })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  @Matches(/^-?[A-Za-z][A-Za-z0-9_.-]*$/, { message: "সাজানোর ক্রম সঠিক নয়।" })
  sort?: string;
}

/** Prisma `skip`/`take` for a page query. */
export function skipTake(q: { page?: number; pageSize?: number }): { skip: number; take: number } {
  const page = Math.max(1, Math.trunc(q.page ?? 1));
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Math.trunc(q.pageSize ?? DEFAULT_PAGE_SIZE)));
  return { skip: (page - 1) * pageSize, take: pageSize };
}

/** Builds the `Page<T>` response. */
export function toPage<T>(items: T[], total: number, q: { page?: number; pageSize?: number }): Page<T> {
  const { take } = skipTake(q);
  return { items, total, page: Math.max(1, Math.trunc(q.page ?? 1)), pageSize: take };
}

export type SortDirection = "asc" | "desc";
export interface ParsedSort<F extends string = string> {
  field: F;
  direction: SortDirection;
}

/**
 * Parses a whitelisted `sort` value. `allowed` is either a list of public field names or a map from public
 * name to the Prisma field (e.g. `{ price: "basePrice", newest: "createdAt" }`). A value not in the list throws
 * 400 VALIDATION_FAILED with `fieldErrors.sort`. Returns `fallback` when `sort` is empty.
 *
 * Note: keywords like `price-asc` are not this format; endpoints with keyword sorts (A04 products) map them
 * themselves.
 */
export function parseSort<F extends string>(
  sort: string | undefined,
  allowed: readonly F[] | Readonly<Record<F, string>>,
  fallback?: ParsedSort<string>,
): ParsedSort<string> | undefined {
  if (!sort) return fallback;
  const direction: SortDirection = sort.startsWith("-") ? "desc" : "asc";
  const name = sort.replace(/^-/, "");
  const map: Record<string, string> = Array.isArray(allowed)
    ? Object.fromEntries((allowed as readonly string[]).map((f) => [f, f]))
    : (allowed as Record<string, string>);
  if (!Object.prototype.hasOwnProperty.call(map, name)) {
    throw new AppError(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_FAILED, DEFAULT_MESSAGES.VALIDATION_FAILED, {
      fieldErrors: { sort: `এভাবে সাজানো যায় না। অনুমোদিত: ${Object.keys(map).join(", ")}` },
    });
  }
  return { field: map[name], direction };
}

/** `{ field: "asc" }` for Prisma `orderBy`; supports dotted relation paths (`category.name`). */
export function toOrderBy(sort: ParsedSort | undefined): Record<string, unknown> | undefined {
  if (!sort) return undefined;
  return sort.field
    .split(".")
    .reverse()
    .reduce<unknown>((acc, key) => ({ [key]: acc }), sort.direction) as Record<string, unknown>;
}
