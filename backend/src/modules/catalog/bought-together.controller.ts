import { Controller, Get, Header, Param } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Public } from "../../common/contracts";
import { cacheKey, PublicCacheService } from "../../common/public-cache.service";
import { BoughtTogetherService } from "./bought-together.service";

@ApiTags("catalog")
@Controller("products")
export class BoughtTogetherController {
  constructor(
    private readonly boughtTogether: BoughtTogetherService,
    private readonly cache: PublicCacheService,
  ) {}

  @Public()
  @Get(":slug/bought-together")
  @Header("Cache-Control", "public, max-age=60, stale-while-revalidate=300")
  @ApiOperation({ summary: "Frequently bought together (max 3, in stock, public products)" })
  forSlug(@Param("slug") slug: string) {
    const key = cacheKey("bought-together", slug, 200);
    const load = () => this.boughtTogether.forSlug(slug);
    return key ? this.cache.wrap(key, ["catalog"], 60_000, load) : load();
  }
}
