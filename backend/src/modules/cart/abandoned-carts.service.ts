import { Injectable } from "@nestjs/common";
import type { Page } from "../../common/contracts";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { paisaToTaka } from "../catalog/domain/money";
import { CartService } from "./cart.service";
import type { AbandonedCartsQueryDto } from "./dto/abandoned-carts.dto";

export const ABANDONED_DEFAULT_MINUTES = 60;

export interface AbandonedCartView {
  cartId: string;
  /** Known for signed-in customers only; guest carts carry no identity. */
  customer: { name: string; email: string; phone: string | null } | null;
  itemCount: number;
  subtotal: number;
  /** Last activity: the latest of the cart and its lines. */
  updatedAt: Date;
}

/** Carts with items that were left behind (Features v2 #19, staff view). Priced like checkout would price them now. */
@Injectable()
export class AbandonedCartsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cart: CartService,
  ) {}

  async list(q: AbandonedCartsQueryDto): Promise<Page<AbandonedCartView>> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const minutes = q.olderThanMinutes ?? ABANDONED_DEFAULT_MINUTES;
    const cutoff = new Date(Date.now() - minutes * 60_000);
    // Last activity = max(cart.updatedAt, item.updatedAt): idle means the cart AND every line are older than the cutoff.
    const where: Prisma.CartWhereInput = {
      status: { in: ["ACTIVE", "ABANDONED"] },
      updatedAt: { lt: cutoff },
      items: { some: {}, every: { updatedAt: { lt: cutoff } } },
    };
    const [total, rows] = await Promise.all([
      this.prisma.cart.count({ where }),
      this.prisma.cart.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { items: { select: { updatedAt: true } }, user: { select: { fullName: true, email: true, phone: true } } },
      }),
    ]);
    const items: AbandonedCartView[] = [];
    for (const row of rows) {
      const { resolved } = await this.cart.resolve(row.id, row.userId);
      const lastItem = row.items.reduce((max, i) => (i.updatedAt > max ? i.updatedAt : max), row.updatedAt);
      items.push({
        cartId: row.id,
        customer: row.user ? { name: row.user.fullName, email: row.user.email, phone: row.user.phone ?? null } : null,
        itemCount: resolved.itemCount,
        subtotal: paisaToTaka(resolved.subtotalPaisa),
        updatedAt: lastItem,
      });
    }
    return { items, total, page, pageSize };
  }
}
