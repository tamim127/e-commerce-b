"use client";

import { useState } from "react";
import { MessageCircle, Phone } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { count, dateTime, taka } from "@/lib/admin/format";
import { useApiQuery, type Page } from "@/lib/admin/use-api";
import { abandonedCartMessage, telHref, whatsappHref, type AbandonedCart } from "@/lib/admin/v2";
import { RequirePermission } from "../require-permission";
import { Card, FilterSelect, PageHeader, Pagination, QueryBoundary, Table, Td, Th, Toolbar } from "../ui";

/** Shop name used in the staff WhatsApp reminder text. The owner's single shop (not a marketplace). */
const SHOP_NAME = "KroyBela";

const WINDOWS = [
  { value: "60", label: "১ ঘণ্টার বেশি আগে" },
  { value: "180", label: "৩ ঘণ্টার বেশি আগে" },
  { value: "1440", label: "১ দিনের বেশি আগে" },
];

export function AbandonedCartsScreen() {
  return (
    <RequirePermission anyOf={["customers:read"]}>
      <AbandonedCarts />
    </RequirePermission>
  );
}

/** Carts with items that were not checked out. Staff can reach a signed-in customer by phone or WhatsApp; no automatic messages. */
function AbandonedCarts() {
  const [olderThan, setOlderThan] = useState("60");
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApiQuery<Page<AbandonedCart>>("/admin/carts/abandoned", { olderThanMinutes: olderThan, page, pageSize: 20 });

  return (
    <>
      <PageHeader title="পরিত্যক্ত কার্ট" description={data ? `মোট ${count(data.total)}টি কার্ট` : "যে কার্টে পণ্য আছে কিন্তু অর্ডার হয়নি।"} />
      <Card>
        <Toolbar>
          <FilterSelect
            label="কখন থেকে"
            value={olderThan}
            onChange={(v) => {
              setOlderThan(v);
              setPage(1);
            }}
            options={WINDOWS}
          />
          <p className="text-sm text-ink-600 sm:ml-auto">নিবন্ধিত গ্রাহকের ফোন থাকলে সরাসরি কল বা WhatsApp করা যায়। স্বয়ংক্রিয় বার্তা যায় না।</p>
        </Toolbar>
        <QueryBoundary
          loading={loading}
          error={error}
          empty={data ? data.items.length === 0 : undefined}
          onRetry={reload}
          emptyTitle="এই সময়ের মধ্যে কোনো পরিত্যক্ত কার্ট নেই"
        >
          {data ? (
            <Table label="পরিত্যক্ত কার্টের তালিকা">
              <thead>
                <tr>
                  <Th>গ্রাহক</Th>
                  <Th className="text-right">পণ্য</Th>
                  <Th className="text-right">সাবটোটাল</Th>
                  <Th>শেষ কার্যকলাপ</Th>
                  <Th>যোগাযোগ</Th>
                </tr>
              </thead>
              <tbody aria-busy={loading || undefined}>
                {data.items.map((c) => {
                  const tel = telHref(c.customer?.phone);
                  const wa = whatsappHref(c.customer?.phone, abandonedCartMessage(c.customer?.name, SHOP_NAME));
                  return (
                    <tr key={c.cartId} className="hover:bg-ink-50">
                      <Td>
                        {c.customer ? (
                          <>
                            <p className="font-medium">{c.customer.name}</p>
                            <p className="text-xs text-ink-500">{c.customer.email}</p>
                          </>
                        ) : (
                          <span className="text-ink-500">অতিথি (অজানা)</span>
                        )}
                      </Td>
                      <Td className="text-right tabular-nums">{count(c.itemCount)}</Td>
                      <Td className="text-right tabular-nums">{taka(c.subtotal)}</Td>
                      <Td className="whitespace-nowrap text-xs">{dateTime(c.updatedAt)}</Td>
                      <Td>
                        {c.customer?.phone && (tel || wa) ? (
                          <div className="flex flex-wrap gap-2">
                            {tel ? (
                              <a href={tel} className={buttonVariants({ variant: "outline", size: "xs" })}>
                                <Phone aria-hidden /> কল
                              </a>
                            ) : null}
                            {wa ? (
                              <a href={wa} target="_blank" rel="noopener" className={buttonVariants({ variant: "outline", size: "xs" })}>
                                <MessageCircle aria-hidden /> WhatsApp
                              </a>
                            ) : null}
                          </div>
                        ) : (
                          <span className="text-xs text-ink-500">যোগাযোগের তথ্য নেই</span>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          ) : null}
        </QueryBoundary>
        {data && data.total > data.pageSize ? <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPage={setPage} /> : null}
      </Card>
    </>
  );
}
