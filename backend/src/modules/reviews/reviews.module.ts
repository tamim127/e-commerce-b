import { Module } from "@nestjs/common";
import { PromotionsModule } from "../promotions/promotions.module";
import { AdminReviewsController, ReviewsController } from "./reviews.controller";
import { ReviewsService } from "./reviews.service";

@Module({
  imports: [PromotionsModule],
  controllers: [ReviewsController, AdminReviewsController],
  providers: [ReviewsService],
})
export class ReviewsModule {}
