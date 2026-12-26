"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Download, Loader2, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CONTACT_STATUS, NEWSLETTER_STATUS, REVIEW_STATUS, statusOf } from "@/lib/admin/format";
import { canAny } from "@/lib/admin/permissions";
import { apiFetch, errorMessage, useApiQuery, type Page } from "@/lib/admin/use-api";
import { useDebounced } from "@/lib/admin/use-debounced";
import { useMutation } from "@/lib/admin/use-mutation";
import { toast } from "@/lib/toast";
import { useAdminI18n } from "../admin-i18n";
import { useAdminUser, useCan } from "../admin-context";
import { ConfirmDialog } from "../confirm-dialog";
import { RequirePermission } from "../require-permission";
import { TabPanel, Tabs } from "../tabs";
import {
  Card,
  DefinitionList,
  FilterSelect,
  InlineError,
  PageHeader,
  Pagination,
  QueryBoundary,
  SearchBox,
  SelectField,
  StatusBadge,
  Table,
  Td,
  TextAreaField,
  Th,
  Toolbar,
} from "../ui";

// ---------------------------------------------------------------- Contact submissions

interface ContactRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  status: string;
  createdAt: string;
}
interface ContactFull extends ContactRow {
  message: string;
  internalNote: string | null;
  resolvedAt: string | null;
  handledBy: { fullName: string; email: string } | null;
}

/** Mirrors the backend workflow (communication.rules.ts). */
const NEXT_STATUS: Record<string, string[]> = {
  NEW: ["IN_PROGRESS", "RESOLVED", "SPAM"],
  IN_PROGRESS: ["RESOLVED", "SPAM", "NEW"],
  RESOLVED: ["IN_PROGRESS"],
  SPAM: ["NEW"],
};

/** Review status labels. Kept separate because "অনুমোদিত" means "Approved" here, not "Authorized" (payments). */
const REVIEW_LABEL_EN: Record<string, string> = { PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected" };

function ContactDialog({ id, onClose }: { id: string; onClose: (changed: boolean) => void }) {
  const q = useApiQuery<ContactFull>(`/admin/contact-submissions/${id}`);
  const canWrite = useCan("communication:write");
  const [status, setStatus] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const m = useMutation();
  const { pick, tx, status: badge, dateTime, digits } = useAdminI18n();
  const c = q.data;

  async function save() {
    if (!c) return;
    const body: Record<string, string> = {};
    if (status && status !== c.status) body.status = status;
    if (note !== null && note !== (c.internalNote ?? "")) body.internalNote = note;
    if (Object.keys(body).length === 0) return onClose(false);
    const res = await m.run(() => apiFetch(`/admin/contact-submissions/${id}`, { method: "PATCH", json: body }), pick("বার্তা হালনাগাদ হয়েছে", "Message updated"));
    if (res !== undefined) onClose(true);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !m.pending && onClose(false)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{c?.subject ?? pick("বার্তা", "Message")}</DialogTitle>
        </DialogHeader>
        <QueryBoundary loading={q.loading} error={q.error} onRetry={q.reload} empty={q.data ? false : undefined}>
          {c ? (
            <div className="flex flex-col gap-4">
              <DefinitionList
                items={[
                  { label: pick("নাম", "Name"), value: c.name },
                  { label: pick("ইমেইল", "Email"), value: <a className="text-brand-700 hover:underline" href={`mailto:${c.email}`}>{c.email}</a> },
                  {
                    label: pick("ফোন", "Phone"),
                    value: c.phone ? (
                      <a className="text-brand-700 hover:underline" href={`tel:${c.phone}`}>
                        {digits(c.phone)}
                      </a>
                    ) : (
                      "—"
                    ),
                  },
                  { label: pick("পাঠানো হয়েছে", "Sent"), value: dateTime(c.createdAt) },
                  { label: pick("অবস্থা", "Status"), value: <StatusBadge {...badge(CONTACT_STATUS, c.status)} /> },
                  { label: pick("দায়িত্বপ্রাপ্ত", "Handled by"), value: c.handledBy?.fullName ?? "—" },
                ]}
              />
              <div>
                <p className="mb-1 text-xs text-ink-500">{pick("বার্তা", "Message")}</p>
                <p className="rounded-lg bg-ink-50 p-3 text-sm whitespace-pre-wrap text-ink-900">{c.message}</p>
              </div>
              {canWrite ? (
                <>
                  <SelectField
                    label={pick("অবস্থা পরিবর্তন", "Change status")}
                    value={status ?? c.status}
                    onChange={(e) => setStatus(e.target.value)}
                    options={[c.status, ...(NEXT_STATUS[c.status] ?? [])].map((s) => ({ value: s, label: tx(statusOf(CONTACT_STATUS, s).label) }))}
                    error={m.fieldErrors.status}
                  />
                  <TextAreaField
                    label={pick("অভ্যন্তরীণ নোট", "Internal note")}
                    hint={pick("শুধু স্টাফরা দেখতে পাবেন", "Only staff can see this")}
                    maxLength={2000}
                    value={note ?? c.internalNote ?? ""}
                    onChange={(e) => setNote(e.target.value)}
                    error={m.fieldErrors.internalNote}
                  />
                  <InlineError message={m.error} />
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => onClose(false)} disabled={m.pending}>
                      {pick("বন্ধ করুন", "Close")}
                    </Button>
                    <Button onClick={save} disabled={m.pending} aria-busy={m.pending}>
                      {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
                      {pick("সংরক্ষণ করুন", "Save")}
                    </Button>
                  </div>
                </>
              ) : c.internalNote ? (
                <p className="text-sm text-ink-700">{pick(`নোট: ${c.internalNote}`, `Note: ${c.internalNote}`)}</p>
              ) : null}
            </div>
          ) : null}
        </QueryBoundary>
      </DialogContent>
    </Dialog>
  );
}

function ContactsTab() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("NEW");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q.trim());
  const list = useApiQuery<Page<ContactRow>>("/admin/contact-submissions", { q: debouncedQ, status, page, pageSize: 20 });
  const [open, setOpen] = useState<string | null>(null);
  const { pick, tx, status: badge, dateTime } = useAdminI18n();

  return (
    <Card>
      <Toolbar>
        <SearchBox
          value={q}
          onChange={(v) => (setQ(v), setPage(1))}
          placeholder={pick("নাম, ইমেইল, ফোন বা বিষয়", "Name, email, phone or subject")}
        />
        <FilterSelect
          label={pick("অবস্থা", "Status")}
          value={status}
          onChange={(v) => (setStatus(v), setPage(1))}
          options={[{ value: "", label: pick("সব", "All") }, ...Object.entries(CONTACT_STATUS).map(([value, s]) => ({ value, label: tx(s.label) }))]}
        />
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? list.data.items.length === 0 : undefined}
        emptyTitle={pick("কোনো বার্তা নেই", "No messages")}
      >
        <Table label={pick("যোগাযোগ ফর্মের বার্তা", "Contact form messages")}>
          <thead>
            <tr>
              <Th>{pick("বিষয়", "Subject")}</Th>
              <Th>{pick("প্রেরক", "From")}</Th>
              <Th>{pick("তারিখ", "Date")}</Th>
              <Th>{pick("অবস্থা", "Status")}</Th>
              <Th className="text-right">{pick("কাজ", "Action")}</Th>
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((c) => (
              <tr key={c.id}>
                <Td className="font-medium">{c.subject}</Td>
                <Td>
                  <p>{c.name}</p>
                  <p className="text-xs text-ink-500">{c.email}</p>
                </Td>
                <Td className="whitespace-nowrap">{dateTime(c.createdAt)}</Td>
                <Td>
                  <StatusBadge {...badge(CONTACT_STATUS, c.status)} />
                </Td>
                <Td className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setOpen(c.id)}
                    aria-label={pick(`${c.subject} — ${c.name}: দেখুন`, `${c.subject} — ${c.name}: view`)}
                  >
                    {pick("দেখুন", "View")}
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} /> : null}
      </QueryBoundary>
      {open ? (
        <ContactDialog
          key={open}
          id={open}
          onClose={(changed) => {
            setOpen(null);
            if (changed) list.reload();
          }}
        />
      ) : null}
    </Card>
  );
}

// ---------------------------------------------------------------- Newsletter

interface Subscriber {
  id: string;
  email: string;
  status: string;
  consentAt: string;
  consentSource: string | null;
  confirmedAt: string | null;
}

function NewsletterTab() {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q.trim());
  const list = useApiQuery<Page<Subscriber>>("/admin/newsletter-subscribers", { q: debouncedQ, status, page, pageSize: 20 });
  const canWrite = useCan("communication:write");
  const [exporting, setExporting] = useState(false);
  const [target, setTarget] = useState<Subscriber | null>(null);
  const { pick, tx, status: badge, dateTime } = useAdminI18n();

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await fetch("/api/v1/admin/newsletter-subscribers/export", { credentials: "same-origin" });
      if (!res.ok) {
        toast.error(
          res.status === 403
            ? pick("এই কাজের অনুমতি আপনার নেই।", "You do not have permission for this action.")
            : pick("এক্সপোর্ট করা যায়নি।", "Could not export."),
        );
        return;
      }
      const blob = await res.blob();
      const match = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] ?? "newsletter-subscribers.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast.success(pick("CSV ডাউনলোড শুরু হয়েছে", "CSV download started"));
    } catch (err) {
      toast.error(tx(errorMessage(err)));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Card>
      <Toolbar>
        <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder={pick("ইমেইল", "Email")} />
        <FilterSelect
          label={pick("অবস্থা", "Status")}
          value={status}
          onChange={(v) => (setStatus(v), setPage(1))}
          options={[{ value: "", label: pick("সব", "All") }, ...Object.entries(NEWSLETTER_STATUS).map(([value, s]) => ({ value, label: tx(s.label) }))]}
        />
        <Button variant="outline" className="sm:ml-auto" onClick={exportCsv} disabled={exporting} aria-busy={exporting}>
          {exporting ? <Loader2 className="animate-spin" aria-hidden /> : <Download aria-hidden />}{" "}
          {pick("নিশ্চিত সাবস্ক্রাইবার CSV", "Confirmed subscribers CSV")}
        </Button>
      </Toolbar>
      <p className="mb-3 text-xs text-ink-500">
        {pick(
          "শুধু ইমেইলে নিশ্চিত করা (ডাবল অপ্ট-ইন) সাবস্ক্রাইবাররা এক্সপোর্টে থাকেন। প্রতিটি এক্সপোর্ট অডিট লগে রেকর্ড হয়।",
          "Only subscribers who confirmed by email (double opt-in) are included in the export. Every export is recorded in the audit log.",
        )}
      </p>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? list.data.items.length === 0 : undefined}
        emptyTitle={pick("কোনো সাবস্ক্রাইবার নেই", "No subscribers")}
      >
        <Table label={pick("নিউজলেটার সাবস্ক্রাইবার", "Newsletter subscribers")}>
          <thead>
            <tr>
              <Th>{pick("ইমেইল", "Email")}</Th>
              <Th>{pick("অবস্থা", "Status")}</Th>
              <Th>{pick("উৎস", "Source")}</Th>
              <Th>{pick("অনুরোধ", "Requested")}</Th>
              <Th>{pick("নিশ্চিত", "Confirmed")}</Th>
              {canWrite ? <Th className="text-right">{pick("কাজ", "Action")}</Th> : null}
            </tr>
          </thead>
          <tbody>
            {list.data?.items.map((s) => (
              <tr key={s.id}>
                <Td className="font-medium">{s.email}</Td>
                <Td>
                  <StatusBadge {...badge(NEWSLETTER_STATUS, s.status)} />
                </Td>
                <Td>{s.consentSource ?? "—"}</Td>
                <Td className="whitespace-nowrap">{dateTime(s.consentAt)}</Td>
                <Td className="whitespace-nowrap">{dateTime(s.confirmedAt)}</Td>
                {canWrite ? (
                  <Td className="text-right">
                    {s.status !== "UNSUBSCRIBED" ? (
                      <Button variant="ghost" size="sm" className="text-rose-700" onClick={() => setTarget(s)}>
                        {pick("আনসাবস্ক্রাইব", "Unsubscribe")}
                      </Button>
                    ) : null}
                  </Td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </Table>
        {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} /> : null}
      </QueryBoundary>
      <ConfirmDialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={pick("আনসাবস্ক্রাইব করবেন?", "Unsubscribe?")}
        description={
          target
            ? pick(
                `${target.email} আর নিউজলেটার পাবেন না। আবার পেতে তাঁকে নিজে সাবস্ক্রাইব করতে হবে।`,
                `${target.email} will no longer receive the newsletter. To subscribe again, they must sign up themselves.`,
              )
            : undefined
        }
        confirmLabel={pick("আনসাবস্ক্রাইব করুন", "Unsubscribe")}
        onConfirm={async () => {
          if (!target) return;
          await apiFetch(`/admin/newsletter-subscribers/${target.id}/unsubscribe`, { method: "POST" });
          toast.success(pick("আনসাবস্ক্রাইব করা হয়েছে", "Unsubscribed"));
          list.reload();
        }}
      />
    </Card>
  );
}

// ---------------------------------------------------------------- Reviews (A04 API)

interface ReviewRow {
  id: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  verifiedPurchase: boolean;
  status: string;
  product: { id: string; slug: string; name: string } | null;
  orderNumber: string | null;
  moderationNote: string | null;
}

function ReviewsTab() {
  const [status, setStatus] = useState("PENDING");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const debouncedQ = useDebounced(q.trim());
  const list = useApiQuery<Page<ReviewRow>>("/admin/reviews", { status, q: debouncedQ, page, pageSize: 20 });
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<ReviewRow | null>(null);
  const [note, setNote] = useState("");
  const { pick, tx, locale, dateTime, digits } = useAdminI18n();
  const reviewBadge = (key: string) => {
    const s = statusOf(REVIEW_STATUS, key);
    return { label: locale === "en" ? (REVIEW_LABEL_EN[key] ?? s.label) : s.label, tone: s.tone };
  };

  async function moderate(r: ReviewRow, next: "APPROVED" | "REJECTED", moderationNote?: string) {
    setBusy(r.id);
    try {
      await apiFetch(`/admin/reviews/${r.id}`, { method: "PATCH", json: { status: next, ...(moderationNote ? { moderationNote } : {}) } });
      toast.success(
        next === "APPROVED" ? pick("রিভিউ অনুমোদিত হয়েছে", "Review approved") : pick("রিভিউ প্রত্যাখ্যাত হয়েছে", "Review rejected"),
      );
      list.reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <Toolbar>
        <SearchBox value={q} onChange={(v) => (setQ(v), setPage(1))} placeholder={pick("লেখা বা নাম", "Text or name")} />
        <FilterSelect
          label={pick("অবস্থা", "Status")}
          value={status}
          onChange={(v) => (setStatus(v), setPage(1))}
          options={[
            { value: "", label: pick("সব", "All") },
            ...Object.keys(REVIEW_STATUS).map((value) => ({ value, label: reviewBadge(value).label })),
          ]}
        />
      </Toolbar>
      <QueryBoundary
        loading={list.loading}
        error={list.error}
        onRetry={list.reload}
        empty={list.data ? list.data.items.length === 0 : undefined}
        emptyTitle={pick("কোনো রিভিউ নেই", "No reviews")}
      >
        <ul className="divide-y divide-border">
          {list.data?.items.map((r) => (
            <li key={r.id} className="flex flex-col gap-2 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-0.5 text-amber-600"
                  aria-label={pick(`${digits(r.rating)} তারকা`, `${r.rating} stars`)}
                >
                  {Array.from({ length: 5 }, (_, i) => (
                    <Star key={i} className={`size-3.5 ${i < r.rating ? "fill-current" : "text-ink-200"}`} aria-hidden />
                  ))}
                </span>
                <span className="font-medium text-ink-900">{r.title || pick("শিরোনামহীন", "Untitled")}</span>
                <StatusBadge {...reviewBadge(r.status)} />
                {r.verifiedPurchase ? <StatusBadge tone="info" label={pick("যাচাইকৃত ক্রেতা", "Verified buyer")} /> : null}
              </div>
              <p className="text-sm whitespace-pre-wrap text-ink-800">{r.comment}</p>
              <p className="text-xs text-ink-500">
                {r.authorName} · {r.product?.name ?? "—"} · {dateTime(r.createdAt)}
                {r.moderationNote ? pick(` · নোট: ${r.moderationNote}`, ` · Note: ${r.moderationNote}`) : ""}
              </p>
              <div className="flex gap-2">
                {r.status !== "APPROVED" ? (
                  <Button size="sm" disabled={busy === r.id} onClick={() => moderate(r, "APPROVED").catch((e) => toast.error(tx(errorMessage(e))))}>
                    {pick("অনুমোদন", "Approve")}
                  </Button>
                ) : null}
                {r.status !== "REJECTED" ? (
                  <Button size="sm" variant="destructive" disabled={busy === r.id} onClick={() => (setNote(""), setRejecting(r))}>
                    {pick("প্রত্যাখ্যান", "Reject")}
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
        {list.data ? <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onPage={setPage} /> : null}
      </QueryBoundary>
      <ConfirmDialog
        open={rejecting !== null}
        onOpenChange={(o) => !o && setRejecting(null)}
        title={pick("রিভিউটি প্রত্যাখ্যান করবেন?", "Reject this review?")}
        description={pick(
          "প্রত্যাখ্যাত রিভিউ স্টোরে দেখানো হবে না এবং পণ্যের রেটিং থেকে বাদ যাবে।",
          "A rejected review is hidden from the store and removed from the product rating.",
        )}
        confirmLabel={pick("প্রত্যাখ্যান করুন", "Reject")}
        onConfirm={async () => {
          if (rejecting) await moderate(rejecting, "REJECTED", note.trim() || undefined);
        }}
      >
        <TextAreaField
          label={pick("কারণ (ঐচ্ছিক, অভ্যন্তরীণ)", "Reason (optional, internal)")}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </ConfirmDialog>
    </Card>
  );
}

export function CommunicationScreen() {
  const user = useAdminUser();
  const search = useSearchParams();
  const { pick } = useAdminI18n();
  const tabs = [
    ...(canAny(user, ["communication:read"])
      ? [
          { id: "contact", label: pick("যোগাযোগ বার্তা", "Messages") },
          { id: "newsletter", label: pick("নিউজলেটার", "Newsletter") },
        ]
      : []),
    ...(canAny(user, ["reviews:moderate"]) ? [{ id: "reviews", label: pick("রিভিউ", "Reviews") }] : []),
  ];
  const initial = tabs.find((t) => t.id === search.get("tab"))?.id ?? tabs[0]?.id ?? "contact";
  const [tab, setTab] = useState(initial);
  return (
    <RequirePermission anyOf={["communication:read", "reviews:moderate"]}>
      <PageHeader
        title={pick("যোগাযোগ", "Communication")}
        description={pick("গ্রাহকদের বার্তা, নিউজলেটার সাবস্ক্রাইবার এবং পণ্যের রিভিউ।", "Customer messages, newsletter subscribers and product reviews.")}
      />
      <Tabs label={pick("যোগাযোগের ধরন", "Communication type")} active={tab} onChange={setTab} tabs={tabs} />
      <TabPanel id={tab}>{tab === "contact" ? <ContactsTab /> : tab === "newsletter" ? <NewsletterTab /> : <ReviewsTab />}</TabPanel>
    </RequirePermission>
  );
}
