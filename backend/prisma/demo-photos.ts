/*
 * Demo product photos for the DEVELOPMENT / DEMO seed (prisma/seed-dev.ts) only.
 * Source: the public DummyJSON demo catalogue (https://dummyjson.com, CDN cdn.dummyjson.com), picked by product type.
 * Products without a close match keep their bundled placeholder artwork rather than a misleading photo.
 * The storefront allows this CDN in next.config.ts images.remotePatterns. Replace with real photos before selling.
 */
export const DEMO_PHOTOS: Readonly<Record<string, readonly string[]>> = {
  // Man Plaid Shirt
  "ban-cotton-panjabi": [
    "https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/1.webp",
    "https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/2.webp",
    "https://cdn.dummyjson.com/product-images/mens-shirts/man-plaid-shirt/3.webp",
  ],
  // Girl Summer Dress
  "ban-kurti": [
    "https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/1.webp",
    "https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/2.webp",
    "https://cdn.dummyjson.com/product-images/tops/girl-summer-dress/3.webp",
  ],
  // Sports Sneakers Off White & Red
  "ban-sneakers": [
    "https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/1.webp",
    "https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/2.webp",
    "https://cdn.dummyjson.com/product-images/mens-shoes/sports-sneakers-off-white-&-red/3.webp",
  ],
  // Apple Airpods
  "el-earbuds": [
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/1.webp",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/2.webp",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpods/3.webp",
  ],
  // Apple Airpower Wireless Charger
  "el-powerbank": ["https://cdn.dummyjson.com/product-images/mobile-accessories/apple-airpower-wireless-charger/1.webp"],
  // Apple Watch Series 4 Gold
  "el-smartwatch": [
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/1.webp",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/2.webp",
    "https://cdn.dummyjson.com/product-images/mobile-accessories/apple-watch-series-4-gold/3.webp",
  ],
  // Annibale Colombo Bed
  "hl-bedsheet": [
    "https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-bed/1.webp",
    "https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-bed/2.webp",
    "https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-bed/3.webp",
  ],
  // Plant Pot
  "hd-vase": [
    "https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/1.webp",
    "https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/2.webp",
    "https://cdn.dummyjson.com/product-images/home-decoration/plant-pot/3.webp",
  ],
  // Pan
  "kc-nonstick-pan": ["https://cdn.dummyjson.com/product-images/kitchen-accessories/pan/1.webp"],
  // Knife
  "kc-knife-set": ["https://cdn.dummyjson.com/product-images/kitchen-accessories/knife/1.webp"],
  // Olay Ultra Moisture Shea Butter Body Wash
  "bt-face-wash": [
    "https://cdn.dummyjson.com/product-images/skin-care/olay-ultra-moisture-shea-butter-body-wash/1.webp",
    "https://cdn.dummyjson.com/product-images/skin-care/olay-ultra-moisture-shea-butter-body-wash/2.webp",
    "https://cdn.dummyjson.com/product-images/skin-care/olay-ultra-moisture-shea-butter-body-wash/3.webp",
  ],
  // Red Lipstick
  "bt-lipstick": ["https://cdn.dummyjson.com/product-images/beauty/red-lipstick/1.webp"],
  // Rice
  "gr-basmati-rice": ["https://cdn.dummyjson.com/product-images/groceries/rice/1.webp"],
  // Honey Jar
  "gr-honey": ["https://cdn.dummyjson.com/product-images/groceries/honey-jar/1.webp"],
};
