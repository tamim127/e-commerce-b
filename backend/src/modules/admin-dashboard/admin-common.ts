/**
 * Small helpers shared by Agent 06's modules (admin-dashboard, settings, content, communication).
 * Kept local so these modules do not depend on helpers that other agents may still be writing.
 */
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { AppError, type Page } from "@/common/contracts";

export class PageQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export function paging(q: PageQueryDto): { page: number; pageSize: number; skip: number; take: number } {
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 20;
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function toPage<T>(items: T[], total: number, page: number, pageSize: number): Page<T> {
  return { items, total, page, pageSize };
}

export const notFound = (what = "তথ্যটি") => new AppError(404, "NOT_FOUND", `${what} পাওয়া যায়নি।`);

/** Maps Prisma known request errors (unique violation, record not found) onto AppError; rethrows anything else. */
export function mapPrismaError(err: unknown, opts: { uniqueField?: string; uniqueMessage?: string; what?: string } = {}): never {
  const code = typeof err === "object" && err !== null && "code" in err ? (err as { code?: unknown }).code : undefined;
  if (code === "P2002") {
    const field = opts.uniqueField ?? "slug";
    const message = opts.uniqueMessage ?? "এই মানটি আগে থেকেই ব্যবহৃত হচ্ছে।";
    throw new AppError(409, "CONFLICT", message, { fieldErrors: { [field]: message } });
  }
  if (code === "P2025") throw notFound(opts.what);
  throw err;
}

/** Converts a Prisma Decimal / number / string / null into a JS number of Taka (2 decimals). */
export function toTaka(value: unknown): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "number" ? value : Number(String(value));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

/** Escapes one CSV cell (RFC 4180) and neutralises spreadsheet formula injection (=, +, -, @, tab, CR). */
export function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
