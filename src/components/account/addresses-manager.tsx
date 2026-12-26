"use client";

import { useMemo, useState } from "react";
import { useConfirmClick } from "@/hooks/use-confirm-click";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AddressFields } from "@/components/forms/address-fields";
import { FormField } from "@/components/forms/form-field";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeading } from "@/components/shared/section-heading";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { FormError } from "@/components/forms/form-error";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { errorMessage } from "@/services/backend.service";
import { buildAddressSchema } from "@/lib/checkout";
import { useAuthStore } from "@/stores/auth-store";
import type { Address } from "@/types";
import type { Locale } from "@/stores/locale-store";
import { useLocale } from "@/lib/i18n/use-locale";

function buildDialogSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return buildAddressSchema(locale)
    .extend({
      label: z.string().trim().min(1, p("ঠিকানার নাম লিখুন", "Enter a name for this address")).max(30, p("নামটি অনেক লম্বা", "Name is too long")),
    })
    .extend({ isDefault: z.boolean() });
}
type AddressDialogValues = z.infer<ReturnType<typeof buildDialogSchema>>;

const EMPTY: AddressDialogValues = {
  label: "",
  fullName: "",
  phone: "",
  division: "",
  district: "",
  upazila: "",
  addressLine: "",
  isDefault: false,
};

export function AddressesManager() {
  const { pick } = useLocale();
  const hydrated = useAuthReady();
  const user = useAuthStore((s) => s.user);
  const saveAddress = useAuthStore((s) => s.saveAddress);
  const deleteAddress = useAuthStore((s) => s.deleteAddress);
  const setDefault = useAuthStore((s) => s.setDefaultAddress);
  const [editing, setEditing] = useState<Address | "new" | null>(null);

  if (!hydrated || !user) return <LoadingSkeleton className="h-96" />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SectionHeading title={pick("সংরক্ষিত ঠিকানা", "Saved addresses")} subtitle={pick("চেকআউটে দ্রুত ব্যবহার করতে ঠিকানা সংরক্ষণ করুন", "Save addresses to use them quickly at checkout")} />
        <Button onClick={() => setEditing("new")} className="gap-2 bg-brand-600 text-white hover:bg-brand-700">
          <Plus className="size-4" aria-hidden /> {pick("নতুন ঠিকানা", "New address")}
        </Button>
      </div>

      {user.addresses.length === 0 ? (
        <EmptyState icon={MapPin} title={pick("কোনো ঠিকানা সংরক্ষিত নেই", "No saved addresses")} description={pick("একটি ঠিকানা যোগ করুন, পরের অর্ডারে সময় বাঁচবে।", "Add an address and save time on your next order.")} />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {user.addresses.map((address) => (
            <li key={address.id} className="flex flex-col rounded-2xl glass p-5 ">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-ink-900">{address.label}</p>
                {address.isDefault ? <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-800">{pick("ডিফল্ট", "Default")}</span> : null}
              </div>
              <p className="mt-2 text-sm font-medium text-ink-800">{address.fullName} · {address.phone}</p>
              <p className="mt-1 text-sm text-ink-600">{address.addressLine}, {address.upazila}, {address.district}, {address.division}</p>
              <div className="mt-4 flex flex-wrap gap-2 border-t border-ink-100 pt-4">
                <Button size="sm" variant="outline" onClick={() => setEditing(address)} className="gap-1.5"><Pencil className="size-3.5" aria-hidden /> {pick("সম্পাদনা", "Edit")}</Button>
                {!address.isDefault ? (
                  <Button size="sm" variant="outline" onClick={async () => { try { await setDefault(address.id); toast.success(pick("ডিফল্ট ঠিকানা পরিবর্তন হয়েছে", "Default address updated")); } catch (error) { toast.error(errorMessage(error)); } }} className="gap-1.5"><Star className="size-3.5" aria-hidden /> {pick("ডিফল্ট করুন", "Make default")}</Button>
                ) : null}
                <DeleteAddressButton onConfirm={async () => { try { await deleteAddress(address.id); toast(pick("ঠিকানাটি মুছে ফেলা হয়েছে", "Address deleted")); } catch (error) { toast.error(errorMessage(error)); } }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      <AddressDialog
        open={editing !== null}
        address={editing && editing !== "new" ? editing : null}
        onClose={() => setEditing(null)}
        onSave={async (values, id) => {
          const { isDefault, ...input } = values;
          await saveAddress(id, input, isDefault);
          toast.success(id ? pick("ঠিকানা হালনাগাদ হয়েছে", "Address updated") : pick("নতুন ঠিকানা যোগ হয়েছে", "New address added"));
          setEditing(null);
        }}
      />
    </div>
  );
}

function AddressDialog({
  open,
  address,
  onClose,
  onSave,
}: {
  open: boolean;
  address: Address | null;
  onClose: () => void;
  onSave: (values: AddressDialogValues, id: string | null) => Promise<void>;
}) {
  const { pick } = useLocale();
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogTitle>{address ? pick("ঠিকানা সম্পাদনা", "Edit address") : pick("নতুন ঠিকানা", "New address")}</DialogTitle>
        <DialogDescription className="sr-only">{pick("ডেলিভারির জন্য ঠিকানার বিস্তারিত দিন", "Enter the address details for delivery")}</DialogDescription>
        {/* Keyed so the form resets each time the dialog opens for a different address. */}
        <AddressDialogForm key={address?.id ?? "new"} address={address} onClose={onClose} onSave={onSave} />
      </DialogContent>
    </Dialog>
  );
}

function AddressDialogForm({
  address,
  onClose,
  onSave,
}: {
  address: Address | null;
  onClose: () => void;
  onSave: (values: AddressDialogValues, id: string | null) => Promise<void>;
}) {
  const { locale, pick } = useLocale();
  const dialogSchema = useMemo(() => buildDialogSchema(locale), [locale]);
  const form = useForm<AddressDialogValues>({
    resolver: zodResolver(dialogSchema),
    defaultValues: address
      ? { ...address, isDefault: address.isDefault }
      : { ...EMPTY, isDefault: false },
  });
  const errors = form.formState.errors;

  return (
    <FormProvider {...form}>
      <form method="post"
        noValidate
        onSubmit={form.handleSubmit(async (values) => {
          try {
            await onSave(values, address?.id ?? null);
          } catch (error) {
            const fields = ["label", "fullName", "phone", "division", "district", "upazila", "addressLine"];
            if (!applyFieldErrors(error, form.setError, fields)) form.setError("root", { message: errorMessage(error) });
          }
        })}
        className="mt-4 space-y-5"
      >
        <FormField id="label" label={pick("ঠিকানার নাম", "Address name")} required error={errors.label?.message} hint={pick("যেমন: বাসা, অফিস", "For example: Home, Office")}>
          <Input id="label" aria-invalid={Boolean(errors.label)} {...form.register("label")} />
        </FormField>
        <AddressFields />
        <label className="flex items-center gap-2 text-sm text-ink-700">
          <input type="checkbox" className="size-4 accent-brand-600" {...form.register("isDefault")} />
          {pick("এটি আমার ডিফল্ট ঠিকানা", "Set as my default address")}
        </label>
        <FormError message={errors.root?.message} />
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={onClose}>{pick("বাতিল", "Cancel")}</Button>
          <Button type="submit" disabled={form.formState.isSubmitting} className="bg-brand-600 text-white hover:bg-brand-700">{pick("সংরক্ষণ করুন", "Save")}</Button>
        </DialogFooter>
      </form>
    </FormProvider>
  );
}

/** Deleting needs a second click: an address cannot be restored. */
function DeleteAddressButton({ onConfirm }: { onConfirm: () => void | Promise<void> }) {
  const { pick } = useLocale();
  const { armed, onClick } = useConfirmClick(onConfirm);
  return (
    <Button size="sm" variant="ghost" onClick={onClick} className="gap-1.5 text-danger hover:text-danger">
      <Trash2 className="size-3.5" aria-hidden /> {armed ? pick("নিশ্চিত? আবার চাপুন", "Confirm? Tap again") : pick("মুছুন", "Delete")}
    </Button>
  );
}
