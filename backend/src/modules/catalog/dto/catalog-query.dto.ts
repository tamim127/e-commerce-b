import { ApiPropertyOptional } from "@nestjs/swagger";
import { plainToInstance } from "class-transformer";
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, validateSync } from "class-validator";
import { ToBoolean, ToNumber, ToStringArray, Trim } from "../../../common/transforms";
import { validationExceptionFactory } from "../../../common/validation";
import { ATTR_PREFIX, parseAttrFilters, SORT_KEYS, type SortKey } from "../domain/catalog-query";

export class ListProductsQueryDto {
  @ApiPropertyOptional({ description: "Text search: Bengali/English name, brand, tags, SKU (case-insensitive substring)" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: "Category slug or id; includes descendant categories" })
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(120)
  category?: string;

  @ApiPropertyOptional({ description: "Brand slug(s) or id(s); repeat the param or comma-separate", type: [String] })
  @IsOptional()
  @ToStringArray()
  @IsString({ each: true })
  @MaxLength(120, { each: true })
  brand?: string[];

  @ApiPropertyOptional({ description: "Taka" })
  @IsOptional()
  @ToNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  minPrice?: number;

  @ApiPropertyOptional({ description: "Taka" })
  @IsOptional()
  @ToNumber()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  maxPrice?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: 5 })
  @IsOptional()
  @ToNumber()
  @IsNumber()
  @Min(0)
  @Max(5)
  minRating?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  inStock?: boolean;

  @ApiPropertyOptional({ description: "Only featured products" })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  featured?: boolean;

  @ApiPropertyOptional({ description: "Only products in an active flash sale" })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  onSale?: boolean;

  @ApiPropertyOptional({ enum: SORT_KEYS, default: "relevance" })
  @IsOptional()
  @IsIn(SORT_KEYS)
  sort?: SortKey;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(10000)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional({ description: "Include facets (default true)" })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  facets?: boolean;
}

/**
 * `GET /products` accepts open-ended `attr_<key>=<value>` filters, which the global whitelist pipe would reject,
 * so the controller takes the raw query and validates the known keys here with the same error format.
 */
export function parseListProductsQuery(raw: Record<string, unknown>): { dto: ListProductsQueryDto; attrs: Record<string, string[]> } {
  const known: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) if (!key.startsWith(ATTR_PREFIX)) known[key] = value;
  const dto = plainToInstance(ListProductsQueryDto, known);
  const errors = validateSync(dto, { whitelist: true, forbidNonWhitelisted: true });
  if (errors.length) throw validationExceptionFactory(errors);
  return { dto, attrs: parseAttrFilters(raw) };
}

export class RelatedQueryDto {
  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;
}

export class SuggestionsQueryDto {
  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class CategoriesQueryDto {
  @ApiPropertyOptional({ description: "Flat list instead of a tree" })
  @IsOptional()
  @ToBoolean()
  @IsBoolean()
  flat?: boolean;
}
