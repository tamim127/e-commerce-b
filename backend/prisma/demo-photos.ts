/*
 * Demo photos for the DEVELOPMENT / DEMO seed (prisma/seed-dev.ts) only. DEMO DATA: replace with real product and
 * category photos before selling.
 * Sources:
 *  - the public DummyJSON demo catalogue (https://dummyjson.com, CDN cdn.dummyjson.com), picked by product type;
 *  - Pexels (https://www.pexels.com/license/: free for commercial use, no attribution required), CDN images.pexels.com,
 *    for products without a DummyJSON match and for every category. Each photo was checked to show the product type.
 * The storefront allows both CDNs in next.config.ts images.remotePatterns.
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
  // ── Pexels ──
  // Minimal white wall clock
  "hd-wall-clock": [
    "https://images.pexels.com/photos/19801745/pexels-photo-19801745.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/6616845/pexels-photo-6616845.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/2182727/pexels-photo-2182727.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Backlit mechanical keyboard
  "el-keyboard": [
    "https://images.pexels.com/photos/5944189/pexels-photo-5944189.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/40492658/pexels-photo-40492658.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/7915211/pexels-photo-7915211.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Stacked and rolled towels
  "hl-towel-set": [
    "https://images.pexels.com/photos/4210372/pexels-photo-4210372.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/5833316/pexels-photo-5833316.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/6127437/pexels-photo-6127437.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Rolled yoga mats
  "sp-yoga-mat": [
    "https://images.pexels.com/photos/6193815/pexels-photo-6193815.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/8437013/pexels-photo-8437013.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/6740756/pexels-photo-6740756.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Stainless steel bottles
  "sp-water-bottle": [
    "https://images.pexels.com/photos/41592202/pexels-photo-41592202.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/7879832/pexels-photo-7879832.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/1188649/pexels-photo-1188649.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Stacked notebooks
  "bk-notebook-set": [
    "https://images.pexels.com/photos/7054755/pexels-photo-7054755.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/7718817/pexels-photo-7718817.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/14270284/pexels-photo-14270284.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Stacks of books
  "bk-novel": [
    "https://images.pexels.com/photos/12596070/pexels-photo-12596070.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/11911071/pexels-photo-11911071.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/6963779/pexels-photo-6963779.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Baby romper / baby clothes
  "bb-romper": [
    "https://images.pexels.com/photos/18649614/pexels-photo-18649614.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/28259746/pexels-photo-28259746.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/30435354/pexels-photo-30435354.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Wrapped gift boxes
  "gf-gift-box": [
    "https://images.pexels.com/photos/842876/pexels-photo-842876.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/9303380/pexels-photo-9303380.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/264771/pexels-photo-264771.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
  // Brown leather wallet
  "ban-wallet": [
    "https://images.pexels.com/photos/15763948/pexels-photo-15763948.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/33277784/pexels-photo-33277784.jpeg?auto=compress&cs=tinysrgb&w=1200",
    "https://images.pexels.com/photos/915917/pexels-photo-915917.jpeg?auto=compress&cs=tinysrgb&w=1200",
  ],
};

/** Category cover photos (Pexels), keyed by category slug. Categories without an entry keep their bundled artwork. */
export const DEMO_CATEGORY_PHOTOS: Readonly<Record<string, string>> = {
  // Clothes racks in a boutique
  "fashion": "https://images.pexels.com/photos/5424922/pexels-photo-5424922.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Headphones beside a smartphone
  "electronics": "https://images.pexels.com/photos/8166630/pexels-photo-8166630.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Living room interior
  "home-living": "https://images.pexels.com/photos/7546551/pexels-photo-7546551.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Wall shelf with vase
  "home-decor": "https://images.pexels.com/photos/5598427/pexels-photo-5598427.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Wooden kitchen utensils
  "kitchen": "https://images.pexels.com/photos/39557101/pexels-photo-39557101.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Skincare products
  "beauty": "https://images.pexels.com/photos/3785147/pexels-photo-3785147.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Basket of vegetables
  "grocery": "https://images.pexels.com/photos/2255924/pexels-photo-2255924.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Dumbbells on a rack
  "sports": "https://images.pexels.com/photos/4959805/pexels-photo-4959805.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Stack of books and notebooks
  "books": "https://images.pexels.com/photos/9572701/pexels-photo-9572701.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Wooden kids' toys
  "baby-kids": "https://images.pexels.com/photos/8923982/pexels-photo-8923982.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Wrapped gift boxes
  "gifts": "https://images.pexels.com/photos/1303080/pexels-photo-1303080.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Folded shirts
  "men-clothing": "https://images.pexels.com/photos/34334481/pexels-photo-34334481.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Women's clothes on a rack
  "women-clothing": "https://images.pexels.com/photos/4947543/pexels-photo-4947543.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Pair of sneakers
  "footwear": "https://images.pexels.com/photos/1456731/pexels-photo-1456731.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Smartphone with earphones
  "mobile-accessories": "https://images.pexels.com/photos/4195335/pexels-photo-4195335.jpeg?auto=compress&cs=tinysrgb&w=1200",
  // Wireless keyboard and mouse
  "computer-accessories": "https://images.pexels.com/photos/13325939/pexels-photo-13325939.jpeg?auto=compress&cs=tinysrgb&w=1200",
};
