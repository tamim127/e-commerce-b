import { ApiPropertyOptional } from "@nestjs/swagger";
import { IsInt, IsOptional, Max, Min } from "class-validator";
import { ToNumber } from "../../../common/transforms";

export class AbandonedCartsQueryDto {
  @ApiPropertyOptional({ default: 60, description: "Carts idle for at least this many minutes" })
  @IsOptional()
  @ToNumber()
  @IsInt()
  @Min(1)
  @Max(43200)
  olderThanMinutes?: number;

  @IsOptional() @ToNumber() @IsInt() @Min(1) page?: number;
  @IsOptional() @ToNumber() @IsInt() @Min(1) @Max(100) pageSize?: number;
}
