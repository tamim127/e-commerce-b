import { Module } from "@nestjs/common";
import { InventoryModule } from "../inventory/inventory.module";
import { PromotionsModule } from "../promotions/promotions.module";
import { AdminBrandsController, AdminCategoriesController, AdminProductsController } from "./admin-catalog.controller";
import { AdminProductsService } from "./admin-products.service";
import { BrandsService } from "./brands.service";
import { CatalogController } from "./catalog.controller";
import { CategoriesService } from "./categories.service";
import { ProductsService } from "./products.service";

/** Products, categories, brands (public catalogue + admin CRUD). */
@Module({
  imports: [PromotionsModule, InventoryModule],
  controllers: [CatalogController, AdminProductsController, AdminCategoriesController, AdminBrandsController],
  providers: [ProductsService, CategoriesService, BrandsService, AdminProductsService],
  exports: [ProductsService, CategoriesService],
})
export class CatalogModule {}
