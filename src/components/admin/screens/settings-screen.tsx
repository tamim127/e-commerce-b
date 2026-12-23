"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dateTime } from "@/lib/admin/format";
import { apiFetch, useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { RequirePermission } from "../require-permission";
import { Card, ErrorState, InlineError, LoadingState, PageHeader, TextAreaField, TextField } from "../ui";

type Settings = Record<string, string>;
interface SettingsResponse {
  settings: Settings;
  updatedAt: string | null;
}

interface FieldDef {
  key: string;
  label: string;
  type?: "text" | "email" | "url" | "tel";
  long?: boolean;
  hint?: string;
  max: number;
}

const GROUPS: { title: string; description: string; fields: FieldDef[] }[] = [
  {
    title: "স্টোরের তথ্য",
    description: "স্টোরফ্রন্টে দেখানো নাম ও ট্যাগলাইন।",
    fields: [
      { key: "storeName", label: "স্টোরের নাম (বাংলা)", max: 80 },
      { key: "storeNameEn", label: "স্টোরের নাম (ইংরেজি)", max: 80 },
      { key: "tagline", label: "ট্যাগলাইন", max: 160 },
    ],
  },
  {
    title: "যোগাযোগ",
    description: "গ্রাহকদের জন্য প্রকাশিত যোগাযোগের তথ্য। শুধু নিশ্চিত তথ্য দিন।",
    fields: [
      { key: "contactEmail", label: "সাপোর্ট ইমেইল", type: "email", max: 160 },
      { key: "contactPhone", label: "হটলাইন / ফোন", type: "tel", max: 20, hint: "সংখ্যা, +, - ও স্পেস ব্যবহার করা যাবে।" },
      { key: "supportHours", label: "সাপোর্টের সময়", max: 120, hint: "যেমন: শনি–বৃহস্পতি, সকাল ১০টা–সন্ধ্যা ৭টা" },
      { key: "address", label: "ঠিকানা", long: true, max: 300 },
    ],
  },
  {
    title: "সোশ্যাল মিডিয়া",
    description: "https:// দিয়ে শুরু করা পূর্ণ লিংক দিন।",
    fields: [
      { key: "socialFacebook", label: "Facebook", type: "url", max: 300 },
      { key: "socialInstagram", label: "Instagram", type: "url", max: 300 },
      { key: "socialYoutube", label: "YouTube", type: "url", max: 300 },
      { key: "socialTiktok", label: "TikTok", type: "url", max: 300 },
      { key: "socialLinkedin", label: "LinkedIn", type: "url", max: 300 },
    ],
  },
  {
    title: "SEO ডিফল্ট",
    description: "যেসব পেজে আলাদা SEO তথ্য নেই সেগুলোতে ব্যবহৃত হবে।",
    fields: [
      { key: "seoDefaultTitle", label: "ডিফল্ট শিরোনাম", max: 70 },
      { key: "seoDefaultDescription", label: "ডিফল্ট বিবরণ", long: true, max: 200 },
      { key: "seoOgImageUrl", label: "শেয়ার ছবির লিংক (OG image)", type: "url", max: 500, hint: "https://… অথবা /media/… লিংক" },
    ],
  },
];

function SettingsForm({ initial, updatedAt, onSaved }: { initial: Settings; updatedAt: string | null; onSaved: (r: SettingsResponse) => void }) {
  const [values, setValues] = useState<Settings>(initial);
  const m = useMutation();
  const changed = Object.keys(values).filter((k) => values[k] !== initial[k]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (changed.length === 0) return;
    const body = Object.fromEntries(changed.map((k) => [k, values[k]]));
    const res = await m.run(() => apiFetch<SettingsResponse>("/admin/settings", { method: "PUT", json: body }), "সেটিংস সংরক্ষণ করা হয়েছে");
    if (res) onSaved(res);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {GROUPS.map((g) => (
        <Card key={g.title} title={g.title}>
          <p className="-mt-2 mb-4 text-sm text-ink-500">{g.description}</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {g.fields.map((f) =>
              f.long ? (
                <TextAreaField
                  key={f.key}
                  label={f.label}
                  value={values[f.key] ?? ""}
                  maxLength={f.max}
                  hint={f.hint}
                  error={m.fieldErrors[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  className="md:col-span-2"
                />
              ) : (
                <TextField
                  key={f.key}
                  label={f.label}
                  type={f.type ?? "text"}
                  value={values[f.key] ?? ""}
                  maxLength={f.max}
                  hint={f.hint}
                  error={m.fieldErrors[f.key]}
                  onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                />
              ),
            )}
          </div>
        </Card>
      ))}
      <InlineError message={m.error} />
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-ink-50/95 py-3 backdrop-blur">
        <p className="text-sm text-ink-500">
          {changed.length > 0 ? `${changed.length}টি পরিবর্তন সংরক্ষণ করা হয়নি` : `সর্বশেষ সংরক্ষণ: ${dateTime(updatedAt)}`}
        </p>
        <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={changed.length === 0 || m.pending} onClick={() => setValues(initial)}>
            পরিবর্তন বাতিল
          </Button>
          <Button type="submit" disabled={changed.length === 0 || m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            সংরক্ষণ করুন
          </Button>
        </div>
      </div>
    </form>
  );
}

export function SettingsScreen() {
  const q = useApiQuery<SettingsResponse>("/admin/settings");
  const [saved, setSaved] = useState<SettingsResponse | null>(null);
  const current = saved ?? q.data;
  return (
    <RequirePermission anyOf={["settings:write"]}>
      <PageHeader title="সেটিংস" description="ব্যবসার তথ্য, যোগাযোগ, সোশ্যাল লিংক ও SEO। খালি রাখা ঘর স্টোরফ্রন্টে দেখানো হয় না।" />
      {q.error ? (
        <Card>
          <ErrorState error={q.error} onRetry={q.reload} />
        </Card>
      ) : !current ? (
        <LoadingState />
      ) : (
        <SettingsForm key={current.updatedAt ?? "empty"} initial={current.settings} updatedAt={current.updatedAt} onSaved={setSaved} />
      )}
    </RequirePermission>
  );
}
