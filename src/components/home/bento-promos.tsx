import { getHomeShowcase } from "@/lib/home-showcase";
import { BentoPromosGrid } from "./bento-promos-grid";

export async function BentoPromos() {
  const { bento } = await getHomeShowcase();
  if (bento.length === 0) return null;

  return <BentoPromosGrid bento={bento} />;
}
