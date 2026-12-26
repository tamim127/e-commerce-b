"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildPayload, SETTINGS_GROUPS, toDraft, type Draft, type FieldDef, type SettingsValues } from "@/lib/admin/settings-form";
import { apiFetch, useApiQuery } from "@/lib/admin/use-api";
import { useMutation } from "@/lib/admin/use-mutation";
import { useAdminI18n } from "../admin-i18n";
import { RequirePermission } from "../require-permission";
import { Card, CheckboxField, ErrorState, InlineError, LoadingState, PageHeader, SelectField, TextAreaField, TextField } from "../ui";

interface SettingsResponse {
  settings: SettingsValues;
  updatedAt: string | null;
}

function Field({ f, value, error, onChange }: { f: FieldDef; value: string; error?: string; onChange: (v: string) => void }) {
  const { tx } = useAdminI18n();
  const label = tx(f.label);
  const hint = f.hint ? tx(f.hint) : undefined;
  const shownError = error ? tx(error) : undefined;
  switch (f.kind) {
    case "bool":
      return (
        <div className="md:col-span-2">
          <CheckboxField label={label} hint={hint} checked={value === "true"} onChange={(e) => onChange(String(e.target.checked))} />
          {shownError ? <p className="mt-1 text-xs text-rose-700">{shownError}</p> : null}
        </div>
      );
    case "enum":
      return (
        <SelectField
          label={label}
          hint={hint}
          value={value}
          options={(f.options ?? []).map((o) => ({ value: o.value, label: tx(o.label) }))}
          error={shownError}
          onChange={(e) => onChange(e.target.value)}
        />
      );
    case "int":
      return <TextField label={label} hint={hint} inputMode="numeric" value={value} error={shownError} onChange={(e) => onChange(e.target.value)} />;
    default:
      return f.long ? (
        <TextAreaField label={label} value={value} maxLength={f.max} hint={hint} error={shownError} onChange={(e) => onChange(e.target.value)} className="md:col-span-2" />
      ) : (
        <TextField
          label={label}
          type={f.kind === "email" ? "email" : f.kind === "url" || f.kind === "httpsUrl" ? "url" : f.kind === "tel" || f.kind === "whatsapp" || f.kind === "wallet" ? "tel" : "text"}
          value={value}
          maxLength={f.max}
          hint={hint}
          error={shownError}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }
}

function SettingsForm({ initial, updatedAt, onSaved }: { initial: SettingsValues; updatedAt: string | null; onSaved: (r: SettingsResponse) => void }) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(initial));
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const m = useMutation();
  const { pick, tx, dateTime } = useAdminI18n();
  const start = toDraft(initial);
  const dirty = Object.keys(draft).filter((k) => draft[k].trim() !== (start[k] ?? "").trim());
  const errors = { ...m.fieldErrors, ...localErrors };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { body, errors: v } = buildPayload(draft, initial);
    setLocalErrors(v);
    if (Object.keys(v).length || Object.keys(body).length === 0) return;
    const res = await m.run(() => apiFetch<SettingsResponse>("/admin/settings", { method: "PUT", json: body }), pick("সেটিংস সংরক্ষণ করা হয়েছে", "Settings saved"));
    if (res) onSaved(res);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {SETTINGS_GROUPS.map((g) => (
        <Card key={g.title} title={tx(g.title)}>
          <p className="-mt-2 mb-4 text-sm text-ink-500">{tx(g.description)}</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {g.fields.map((f) => (
              <Field key={f.key} f={f} value={draft[f.key] ?? ""} error={errors[f.key]} onChange={(v) => setDraft((d) => ({ ...d, [f.key]: v }))} />
            ))}
          </div>
        </Card>
      ))}
      <InlineError message={Object.keys(localErrors).length ? pick("কিছু ঘর সঠিকভাবে পূরণ করা হয়নি। চিহ্নিত ঘরগুলো দেখুন।", "Some fields are not filled in correctly. Check the highlighted fields.") : m.error} />
      <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-ink-50/95 py-3 backdrop-blur">
        <p className="text-sm text-ink-500">
          {dirty.length > 0
            ? pick(`${dirty.length}টি পরিবর্তন সংরক্ষণ করা হয়নি`, `${dirty.length} unsaved ${dirty.length === 1 ? "change" : "changes"}`)
            : pick(`সর্বশেষ সংরক্ষণ: ${dateTime(updatedAt)}`, `Last saved: ${dateTime(updatedAt)}`)}
        </p>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={dirty.length === 0 || m.pending}
            onClick={() => {
              setDraft(toDraft(initial));
              setLocalErrors({});
            }}
          >
            {pick("পরিবর্তন বাতিল", "Discard changes")}
          </Button>
          <Button type="submit" disabled={dirty.length === 0 || m.pending} aria-busy={m.pending}>
            {m.pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
            {pick("সংরক্ষণ করুন", "Save")}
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
  const { pick } = useAdminI18n();
  return (
    <RequirePermission anyOf={["settings:write"]}>
      <PageHeader
        title={pick("সেটিংস", "Settings")}
        description={pick(
          "ব্যবসার তথ্য, চ্যাট, অফার, ডেলিভারির সময়, থিম, সোশ্যাল লিংক ও SEO। খালি রাখা ঘর স্টোরফ্রন্টে দেখানো হয় না।",
          "Business details, chat, offers, delivery times, theme, social links and SEO. Empty fields are not shown on the storefront.",
        )}
      />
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
