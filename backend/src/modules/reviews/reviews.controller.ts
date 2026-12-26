import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import type { Request } from "express";
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from "../../common/contracts";
import { cacheKey, PublicCacheService } from "../../common/public-cache.service";
import { AdminReviewsQueryDto, CreateReviewDto, ModerateReviewDto, ReviewsQueryDto } from "./dto/reviews.dto";
import { ReviewsService } from "./reviews.service";

@ApiTags("reviews")
@Controller("products/:slug/reviews")
export class ReviewsController {
  constructor(
    private readonly reviews: ReviewsService,
    private readonly cache: PublicCacheService,
  ) {}

  @Public()
  @Get()
  @Header("Cache-Control", "public, max-age=60, stale-while-revalidate=300")
  @ApiOperation({ summary: "Approved reviews with a rating summary" })
  list(@Param("slug") slug: string, @Query() q: ReviewsQueryDto) {
    const key = cacheKey("reviews", { slug, q }, 400);
    const load = () => this.reviews.listForProduct(slug, q);
    return key ? this.cache.wrap(key, ["catalog"], 30_000, load) : load();
  }

  @Get("eligibility")
  @ApiCookieAuth("kb_session")
  @Header("Cache-Control", "no-store")
  eligibility(@Param("slug") slug: string, @CurrentUser() user: AuthenticatedUser) {
    return this.reviews.eligibility(slug, user);
  }

  @Post()
  @ApiCookieAuth("kb_session")
  @ApiOperation({ summary: "Create a review (verified purchase of a DELIVERED order required; one per product; starts PENDING)" })
  create(@Param("slug") slug: string, @Body() dto: CreateReviewDto, @CurrentUser() user: AuthenticatedUser) {
    return this.reviews.create(slug, dto, user);
  }
}

@ApiTags("admin-reviews")
@ApiCookieAuth("kb_session")
@Controller("admin/reviews")
export class AdminReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Get()
  @RequirePermissions("reviews:moderate")
  list(@Query() q: AdminReviewsQueryDto) {
    return this.reviews.adminList(q);
  }

  @Patch(":id")
  @HttpCode(200)
  @RequirePermissions("reviews:moderate")
  moderate(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() dto: ModerateReviewDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    return this.reviews.moderate(id, dto, user, req);
  }
}
