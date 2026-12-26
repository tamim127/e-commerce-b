import { Inject, Injectable, Logger } from "@nestjs/common";
import { PublicCacheService } from "../../common/public-cache.service";
import { commerceConfig, type CommerceConfig } from "../catalog/commerce.config";

/**
 * Storefront cache freshness (BUG-042). After catalogue/campaign/review changes the API notifies the Next app:
 *   POST {STOREFRONT_REVALIDATE_URL}  headers: content-type: application/json, x-revalidate-secret: {SECRET}
 *   body: { "tags": ["products", "product:<slug>", ...], "reason": "product.update" }
 * Best effort: never awaited by the write path, 3 s timeout, failures are logged only.
 * Disabled (debug log) when the URL or secret is not configured.
 */
@Injectable()
export class StorefrontRevalidateService {
  private readonly logger = new Logger(StorefrontRevalidateService.name);

  constructor(
    @Inject(commerceConfig.KEY) private readonly cfg: CommerceConfig,
    private readonly publicCache: PublicCacheService,
  ) {}

  notify(tags: string[], reason: string): void {
    const unique = [...new Set(tags)].filter(Boolean);
    // The API's own read cache is dropped whether or not the Next revalidation is configured.
    if (unique.length > 0) this.publicCache.invalidate();
    if (!this.cfg.revalidateUrl || !this.cfg.revalidateSecret || unique.length === 0) {
      this.logger.debug({ tags: unique, reason }, "storefront revalidation not configured; skipped");
      return;
    }
    void this.send(this.cfg.revalidateUrl, this.cfg.revalidateSecret, unique, reason);
  }

  private async send(url: string, secret: string, tags: string[], reason: string): Promise<void> {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-revalidate-secret": secret },
        body: JSON.stringify({ tags, reason }),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) this.logger.warn({ status: res.status, tags, reason }, "storefront revalidation rejected");
      else this.logger.log({ tags, reason }, "storefront revalidated");
    } catch (err) {
      this.logger.warn({ err: err instanceof Error ? err.message : String(err), tags, reason }, "storefront revalidation failed");
    }
  }
}

export const RevalidateTags = {
  products: "products",
  product: (slug: string) => `product:${slug}`,
  categories: "categories",
  category: (slug: string) => `category:${slug}`,
  brands: "brands",
  campaigns: "campaigns",
  content: "content",
  reviews: (slug: string) => `reviews:${slug}`,
} as const;
